import type { WineFlavorProfile, WineProfile, WineProfileCandidate, WineProfileRequest, WineProfileStatus } from './contract';
import {
  GRAPEMINDS_DEFAULT_LANG,
  GrapemindsClient,
  grapemindsTextLanguage,
  type GrapemindsSearchItem,
  type GrapemindsText,
  type GrapemindsWine,
} from './connectors/grapeminds';
import { pickGrapemindsMatch } from './connectors/grapeminds-match';

const ATTRIBUTION = { label: 'Données grapeminds', url: 'https://grapeminds.eu' } as const;
const FLAVOR_KEYS: (keyof WineFlavorProfile)[] = ['sweetness', 'acidity', 'tannins', 'alcohol', 'body', 'finish'];

const STATUS_MESSAGES: Record<Exclude<WineProfileStatus, 'ok'>, string> = {
  'non-configure': "La fiche du vin n'est pas activée sur ce serveur (clé grapeminds absente).",
  introuvable: "Aucun vin correspondant n'a été trouvé chez grapeminds.",
  'quota-epuise': 'Le quota mensuel de consultations grapeminds est atteint : la fiche reviendra le mois prochain.',
  'non-autorise': 'La clé grapeminds a été refusée : un administrateur doit la vérifier.',
  indisponible: 'grapeminds est momentanément indisponible : réessayez plus tard.',
};

/** Textes grapeminds : chaîne, objet `{ text, language }` ou tableau de ces objets (langue demandée préférée). */
function textsOf(value: GrapemindsText | GrapemindsText[] | undefined, lang: string): string[] {
  if (value === null || value === undefined) return [];
  const items = Array.isArray(value) ? value : [value];
  const preferred = items.filter((item) => typeof item === 'object' && item !== null && item.language === lang);
  const chosen = preferred.length > 0 ? preferred : items;
  return chosen
    .map((item) => (typeof item === 'string' ? item : (item?.text ?? item?.text_long ?? '')))
    .map((text) => (typeof text === 'string' ? text.trim() : ''))
    .filter(Boolean);
}

function firstText(value: GrapemindsText | GrapemindsText[] | undefined, lang: string): string | null {
  return textsOf(value, lang)[0] ?? null;
}

function flavorProfileOf(wine: GrapemindsWine): WineFlavorProfile | null {
  const raw = wine.flavor_profile;
  if (!raw || typeof raw !== 'object') return null;
  const profile = Object.fromEntries(
    FLAVOR_KEYS.map((key) => {
      const value = raw[key];
      return [key, typeof value === 'number' && Number.isFinite(value) ? value : null];
    }),
  ) as unknown as WineFlavorProfile;
  return FLAVOR_KEYS.some((key) => profile[key] !== null) ? profile : null;
}

function candidateOf(item: GrapemindsSearchItem): WineProfileCandidate {
  return { id: item.id, displayName: item.display_name, producer: item.producer_display_name ?? null, color: item.color ?? null };
}

/**
 * Fiche du vin d'une bouteille de cave (grapeminds), à la demande : recherche,
 * rapprochement explicite, fiche et fenêtre de dégustation, soit 3 appels au
 * plus (mis en cache en mémoire par le client). Rien n'est écrit en base.
 */
export class WineProfileService {
  constructor(
    private readonly client: GrapemindsClient = new GrapemindsClient(),
    private readonly options: { now?: () => Date } = {},
  ) {}

  async profile(request: WineProfileRequest): Promise<WineProfile> {
    if (!this.client.configured()) return this.empty('non-configure');
    // Langue de l'utilisateur : textes, fenêtre et cache grapeminds dans cette langue.
    const lang = request.lang ?? GRAPEMINDS_DEFAULT_LANG;

    let candidates: WineProfileCandidate[] = [];
    let wineId: number;
    let confidence: 'probable' | 'incertain' | 'choisi';

    if (request.grapemindsId) {
      wineId = request.grapemindsId;
      confidence = 'choisi';
    } else {
      const query = [request.producer, request.name].filter((part) => part && part.trim()).join(' ');
      const search = await this.client.search(query, 10, lang);
      if (search.status !== 'ok') return this.empty(search.status, search.message);
      const match = pickGrapemindsMatch({ name: request.name, producer: request.producer, appellation: request.appellation }, search.data ?? []);
      candidates = match.candidates.map(({ item }) => candidateOf(item));
      if (!match.best) {
        return {
          ...this.empty('introuvable'),
          message:
            candidates.length > 0
              ? "Aucun résultat grapeminds ne correspond assez sûrement à cette bouteille : choisissez le bon vin parmi les candidats."
              : STATUS_MESSAGES.introuvable,
          candidates,
        };
      }
      wineId = match.best.id;
      confidence = match.confidence;
    }

    const wine = await this.client.wine(wineId, lang);
    if (wine.status !== 'ok' || !wine.data) {
      return { ...this.empty(wine.status === 'ok' ? 'introuvable' : wine.status, wine.message), candidates };
    }
    const data = wine.data;
    const { drinkWindow, drinkWindowNote } = await this.drinkWindow(data.id, request.vintage, lang);

    return {
      source: 'grapeminds',
      status: 'ok',
      message:
        confidence === 'incertain'
          ? 'Rapprochement à confirmer : ce vin n\'est peut-être pas celui de votre bouteille (cuvée, couleur ou mention différente possible).'
          : null,
      match: {
        id: data.id,
        displayName: data.display_name,
        producer: data.producer?.display_name ?? data.producer?.name ?? null,
        region: data.region?.name ?? null,
        country: data.region?.country ?? null,
        color: data.color ?? null,
        type: data.type ?? null,
        subType: data.sub_type ?? null,
        lwin: data.lwin ?? null,
        confidence,
      },
      candidates,
      grapes: (data.grapes ?? []).map((grape) => grape?.name).filter((name): name is string => typeof name === 'string' && name.trim() !== ''),
      description: firstText(data.description, lang),
      tastingNotes: firstText(data.tasting_notes, lang),
      contentLanguage: grapemindsTextLanguage(data.description, lang),
      pairings: textsOf(data.pairing, lang),
      flavorProfile: flavorProfileOf(data),
      drinkWindow,
      drinkWindowNote,
      quota: this.client.quota(),
      attribution: ATTRIBUTION,
      fetchedAt: this.now().toISOString(),
    };
  }

  /** Fenêtre grapeminds (années après millésime) convertie en années civiles. */
  private async drinkWindow(wineId: number, vintage: string, lang: string): Promise<Pick<WineProfile, 'drinkWindow' | 'drinkWindowNote'>> {
    const year = /^\d{4}$/.test(vintage) ? Number(vintage) : null;
    if (year === null) {
      return {
        drinkWindow: null,
        drinkWindowNote: "Vin non millésimé : grapeminds compte sa fenêtre en années après le millésime, elle ne s'applique pas ici.",
      };
    }
    const period = await this.client.drinkingPeriod(wineId, lang);
    if (period.status === 'introuvable' && period.generating) {
      return {
        drinkWindow: { fromYear: null, toYear: null, statement: null, generating: true },
        drinkWindowNote: 'Fenêtre de dégustation en cours de génération par grapeminds : réessayez dans 30 s.',
      };
    }
    if (period.status !== 'ok' || !period.data) {
      return { drinkWindow: null, drinkWindowNote: period.status === 'introuvable' ? 'Aucune fenêtre de dégustation publiée pour ce vin.' : STATUS_MESSAGES[period.status === 'ok' ? 'introuvable' : period.status] };
    }
    const from = typeof period.data.from === 'number' && Number.isFinite(period.data.from) ? year + Math.round(period.data.from) : null;
    const to = typeof period.data.to === 'number' && Number.isFinite(period.data.to) ? year + Math.round(period.data.to) : null;
    return {
      drinkWindow: { fromYear: from, toYear: to, statement: period.data.statement?.trim() || null, generating: false },
      drinkWindowNote: null,
    };
  }

  private empty(status: Exclude<WineProfileStatus, 'ok'>, message?: string): WineProfile {
    return {
      source: 'grapeminds',
      status,
      message: status === 'quota-epuise' || status === 'non-configure' || !message ? STATUS_MESSAGES[status] : `${STATUS_MESSAGES[status]} (${message})`,
      match: null,
      candidates: [],
      grapes: [],
      description: null,
      tastingNotes: null,
      contentLanguage: null,
      pairings: [],
      flavorProfile: null,
      drinkWindow: null,
      drinkWindowNote: null,
      quota: this.client.quota(),
      attribution: ATTRIBUTION,
      fetchedAt: this.now().toISOString(),
    };
  }

  private now(): Date {
    return this.options.now ? this.options.now() : new Date();
  }
}
