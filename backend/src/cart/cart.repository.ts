import { DbProvider, defaultDb, toIso, unwrap } from '../database/postgrest';
import { userDataPersisted } from '../database/supabase-admin';
import { CartLine } from './cart.types';

export const CART_REPOSITORY = Symbol('CART_REPOSITORY');

export interface StoredCart {
  items: CartLine[];
  updatedAt: string;
}

/** Un panier par compte ; l'écriture remplace l'état complet (idempotente). */
export interface CartRepository {
  get(ownerId: string): Promise<StoredCart | null>;
  save(ownerId: string, items: CartLine[], updatedAt: string): Promise<StoredCart>;
}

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
}
