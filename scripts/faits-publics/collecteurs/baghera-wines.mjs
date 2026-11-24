/**
 * Baghera/wines (Genève) — ventes en salle, PDF « sale results ».
 *
 * Méthode (collecte manuelle du 2026-11-23, _tools/baghera.py) : l'archive
 * publique (`/fr/catalogue/archive`) liste les ventes (`data-type="salle"` /
 * `"vac"`, date, titre, lien). Seules les ventes en salle publient un PDF
 * « Résultats de la vente » (une ligne par lot vendu : « n° description
 * résultat », devise dans l'en-tête « RESULT (CHF) », et la phrase « Sale
 * totals are hammer price plus buyer’s premium ») ; les Wine o'clock n'ont
 * pas de résultats par lot. Le PDF ne donne ni format ni quantité : ils sont
 * lus sur la page de la vente (`/fr/catalogue/voir/<id>[/<page>]`, 50 lots par
 * page, la pagination ne liant que la page suivante, tableau « Bouteilles: 12 »,
 * « Magnums: 2 »…). La commission acheteur
 * publiée est de 22 % HT (résultat = marteau × 1,22, TVA suisse non comprise).
 *
 * Les ventes de charité sont écartées (titre). Jéroboam : contenance non
 * publiée, écarté (règle du projet).
 */
import { eur75, MAX_PER_SALE, minEur75 } from '../regles.mjs';
import { ErreurCollecte, externalRef, formatDepuisLibelle, normaliserNom, prixParBouteille } from './commun.mjs';
import { creerRapprochement } from './munich-wine-company.mjs';

export const source = {
  id: 'baghera-wines',
  fiche: 'baghera-wines',
  hotes: ['bagherawines.auction'],
  nature: 'enchères',
  license: 'Fait public publié par Baghera/wines (PDF « sale results » de la vente), cité avec sa source',
};

export const URL_ARCHIVE = 'https://www.bagherawines.auction/fr/catalogue/archive';
export const urlVente = (id, page = 1) => `https://www.bagherawines.auction/fr/catalogue/voir/${id}${page > 1 ? `/${page}` : ''}`;
const VENUE = 'Baghera/wines, Genève';
const COMMISSION_PCT = 22;
const PHRASE_FRAIS = /Sale totals are hammer price plus buyer[’']s premium/i;
const NV_TYPES = new Set(['champagne', 'vin_effervescent', 'vin_mute']);
const MILLESIME = /^(1[89]|20)\d\d$/;
const MOIS_FR = { janvier: '01', fevrier: '02', mars: '03', avril: '04', mai: '05', juin: '06', juillet: '07', aout: '08', septembre: '09', octobre: '10', novembre: '11', decembre: '12' };
const MOIS_EN = { january: '01', february: '02', march: '03', april: '04', may: '05', june: '06', july: '07', august: '08', september: '09', october: '10', november: '11', december: '12' };
const INDICES_ESPAGNE = /\b(rioja|ribera del duero|priorat|toro|bierzo|jerez|sherry|penedes|cava|rias baixas|vega[- ]sicil\w*|valbuena|tondonia|ygay|murrieta|pingus|unico|bodegas?|vi[nñ]a|gran reserva|lopez de heredia|palacios|artadi|contador|remirez|cvne|cune|pesquera|numanthia|aalto|mauro|muga|roda|teso la monja|clos mogador|clos erasmus|espa[nñ]a|spain)\b/i;

const sansAccents = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '');
const decoder = (s) => String(s ?? '').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

/** « 26 septembre 2025 » → « 2025-09-26 » ; null si illisible. */
export function dateFrancaise(texte) {
  const m = sansAccents(texte).toLowerCase().match(/(\d{1,2})\s+([a-z]+)\s+(\d{4})/);
  const mois = m && MOIS_FR[m[2]];
  return mois ? `${m[3]}-${mois}-${m[1].padStart(2, '0')}` : null;
}

/** « September 26, 2025 » → « 2025-09-26 » ; null si illisible. */
export function dateAnglaise(texte) {
  const m = String(texte ?? '').toLowerCase().match(/([a-z]+)\s+(\d{1,2}),\s+(\d{4})/);
  const mois = m && MOIS_EN[m[1]];
  return mois ? `${m[3]}-${mois}-${m[2].padStart(2, '0')}` : null;
}

/** Ventes de l'archive : `{ id, type: 'salle'|'vac', date, titre, url }`. */
export function extraireArchive(html) {
  const ventes = [];
  for (const bloc of html.split(/(?=<div class="col-md-6" data-type=")/).slice(1)) {
    const type = bloc.match(/data-type="([a-z]+)"/)?.[1];
    const id = bloc.match(/catalogue\/voir\/(\d+)"/)?.[1];
    const date = dateFrancaise(bloc.match(/<span class="body-cap-bold">([\s\S]*?)<\/span>/)?.[1]);
    const titre = decoder(bloc.match(/<h3 class="subtitle-archive">([\s\S]*?)<\/h3>/)?.[1]);
    if (type && id && date && titre) ventes.push({ id, type, date, titre, url: urlVente(id) });
  }
  return ventes;
}

/** Page d'une vente : lien du PDF de résultats, nombre de pages, lots `{ numero, titre, format, quantite, formatPublie }`. */
export function extrairePageVente(html, id) {
  const pdf = html.match(/href="([^"]*bilan\/catalogues\/[^"]*\.pdf)"[^>]*>\s*R[ée]sultats de la vente/)?.[1] ?? html.match(/href="([^"]*bilan\/catalogues\/[^"]*\.pdf)"/)?.[1] ?? null;
  const re = new RegExp(`catalogue/voir/${id}/(\\d+)`, 'g');
  let pages = 1;
  for (const m of html.matchAll(re)) pages = Math.max(pages, Number(m[1]));
  const lots = [];
  for (const bloc of html.split('<div class="lot_item">').slice(1)) {
    const numero = decoder(bloc.match(/<p class="numero[^"]*">([\s\S]*?)<\/p>/)?.[1]);
    const titre = decoder(bloc.match(/<h3><span>([\s\S]*?)<\/span><\/h3>/)?.[1]);
    const lignesTable = [...bloc.matchAll(/<tr>\s*<td>([^<]*)<\/td>\s*<td>([\s\S]*?)<\/td>/g)].map((m) => [decoder(m[1]), decoder(m[2])]);
    const formatLigne = lignesTable.find(([k]) => !/^(parcelle|estimation|)$/i.test(k.replace(/:$/, '')));
    if (!numero || !titre) continue;
    const lot = { numero, titre, format: null, quantite: null, formatPublie: formatLigne?.[0] ?? null };
    if (formatLigne) {
      lot.format = formatDuLibelle(formatLigne[0]);
      lot.quantite = /^\d+$/.test(formatLigne[1]) ? Number(formatLigne[1]) : null;
    }
    lots.push(lot);
  }
  return { pdf, pages, lots };
}

/** « Bouteilles: », « Magnum(S): », « Demie-Bouteille(S): » → format du pipeline ; null si mêlé, jéroboam ou inconnu. */
export function formatDuLibelle(libelle) {
  let t = sansAccents(libelle).toLowerCase().replace(/\(s\)/g, '').replace(/:$/, '').trim();
  if (/\bet\b|&|\//.test(t)) return null; // « Magnum(S) Et Bouteille(S) » : formats mêlés
  if (/jeroboam/.test(t)) return null; // 3, 4,5 ou 5 L : contenance non publiée
  t = t.replace(/^demie-/, 'demi-').replace(/s$/, '');
  return formatDepuisLibelle(t)?.format ?? null;
}

/** Texte du PDF : devise de l'en-tête, date, lieu, phrase des frais, résultats `{ numero → { resultat, description } }`. */
export function extraireResultats(texte) {
  const lignes = texte.split(/\f|\n/).map((l) => l.trim()).filter(Boolean);
  const devise = texte.match(/RESULT \(([A-Z]{3})\)/)?.[1] ?? null;
  const date = dateAnglaise(lignes.find((l) => dateAnglaise(l)));
  const lieu = lignes[3] ?? '';
  const fraisInclus = PHRASE_FRAIS.test(texte);
  const resultats = new Map();
  for (const l of lignes) {
    const m = l.match(/^(\d{1,4})\s+(.+?)\s+([\d']+(?:\.\d{2})?)$/);
    if (m && !resultats.has(m[1])) resultats.set(m[1], { description: m[2].trim(), resultat: Number(m[3].replace(/'/g, '')) });
  }
  return { devise, date, lieu, fraisInclus, resultats };
}

/** Montant tel qu'imprimé dans le PDF : « 3'416.00 ». */
const montantPdf = (n) => n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, "'");

/** Pays du lieu de vente d'après l'en-tête du PDF (siège genevois par défaut). */
function paysDuLieu(lieu) {
  if (/hong[- ]?kong/i.test(lieu)) return 'HK';
  if (/singap/i.test(lieu)) return 'SG';
  if (/france/i.test(lieu)) return 'FR';
  return 'CH';
}

/** « Bodegas Vega Sicilia, Unico - 1953 » → `{ libelle, vintage }`. */
export function decomposerTitre(titre) {
  const m = titre.match(/^(.*?)\s+-\s+(\S.*)$/);
  const libelle = (m ? m[1] : titre).trim();
  const fin = (m ? m[2] : '').trim();
  const vintage = MILLESIME.test(fin) ? fin : fin.toUpperCase() === 'NV' ? 'NV' : null;
  return { libelle, vintage, brut: fin };
}

/** Voir CONTRAT.md : `collecter({ depuis, jusqu, referentiel, http, log, maxRequetes })`. */
export async function collecter(ctx) {
  const { depuis, jusqu, referentiel, http, log = () => {}, maxRequetes = 400 } = ctx;
  const notes = [];
  const compteurs = {};
  const compter = (k) => {
    compteurs[k] = (compteurs[k] ?? 0) + 1;
  };
  let pagesLues = 0;
  const budget = () => http.requetes < maxRequetes;
  const lignes = [];
  const horsReferentiel = [];
  const fin = () => {
    notes.push(`compteurs : ${JSON.stringify(compteurs)}`);
    return { lignes, horsReferentiel, pagesLues, notes };
  };
  if (!budget()) {
    notes.push(`plafond de ${maxRequetes} requêtes atteint avant l'archive`);
    return fin();
  }
  const archive = await http.get(URL_ARCHIVE);
  pagesLues += 1;
  const ventes = extraireArchive(archive.texte);
  if (!ventes.length) throw new ErreurCollecte('archive sans vente lisible', { url: URL_ARCHIVE });
  const rapprocher = creerRapprochement(referentiel);
  const nvAutorise = new Map(referentiel.map((v) => [v.name, Boolean(v.nvAllowed) || NV_TYPES.has(v.wineType)]));

  for (const vente of ventes.filter((v) => v.date >= depuis && v.date <= jusqu).sort((a, b) => (a.date < b.date ? 1 : -1))) {
    if (vente.type !== 'salle') {
      compter('Wine o’clock (pas de résultats par lot)');
      continue;
    }
    if (/charit/i.test(sansAccents(vente.titre))) {
      compter('vente de charité écartée');
      notes.push(`${vente.date} ${vente.titre} : écartée (vente de charité)`);
      continue;
    }
    if (!budget()) {
      notes.push(`plafond de ${maxRequetes} requêtes atteint avant ${vente.titre}`);
      break;
    }
    const page1 = await http.get(vente.url);
    pagesLues += 1;
    const premiere = extrairePageVente(page1.texte, vente.id);
    if (!premiere.pdf) {
      compter('vente en salle sans PDF de résultats');
      notes.push(`${vente.date} ${vente.titre} : pas de PDF « Résultats de la vente »`);
      continue;
    }
    const lots = [...premiere.lots];
    let plafond = false;
    // la pagination ne lie que la page suivante : on avance tant qu'une page liée existe et qu'elle a des lots
    let dernierePage = premiere.pages;
    for (let p = 2; p <= dernierePage; p += 1) {
      if (!budget()) {
        plafond = true;
        break;
      }
      const page = extrairePageVente((await http.get(urlVente(vente.id, p))).texte, vente.id);
      pagesLues += 1;
      if (!page.lots.length) break;
      lots.push(...page.lots);
      dernierePage = Math.max(dernierePage, page.pages);
    }
    if (plafond || !budget()) {
      notes.push(`plafond de ${maxRequetes} requêtes atteint pendant ${vente.titre} : vente non relevée`);
      break;
    }
    const pdfUrl = new URL(premiere.pdf, vente.url).href;
    const pdf = extraireResultats(await http.pdfTexte(pdfUrl));
    pagesLues += 1;
    if (!pdf.devise || !pdf.resultats.size) {
      compter('PDF sans tableau de résultats');
      notes.push(`${vente.date} ${vente.titre} : PDF sans résultats par lot (${pdfUrl})`);
      continue;
    }
    if (!pdf.fraisInclus) {
      compter('PDF sans mention des frais');
      notes.push(`${vente.date} ${vente.titre} : le PDF ne dit pas que le résultat inclut la commission, vente écartée`);
      continue;
    }
    if (pdf.date && pdf.date !== vente.date) {
      compter('date du PDF différente de l’archive');
      notes.push(`${vente.date} ${vente.titre} : date du PDF ${pdf.date} différente, vente écartée`);
      continue;
    }
    const pays = paysDuLieu(pdf.lieu);
    const parVin = new Map();
    let n = 0;
    for (const lot of lots) {
      const res = pdf.resultats.get(lot.numero);
      if (!res) {
        compter('lot sans résultat (invendu ou retiré)');
        continue;
      }
      if (normaliserNom(res.description) !== normaliserNom(lot.titre)) {
        compter('description du PDF différente de la page');
        continue;
      }
      if (!lot.format || !lot.quantite) {
        compter(`format non retenu : ${lot.formatPublie ?? '?'}`);
        continue;
      }
      const { libelle, vintage: lu, brut } = decomposerTitre(lot.titre);
      const vin = rapprocherLibelle(rapprocher, libelle);
      let vintage = lu;
      if (!vintage) {
        if (!brut && vin && nvAutorise.get(vin.name)) vintage = 'NV';
        else {
          compter('millésime non retenu');
          continue;
        }
      }
      const price = prixParBouteille(res.resultat, lot.quantite);
      if (eur75({ price, currency: pdf.devise, format: lot.format }) < minEur75(pdf.devise)) {
        compter('sous le seuil');
        continue;
      }
      const marteau = Math.round((res.resultat / (1 + COMMISSION_PCT / 100)) * 100) / 100;
      const base = {
        vintage,
        kind: 'enchere_frais_inclus',
        price,
        currency: pdf.devise,
        format: lot.format,
        lot_quantity: lot.quantite,
        buyer_premium_pct: COMMISSION_PCT,
        observed_at: vente.date,
        country: pays,
        venue: VENUE,
        sale_name: vente.titre,
        lot_number: lot.numero,
        url: pdfUrl,
        license: source.license,
        source_title: `${vente.titre} — sale results`,
        source_published_at: vente.date,
        evidence: `${lot.numero} ${res.description} ${montantPdf(res.resultat)} — hammer price plus buyer’s premium`.split(/\s+/).slice(0, 15).join(' '),
        notes:
          `Résultat du lot ${res.resultat.toFixed(2)} ${pdf.devise} ÷ ${lot.quantite} ; le PDF dit « Sale totals are hammer price plus buyer’s premium » ; ` +
          `commission acheteur publiée ${COMMISSION_PCT} % HT (marteau déduit ${marteau.toFixed(2)} ${pdf.devise}), TVA suisse éventuelle non comprise ; ` +
          `format et quantité lus sur la page de la vente (« ${lot.formatPublie} ${lot.quantite} ») ; lieu publié « ${pdf.lieu} » ; page de la vente ${vente.url}`,
      };
      if (vin) {
        const cle = `${vin.name}|${vintage}`;
        parVin.set(cle, (parVin.get(cle) ?? 0) + 1);
        if (parVin.get(cle) > MAX_PER_SALE) {
          compter(`au-delà de ${MAX_PER_SALE} lots par vente et vin × millésime`);
          continue;
        }
        const complete = { wine_name: vin.name, producer: vin.producer, wine_type: vin.wineType, ...base };
        lignes.push({ ...complete, external_ref: externalRef(complete) });
        n += 1;
        compter('appariés');
      } else if (INDICES_ESPAGNE.test(sansAccents(lot.titre))) {
        const [producteur, ...reste] = libelle.split(',');
        const complete = { wine_name: libelle, producer: '', producer_publie: producteur.trim(), appellation_publiee: reste.join(',').trim(), ...base };
        horsReferentiel.push({ ...complete, external_ref: externalRef(complete) });
        compter('hors référentiel (espagnols)');
      } else compter('hors référentiel (autres)');
    }
    log(`baghera-wines : ${vente.date} ${vente.titre} : ${lots.length} lots listés, ${pdf.resultats.size} résultats, ${n} lignes`);
    notes.push(`${vente.date} ${vente.titre} : ${n} lignes (${pdf.resultats.size} résultats au PDF, ${lots.length} lots listés) — ${pdfUrl}`);
  }
  return fin();
}

/** « R. López de Heredia, Viña Tondonia Gran Reserva » : libellé entier, producteur + vin joints, puis chaque segment. */
export function rapprocherLibelle(rapprocher, libelle) {
  const segments = libelle.split(',').map((s) => s.trim()).filter(Boolean);
  for (const candidat of [libelle, segments.join(' '), ...segments]) {
    const vin = rapprocher(candidat, libelle);
    if (vin) return vin;
  }
  return null;
}
