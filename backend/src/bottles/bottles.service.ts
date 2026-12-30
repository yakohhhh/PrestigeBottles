import { Inject, Injectable, Optional } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import { Page } from '../database/postgrest';
import { Bottle, BottleCustody, BottleScanRecord, CreateBottleInput } from '../shared/types';
import {
  BOTTLES_REPOSITORY,
  BottlePatch,
  BottlesRepository,
  createBottlesRepository,
  PlatformCellarSummary,
} from './bottles.repository';
import { ListBottlesQueryDto } from './dto/list-bottles-query.dto';
import { recordPilotEvents } from '../common/pilot-events';

export type PaginatedBottles = Page<Bottle>;

export interface CellarStats {
  totalBottles: number;
  totalReferences: number;
  /** Somme des valeurs déclarées (prix d'achat ou estimation du propriétaire). */
  totalValue: number;
  /** Moyenne des confiances renseignées (> 0) ; null si aucune n'est connue. */
  averageConfidence: number | null;
  byRegion: Record<string, number>;
}

/** Scores 0-100 stockés en entiers (`smallint`), quelle que soit la source (OCR, saisie). */
function score(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

/** Limites de la table `cellar_bottles` appliquées aussi aux créations internes (scan). */
function normalizeInput(input: CreateBottleInput): CreateBottleInput {
  return {
    ...input,
    nom: input.nom.trim().slice(0, 200) || 'Bouteille sans nom',
    appellation: (input.appellation ?? '').trim().slice(0, 200),
    confiance: score(input.confiance),
    liquidite: score(input.liquidite),
  };
}

/** Trace du scan (#209) : seulement les champs renseignés, raison bornée à 500 caractères. */
function scanRecord(input: BottleScanRecord): BottleScanRecord {
  return {
    ...(input.scanDecision ? { scanDecision: input.scanDecision } : {}),
    ...(input.scanDecisionReason?.trim() ? { scanDecisionReason: input.scanDecisionReason.trim().slice(0, 500) } : {}),
    ...(input.scanWineId ? { scanWineId: input.scanWineId } : {}),
    ...(input.scanEngine ? { scanEngine: input.scanEngine } : {}),
    ...(typeof input.scanCorrected === 'boolean' ? { scanCorrected: input.scanCorrected } : {}),
  };
}

function normalizePatch(patch: Partial<CreateBottleInput>): BottlePatch {
  const next: BottlePatch = {};
  for (const [key, value] of Object.entries(patch) as [keyof CreateBottleInput, unknown][]) {
    if (value !== undefined) (next as Record<string, unknown>)[key] = value;
  }
  if (typeof next.confiance === 'number') next.confiance = score(next.confiance);
  if (typeof next.liquidite === 'number') next.liquidite = score(next.liquidite);
  return next;
}

/**
 * Cave personnelle, isolée par utilisateur. Persistée dans Supabase
 * (`cellar_bottles`) quand les comptes et la base sont configurés, sinon en
 * mémoire. Aucune cave de démonstration : un nouveau compte part d'une cave vide.
 */
@Injectable()
export class BottlesService {
  private readonly repository: BottlesRepository;

  constructor(@Optional() @Inject(BOTTLES_REPOSITORY) repository?: BottlesRepository) {
    this.repository = repository ?? createBottlesRepository();
  }

  async createBottle(createBottleDto: CreateBottleInput, ownerId: string): Promise<Bottle> {
    const input = normalizeInput(createBottleDto);
    const bottle: Bottle = {
      nom: input.nom,
      appellation: input.appellation,
      region: input.region,
      millesime: input.millesime,
      quantite: input.quantite,
      valeurUnitaire: input.valeurUnitaire,
      confiance: input.confiance,
      liquidite: input.liquidite,
      tendance12m: input.tendance12m,
      ...(input.color ? { color: input.color } : {}),
      ...(input.barcode ? { barcode: input.barcode } : {}),
      ...(input.condition ? { condition: input.condition } : {}),
      ...(input.format ? { format: input.format } : {}),
      ...(input.emplacement?.trim() ? { emplacement: input.emplacement.trim() } : {}),
      ...scanRecord(input),
      id: uuidv4(),
      ownerId,
      addedAt: new Date().toISOString(),
    };
    return this.repository.insert(bottle);
  }

  /** Cave d'un utilisateur, triée par date d'ajout décroissante. */
  async getAllBottles(ownerId: string): Promise<Bottle[]> {
    return this.repository.findAll(ownerId);
  }

  /** Agrégats toutes caves confondues (usage interne admin uniquement — jamais exposé tel quel). */
  async getPlatformSummary(lowQuantityThreshold: number, limit = 100): Promise<PlatformCellarSummary> {
    return this.repository.platformSummary(lowQuantityThreshold, limit);
  }

  async listBottles(query: ListBottlesQueryDto, ownerId: string): Promise<PaginatedBottles> {
    return this.repository.list(
      {
        page: query.page ?? 1,
        pageSize: query.pageSize ?? 20,
        search: query.search?.trim() || undefined,
        region: query.region,
        color: query.color,
        millesime: query.millesime,
        priceMin: query.priceMin,
        priceMax: query.priceMax,
        sortBy: query.sortBy ?? 'addedAt',
        sortOrder: query.sortOrder ?? 'desc',
      },
      ownerId,
    );
  }

  async getBottleById(id: string, ownerId: string): Promise<Bottle | null> {
    // Une bouteille d'un autre utilisateur est indistinguable d'une bouteille
    // inexistante (pas de fuite d'information).
    return this.repository.findById(id, ownerId);
  }

  async updateBottle(
    id: string,
    updateBottleDto: Partial<CreateBottleInput>,
    ownerId: string,
  ): Promise<Bottle | null> {
    const patch = normalizePatch(updateBottleDto);
    if (patch.condition) {
      // Fusion partielle de l'état (#256) : modifier le niveau ne doit pas effacer l'étiquette ou la provenance.
      const current = await this.repository.findById(id, ownerId);
      if (!current) return null;
      const provided = Object.fromEntries(Object.entries(patch.condition).filter(([, value]) => value !== undefined));
      patch.condition = { ...(current.condition ?? {}), ...provided };
    }
    if (typeof patch.emplacement === 'string') patch.emplacement = patch.emplacement.trim() || null;
    // 75 cl est le format par défaut : « bouteille » efface la colonne (absente = 75 cl).
    if (patch.format === 'bouteille') patch.format = null;
    const updated = await this.repository.update(id, patch, ownerId);
    if (updated) await recordPilotEvents(['correction']);
    return updated;
  }

  /**
   * Décision du membre sur le rapprochement de sa bouteille avec le
   * référentiel (#254), enregistrée dans la trace du scan : la seule écriture
   * de ces champs après la création (`UpdateBottleDto` les refuse).
   */
  async recordMarketMatchDecision(
    id: string,
    decision: Required<Pick<BottleScanRecord, 'scanDecision' | 'scanDecisionReason' | 'scanWineId'>>,
    ownerId: string,
  ): Promise<Bottle | null> {
    return this.repository.update(id, scanRecord(decision), ownerId);
  }

  /** Affecte la garde (domicile / entrepôt pro / sous douane, #85). */
  async setCustody(id: string, custody: BottleCustody, ownerId: string): Promise<Bottle | null> {
    return this.repository.update(id, { custody }, ownerId);
  }

  async deleteBottle(id: string, ownerId: string): Promise<boolean> {
    return this.repository.delete(id, ownerId);
  }

  /** Efface de la mémoire les données d'un compte supprimé (#262). */
  forgetOwner(ownerId: string): void {
    this.repository.forgetOwner?.(ownerId);
  }

  async getCellarStats(ownerId: string): Promise<CellarStats> {
    const bottles = await this.repository.findAll(ownerId);

    const byRegion: Record<string, number> = {};
    for (const b of bottles) byRegion[b.region] = (byRegion[b.region] || 0) + b.quantite;

    // 0 = confiance inconnue (scan sans cote) : exclue de la moyenne.
    const rated = bottles.filter((b) => b.confiance > 0);
    return {
      totalBottles: bottles.reduce((sum, b) => sum + b.quantite, 0),
      totalReferences: bottles.length,
      totalValue: bottles.reduce((sum, b) => sum + b.valeurUnitaire * b.quantite, 0),
      averageConfidence:
        rated.length > 0 ? Math.round(rated.reduce((sum, b) => sum + b.confiance, 0) / rated.length) : null,
      byRegion,
    };
  }
}
