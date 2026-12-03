import { DbProvider, defaultDb, toIso, unwrap } from '../database/postgrest';
import { userDataPersisted } from '../database/supabase-admin';
import { CartLine } from './cart.types';

export const CART_REPOSITORY = Symbol('CART_REPOSITORY');

export interface StoredCart {
  items: CartLine[];
  updatedAt: string;
}

/** Calcule le nouveau contenu du panier à partir de l'état lu. */
export type CartMutator = (current: CartLine[]) => CartLine[];

/** Un panier par compte ; l'écriture remplace l'état complet (idempotente). */
export interface CartRepository {
  get(ownerId: string): Promise<StoredCart | null>;
  save(ownerId: string, items: CartLine[], updatedAt: string): Promise<StoredCart>;
  /**
   * Lecture-modification-écriture atomique : deux fusions simultanées du même
   * compte ne s'écrasent pas (la seconde repart de l'état écrit par la première).
   */
  mutate(ownerId: string, mutator: CartMutator, updatedAt: () => string): Promise<StoredCart>;
  /** Mémoire seulement : en base, supprimer le compte efface le panier en cascade (#262). */
  forgetOwner?(ownerId: string): void;
}

/** Au-delà, la fusion échoue plutôt que de boucler (contention anormale). */
export const CART_MUTATE_MAX_ATTEMPTS = 5;

export function createCartRepository(): CartRepository {
  return userDataPersisted() ? new SupabaseCartRepository() : new InMemoryCartRepository();
}

function copyItems(items: CartLine[]): CartLine[] {
  return items.map((line) => ({ ...line }));
}

/** Paniers en mémoire : perdus au redémarrage, propres à chaque instance. */
export class InMemoryCartRepository implements CartRepository {
  private readonly carts = new Map<string, StoredCart>();

  async get(ownerId: string): Promise<StoredCart | null> {
    const stored = this.carts.get(ownerId);
    return stored ? { items: copyItems(stored.items), updatedAt: stored.updatedAt } : null;
  }

  async save(ownerId: string, items: CartLine[], updatedAt: string): Promise<StoredCart> {
    this.carts.set(ownerId, { items: copyItems(items), updatedAt });
    return { items: copyItems(items), updatedAt };
  }

  forgetOwner(ownerId: string): void {
    this.carts.delete(ownerId);
  }

  /** File par compte : les mutations d'un même panier s'exécutent l'une après l'autre. */
  private readonly queues = new Map<string, Promise<unknown>>();

  async mutate(ownerId: string, mutator: CartMutator, updatedAt: () => string): Promise<StoredCart> {
    const previous = this.queues.get(ownerId) ?? Promise.resolve();
    const run = previous.catch(() => undefined).then(async () => {
      const current = (await this.get(ownerId))?.items ?? [];
      return this.save(ownerId, mutator(current), updatedAt());
    });
    this.queues.set(ownerId, run);
    try {
      return await run;
    } finally {
      if (this.queues.get(ownerId) === run) this.queues.delete(ownerId);
    }
  }
}

/** Ligne de `public.carts`. */
export interface CartRow {
  owner_id: string;
  items: CartLine[] | null;
  updated_at: string;
}

/**
 * Lignes relues depuis le jsonb : seuls les champs du contrat sont gardés,
 * une ligne mal formée (écrite hors API) est écartée.
 */
export function cartItemsFromJson(value: unknown): CartLine[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((raw): CartLine[] => {
    const line = raw as Partial<CartLine> | null;
    if (!line || typeof line.slug !== 'string' || typeof line.quantite !== 'number') return [];
    return [{
      slug: line.slug,
      nom: String(line.nom ?? ''),
      millesime: String(line.millesime ?? ''),
      prix: Number(line.prix ?? 0),
      quantite: line.quantite,
      stockMax: Number(line.stockMax ?? line.quantite),
      ...(typeof line.image === 'string' && line.image ? { image: line.image } : {}),
    }];
  });
}

export function cartFromRow(row: CartRow): StoredCart {
  return { items: cartItemsFromJson(row.items), updatedAt: toIso(row.updated_at) };
}

/** Paniers dans `public.carts` (une ligne par compte, filtrée sur `owner_id`). */
export class SupabaseCartRepository implements CartRepository {
  constructor(private readonly db: DbProvider = defaultDb) {}

  async get(ownerId: string): Promise<StoredCart | null> {
    const result = await this.db().from('carts').select('*').eq('owner_id', ownerId).maybeSingle();
    const row = unwrap(result, 'lecture panier') as CartRow | null;
    return row ? cartFromRow(row) : null;
  }

  async save(ownerId: string, items: CartLine[], updatedAt: string): Promise<StoredCart> {
    const result = await this.db()
      .from('carts')
      .upsert({ owner_id: ownerId, items, updated_at: updatedAt }, { onConflict: 'owner_id' })
      .select('*')
      .single();
    return cartFromRow(unwrap(result, 'enregistrement panier') as CartRow);
  }

  /**
   * Écriture conditionnelle (compare-and-swap) valable entre instances
   * serverless : la mise à jour ne s'applique que si `updated_at` n'a pas
   * changé depuis la lecture ; sinon on relit et on recalcule. Un panier
   * inexistant est créé par un insert qui échoue si une autre requête l'a
   * créé entre-temps.
   */
  async mutate(ownerId: string, mutator: CartMutator, updatedAt: () => string): Promise<StoredCart> {
    for (let attempt = 0; attempt < CART_MUTATE_MAX_ATTEMPTS; attempt += 1) {
      const read = await this.db().from('carts').select('*').eq('owner_id', ownerId).maybeSingle();
      const row = unwrap(read, 'lecture panier') as CartRow | null;
      const items = mutator(row ? cartFromRow(row).items : []);
      const stamp = updatedAt();
      if (row) {
        const write = await this.db()
          .from('carts')
          .update({ items, updated_at: stamp })
          .eq('owner_id', ownerId)
          .eq('updated_at', row.updated_at)
          .select('*');
        const rows = (unwrap(write, 'fusion panier') ?? []) as CartRow[];
        if (rows.length === 1) return cartFromRow(rows[0]);
      } else {
        const write = await this.db().from('carts').insert({ owner_id: ownerId, items, updated_at: stamp }).select('*');
        // 23505 : une autre requête vient de créer le panier, on recommence avec son contenu.
        if (write.error?.code !== '23505') {
          const rows = (unwrap(write, 'création panier') ?? []) as CartRow[];
          if (rows.length === 1) return cartFromRow(rows[0]);
        }
      }
    }
    throw new Error('Panier modifié simultanément : fusion abandonnée après plusieurs tentatives');
  }
}
