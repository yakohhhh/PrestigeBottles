import { Injectable } from '@nestjs/common';
import { BottlesService } from '../bottles/bottles.service';
import { InsightsService } from '../insights/insights.service';
import { Bottle, REGIONS, Region, WineColor } from '../shared/types';
import { regionLabel } from '../shared/regions';
import { RecommendationAction } from '../market/recommendation';

export interface QueryInterpretation {
  intent: 'liste' | 'valeur' | 'compte' | 'recommandation';
  filters: {
    region?: Region;
    color?: WineColor;
    priceMin?: number;
    priceMax?: number;
    millesimeMin?: number;
    millesimeMax?: number;
    action?: RecommendationAction;
  };
}

export interface NlQueryResult {
  question: string;
  interpretation: QueryInterpretation;
  /** Réponse en français, prête à afficher. */
  answer: string;
  items: Bottle[];
  /** Somme des valeurs déclarées (saisies par le propriétaire), pas une cote de marché. */
  totalValueEur: number;
}

function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
}

const COLOR_KEYWORDS: Record<string, WineColor> = {
  rouge: 'Rouge',
  rouges: 'Rouge',
  blanc: 'Blanc',
  blancs: 'Blanc',
  rose: 'Rose',
  roses: 'Rose',
  effervescent: 'Effervescent',
  effervescents: 'Effervescent',
  bulles: 'Effervescent',
};

/**
 * Requêtes en langage naturel sur la cave (#88).
 *
 * Implémentation par règles (déterministe, auditable, sans dépendance à un
 * LLM externe) couvrant les questions courantes : régions, couleurs, bornes
 * de prix et de millésime, valeur totale, comptage, actions recommandées.
 * Le parseur est isolé derrière `parse()` : un backend LLM pourra s'y
 * substituer sans changer le contrat de l'API.
 */
@Injectable()
export class NlQueryService {
  constructor(
    private readonly bottlesService: BottlesService,
    private readonly insightsService: InsightsService,
  ) {}

  parse(question: string): QueryInterpretation {
    const text = normalize(question);
    const filters: QueryInterpretation['filters'] = {};

    for (const region of REGIONS) {
      if (text.includes(normalize(region)) || text.includes(normalize(regionLabel(region)))) {
        filters.region = region;
        break;
      }
    }

    for (const [keyword, color] of Object.entries(COLOR_KEYWORDS)) {
      if (new RegExp(`\\b${keyword}\\b`).test(text)) {
        filters.color = color;
        break;
      }
    }

    const priceMin = text.match(/plus de (\d[\d\s]*)\s*(?:€|euros?)/);
    if (priceMin) filters.priceMin = Number(priceMin[1].replace(/\s/g, ''));
    const priceMax = text.match(/moins de (\d[\d\s]*)\s*(?:€|euros?)/);
    if (priceMax) filters.priceMax = Number(priceMax[1].replace(/\s/g, ''));

    const yearAfter = text.match(/apres (\d{4})|depuis (\d{4})|posterieurs? a (\d{4})/);
    if (yearAfter) filters.millesimeMin = Number(yearAfter[1] ?? yearAfter[2] ?? yearAfter[3]);
    const yearBefore = text.match(/avant (\d{4})|anterieurs? a (\d{4})/);
    if (yearBefore) filters.millesimeMax = Number(yearBefore[1] ?? yearBefore[2]);
    // Année plausible (18xx-20xx) et pas un montant ("de 1000 €").
    const exactYear = text.match(/(?:de|du millesime|millesime)\s+((?:18|19|20)\d{2})(?!\s*(?:€|euros?))\b/);
    if (exactYear && !yearAfter && !yearBefore) {
      filters.millesimeMin = Number(exactYear[1]);
      filters.millesimeMax = Number(exactYear[1]);
    }

    let intent: QueryInterpretation['intent'] = 'liste';
    if (/\bcombien de\b/.test(text)) {
      intent = 'compte';
    } else if (/valeur|vaut|combien\b|estimation|prix total/.test(text)) {
      intent = 'valeur';
    }
    if (/\ba (?:boire|vendre|garder)\b|dois-je (?:boire|vendre|garder)|(?:boire|vendre|garder) (?:maintenant|cette annee|ce trimestre)/.test(text)) {
      intent = 'recommandation';
      if (text.includes('boire')) filters.action = 'boire';
      else if (text.includes('vendre')) filters.action = 'vendre';
      else if (text.includes('garder')) filters.action = 'garder';
    }

    return { intent, filters };
  }

  async execute(question: string, ownerId: string): Promise<NlQueryResult> {
    const interpretation = this.parse(question);
    const { filters } = interpretation;
    let bottles = await this.bottlesService.getAllBottles(ownerId);

    if (filters.region) bottles = bottles.filter((b) => b.region === filters.region);
    if (filters.color) bottles = bottles.filter((b) => b.color === filters.color);
    if (filters.priceMin !== undefined) bottles = bottles.filter((b) => b.valeurUnitaire >= filters.priceMin!);
    if (filters.priceMax !== undefined) bottles = bottles.filter((b) => b.valeurUnitaire <= filters.priceMax!);
    if (filters.millesimeMin !== undefined) {
      bottles = bottles.filter((b) => /^\d{4}$/.test(b.millesime) && Number(b.millesime) >= filters.millesimeMin!);
    }
    if (filters.millesimeMax !== undefined) {
      bottles = bottles.filter((b) => /^\d{4}$/.test(b.millesime) && Number(b.millesime) <= filters.millesimeMax!);
    }

    // Boire / garder sans fenêtre de dégustation sourcée : « inconnu », pas « aucune bouteille » (#79).
    let windowUnknown = false;
    if (interpretation.intent === 'recommandation' && filters.action) {
      const recommendations = await this.insightsService.getCellarRecommendations(ownerId);
      const matching = new Set(
        recommendations.items.filter((i) => i.action === filters.action).map((i) => i.bottleId),
      );
      windowUnknown = bottles.length > 0 && filters.action !== 'vendre' && recommendations.summary.sansRecommandation > 0;
      bottles = bottles.filter((b) => matching.has(b.id));
    }

    const totalValueEur = bottles.reduce((sum, b) => sum + b.valeurUnitaire * b.quantite, 0);
    const totalCount = bottles.reduce((sum, b) => sum + b.quantite, 0);

    const scope = this.describeScope(interpretation);
    let answer: string;
    switch (interpretation.intent) {
      case 'valeur':
        answer =
          `La valeur déclarée de votre cave${scope} est de ${totalValueEur.toLocaleString('fr-FR')} € ` +
          `(${totalCount} bouteille${totalCount > 1 ? 's' : ''}, ${bottles.length} référence${bottles.length > 1 ? 's' : ''}). ` +
          `Il s'agit des valeurs que vous avez saisies, pas d'une cote de marché : les cotes issues des ventes comparables sont sur le tableau de bord.`;
        break;
      case 'compte':
        answer = `Vous avez ${totalCount} bouteille${totalCount > 1 ? 's' : ''}${scope}, réparties sur ${bottles.length} référence${bottles.length > 1 ? 's' : ''}.`;
        break;
      case 'recommandation':
        answer =
          bottles.length === 0
            ? windowUnknown
              ? `Aucun conseil pour ${filters.action}${scope} : la fenêtre de dégustation n'est pas connue, aucune source ne la publie.`
              : `Aucune bouteille à ${filters.action}${scope} pour le moment.`
            : `${bottles.length} référence${bottles.length > 1 ? 's' : ''} à ${filters.action}${scope} : ${bottles
                .slice(0, 5)
                .map((b) => `${b.nom} ${b.millesime !== 'NV' ? b.millesime : ''}`.trim())
                .join(', ')}${bottles.length > 5 ? '…' : ''}.`;
        break;
      default:
        answer =
          bottles.length === 0
            ? `Aucune bouteille trouvée${scope}.`
            : `${bottles.length} référence${bottles.length > 1 ? 's' : ''}${scope}, valeur déclarée totale ${totalValueEur.toLocaleString('fr-FR')} €.`;
    }

    return { question, interpretation, answer, items: bottles, totalValueEur };
  }

  private describeScope(interpretation: QueryInterpretation): string {
    const parts: string[] = [];
    const { filters } = interpretation;
    if (filters.region) parts.push(`en ${filters.region}`);
    if (filters.color) parts.push(`en ${filters.color.toLowerCase()}`);
    if (filters.priceMin !== undefined) parts.push(`à plus de ${filters.priceMin} €`);
    if (filters.priceMax !== undefined) parts.push(`à moins de ${filters.priceMax} €`);
    if (filters.millesimeMin !== undefined && filters.millesimeMin === filters.millesimeMax) {
      parts.push(`du millésime ${filters.millesimeMin}`);
    } else {
      if (filters.millesimeMin !== undefined) parts.push(`après ${filters.millesimeMin}`);
      if (filters.millesimeMax !== undefined) parts.push(`avant ${filters.millesimeMax}`);
    }
    return parts.length > 0 ? ` ${parts.join(', ')}` : '';
  }
}
