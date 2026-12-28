/**
 * Collecteur Lyon Enchères (lyon-encheres.fr, CONTRAT.md) : pages publiques
 * des ventes passées (« Adjugé : X € » par lot), prix marteau avec le taux de
 * frais acheteur publié dans la description de la vente.
 *
 * Méthode (exploration manuelle du 2026-11-23, portée ici) :
 *  1. liste des résultats `/fr/resultats/resultats_ventes/` puis `?r=N`
 *     (12 ventes par page, de la plus récente à la plus ancienne) : ventes dont
 *     le titre ou le descriptif parle de vins, spiritueux ou arts de la table
 *     (les ventes « arts de la table » de la maison comportent des vins) ;
 *     ventes caritatives écartées ; arrêt dès qu'une page passe sous `depuis` ;
 *  2. page de la vente `/fr/auction-<id>-<slug>` puis `?r=N` (120 lots par page) :
 *     titre, date (« Mardi 05 Décembre 2023 à 10h »), frais (« frais de vente :
 *     25,2% » ; « frais judiciaires de 14,28% TTC » pour les lots précédés d'un
 *     astérisque), lots (numéro, description, « Estimation », « Adjugé ») ;
 *  3. la description de la liste est tronquée (« … ») : quand elle contient un
 *     indice du référentiel (nom, alias ou producteur), la page publique du lot
 *     est lue pour la description complète et le prix est recoupé ;
 *  4. description → quantité et format (« 6 B R », « Une BOUTEILLE de »,
 *     « Magnum, … »), millésime, libellé ; lots mixtes écartés ; rapprochement
 *     exact au référentiel, jamais approché (même règle qu'Avignon :
 *     `rapprocherFr`) ; cuvées espagnoles non rattachées → `horsReferentiel`.
 *
 * Prix : « Adjugé » = prix marteau → `enchere_marteau`, `buyer_premium_pct`
 * publié (TTC). Les pages sont servies rendues côté serveur : la pagination
 * `goToParameter('r', N)` du site correspond au paramètre d'URL `?r=N`.
 */
import { ErreurCollecte, externalRef, indexerReferentiel, nombreDepuisLibelle, normaliserNom, prixParBouteille } from './commun.mjs';
import { creerLecteur, indicesEspagnols, texteBrut } from './bonhams.mjs';
import { analyserDescriptionFr, appellationsParVin, dateFrancaise, rapprocherFr, vinsNommesParAppellation } from './avignon-encheres.mjs';

export const source = {
  id: 'lyon-encheres',
  fiche: 'lyon-encheres',
  hotes: ['lyon-encheres.fr'],
  nature: 'enchères',
  license: 'Fait public publié par Lyon Enchères (page de la vente avec résultats), cité avec sa source',
};

const BASE = 'https://www.lyon-encheres.fr';
const LISTE = `${BASE}/fr/resultats/resultats_ventes/`;
const MAX_PAGES_LISTE = 120;
const MAX_PAGES_VENTE = 20;
/**
 * Lieu de la vente (#332). La page de chaque vente publie l'adresse de la salle
 * dans son encadré (« Hôtel des ventes L'Annexe, 18, boulevard des Nations,
 * 69960 Corbas ») : la ville est lue là, et non déduite de la maison, dont les
 * bureaux sont à Lyon. À défaut d'encadré lisible, le titre ou le descriptif
 * qui nomment Corbas ou l'Annexe, sinon Lyon.
 */
export const lieuDeVente = (titre, descriptif = '', villePubliee = null) =>
  `Lyon Enchères (Hôtel des Ventes de Lyon), ${villePubliee ?? (/corbas|annexe/i.test(`${titre} ${descriptif}`) ? 'Corbas' : 'Lyon')}`;

/** Ville de la salle publiée dans l'encadré d'adresse de la page d'une vente (« 69960 Corbas » → « Corbas »), null si absente. */
export function villeDeLaVente(html) {
  const encadre = String(html ?? '').match(/<div id="aside"><div><b>[^<]*<\/b>(.*?)T[ée]l[ée]phone/s)?.[1];
  const ligne = (encadre ?? '').split(/<br\s*\/?>/).map(texteBrut).find((texte) => /^\d{5}\s+\p{L}/u.test(texte));
  // « 69007 Lyon 7e » : l'arrondissement n'est pas gardé.
  const ville = ligne?.replace(/^\d{5}\s+/, '').replace(/\s+\d+\s*(?:e|er|ème|eme)$/i, '').trim();
  if (!ville) return null;
  return ville.toLowerCase().replace(/(^|[\s-])\p{L}/gu, (lettre) => lettre.toUpperCase());
}

const absolue = (href) => (href?.startsWith('http') ? href : `${BASE}${href ?? ''}`).replace(/[?#].*$/, '');
const avecPage = (url, page) => (page > 1 ? `${url}?r=${page}` : url);

/** Ventes d'une page de la liste des résultats : `[{ url, titre, date, descriptif }]`. */
export function ventesDeListe(html) {
  const ventes = [];
  for (const m of String(html ?? '').matchAll(/<div class="txt"><a href="([^"]+)"><h3>(.*?)<\/h3><\/a><div class="date">(.*?)<\/div>(?:<div class="head">(.*?)<\/a><\/div>)?/gs)) {
    ventes.push({ url: absolue(m[1]), titre: texteBrut(m[2]), date: dateFrancaise(m[3]), descriptif: m[4] ? texteBrut(m[4]) : '' });
  }
  return ventes;
}

export const estVenteDeVins = (titre, descriptif = '') => /\b(?:vins?|spiritueux|arts? de la table)\b/i.test(texteBrut(`${titre} ${descriptif}`));
export const estVenteCaritative = (titre, descriptif = '') => /caritative|au profit|bienfaisance|charit/i.test(texteBrut(`${titre} ${descriptif}`));

/** Dernière page de la pagination `goToParameter('r', N)` d'une page (1 si absente). */
export function dernierePage(html) {
  let max = 1;
  const nav = String(html ?? '').match(/<nav class="navauction">(.*?)<\/nav>/s)?.[1] ?? String(html ?? '');
  for (const m of nav.matchAll(/goToParameter\('r',\s*(\d+)\)/g)) max = Math.max(max, Number(m[1]));
  for (const m of nav.matchAll(/<span>(\d+)<\/span>/g)) max = Math.max(max, Number(m[1]));
  return max;
}

/** Taux de frais publiés dans la description de la vente : `{ volontaire, judiciaire }` (TTC, null si absents). */
export function fraisPublies(html) {
  const texte = texteBrut(String(html ?? '').replace(/<head>.*?<\/head>/s, ''));
  const volontaire = texte.match(/frais de vente\s*:\s*(\d+(?:[.,]\d+)?)\s*%/i);
  const judiciaire = texte.match(/judiciaires?\s*(?:de\s*)?(\d+(?:[.,]\d+)?)\s*%/i);
  return { volontaire: volontaire ? Number(volontaire[1].replace(',', '.')) : null, judiciaire: judiciaire ? Number(judiciaire[1].replace(',', '.')) : null };
}

const montantAdjuge = (texte) => {
  const m = texteBrut(texte).match(/Adjug[ée]\s*:\s*([\d\s .,]+)\s*€/i);
  if (!m) return null;
  const n = nombreDepuisLibelle(m[1]);
  return Number.isFinite(n) && n > 0 ? { montant: n, texte: `Adjugé : ${m[1].replace(/\s+/g, ' ').trim()} €` } : null;
};

/**
 * Page d'une vente → `{ titre, date, frais, pages, lots: [{ numero, href, description, tronquee, estimation, adjuge }] }`.
 * `adjuge` : `{ montant, texte }` ou null (invendu / résultat non publié).
 */
export function analyserPageVente(html) {
  const h = String(html ?? '');
  const titre = texteBrut(h.match(/<h1>(.*?)<\/h1>/s)?.[1] ?? '');
  const date = dateFrancaise(h.match(/class="auction_date">(.*?)<\/div>/s)?.[1] ?? '');
  const lots = [];
  for (const bloc of h.split('<div class="lotitem">').slice(1)) {
    const desc = bloc.match(/<div class="lotitem_desc"><a href="([^"]+)">(.*?)<\/a>/s);
    if (!desc) continue;
    const numero = texteBrut(bloc.match(/<div class="lotitem_ref">(.*?)<\/div>/s)?.[1] ?? '').replace(/^Lot\s*/i, '').trim();
    const description = texteBrut(desc[2].replace(/<br\s*\/?>/g, ' '));
    const prix = bloc.match(/<div class="lotitem_price">(.*?)<\/div>/s)?.[1] ?? '';
    lots.push({
      numero,
      href: desc[1],
      description,
      tronquee: /(?:\.\.\.|…)$/.test(description),
      estimation: texteBrut(prix).match(/Estimation\s*:\s*([^A]*?)(?:\s*Adjug|$)/i)?.[1]?.trim() ?? null,
      adjuge: montantAdjuge(prix),
    });
  }
  return { titre, date, frais: fraisPublies(h), pages: dernierePage(h), lots };
}

/**
 * Page d'un lot → `{ description, adjuge }` : description complète (paragraphe
 * qui précède « Estimation », l'en-tête `<h1>` pouvant être abrégé), prix recoupé.
 */
export function analyserPageLot(html) {
  const h = String(html ?? '');
  const paragraphe = h.match(/<p>((?:(?!<p>).)*?)<\/p>\s*<p>\s*Estimation/s)?.[1];
  const h1 = h.match(/<h1>(.*?)<\/h1>/s)?.[1] ?? '';
  const description = texteBrut((paragraphe ?? h1.replace(/^.*?<br\s*\/?>/s, '')).replace(/<br\s*\/?>/g, ' ')).replace(/^Lot\s*\S+\s*/i, '').trim();
  const prix = h.match(/<p>\s*Estimation.*?<\/p>/s)?.[0] ?? '';
  return { description, adjuge: montantAdjuge(prix) };
}

/** Indices du référentiel (noms, alias, producteurs normalisés, ≥ 4 caractères) présents dans un texte normalisé. */
export function creerDetecteurIndices(referentiel) {
  const indices = new Set();
  for (const vin of referentiel) {
    for (const libelle of [vin.name, vin.producer, ...(vin.aliases ?? [])]) {
      const cle = normaliserNom(libelle);
      if (cle.length >= 4) indices.add(cle);
    }
  }
  const motifs = [...indices].map((cle) => new RegExp(`(?<![a-z0-9])${cle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-z0-9])`));
  return (texte) => {
    const t = normaliserNom(texte);
    return motifs.some((motif) => motif.test(t));
  };
}

const formaterEuros = (n) => {
  const [entier, dec] = n.toFixed(2).split('.');
  const groupe = entier.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return dec === '00' ? groupe : `${groupe},${dec}`;
};
const quinzeMots = (texte) => texte.split(/\s+/).filter(Boolean).slice(0, 15).join(' ');

/** Collecte Lyon Enchères. Voir CONTRAT.md pour `ctx` et le format des lignes. */
export async function collecter(ctx) {
  const { depuis, jusqu, referentiel, http, log = () => {} } = ctx;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(depuis ?? '') || !/^\d{4}-\d{2}-\d{2}$/.test(jusqu ?? '')) throw new ErreurCollecte('fenêtre invalide (depuis/jusqu AAAA-MM-JJ attendus)');
  if (!Array.isArray(referentiel) || referentiel.length === 0) throw new ErreurCollecte('référentiel vide');
  if (!http || typeof http.get !== 'function') throw new ErreurCollecte('client http absent');
  const index = indexerReferentiel(referentiel);
  const nomsAppellation = vinsNommesParAppellation(referentiel);
  const appellations = appellationsParVin(referentiel);
  const aIndice = creerDetecteurIndices(referentiel);
  const nvAutorise = new Map(referentiel.map((v) => [v.name, Boolean(v.nvAllowed) || v.wineType === 'champagne' || v.wineType === 'vin_effervescent']));
  const { lire, etat } = creerLecteur(ctx);
  const lignes = [];
  const horsReferentiel = [];
  const notes = [];
  const compteurs = {};
  const compter = (cle) => {
    compteurs[cle] = (compteurs[cle] ?? 0) + 1;
  };

  // 1. Ventes de vins dans la fenêtre.
  const ventes = [];
  for (let page = 1; page <= MAX_PAGES_LISTE; page += 1) {
    const url = avecPage(LISTE, page);
    const html = await lire(url);
    if (!html) break;
    const liste = ventesDeListe(html);
    if (liste.length === 0) {
      if (page === 1) throw new ErreurCollecte('liste des résultats illisible (aucune vente trouvée)', { url });
      break;
    }
    let plusAncienne = null;
    for (const v of liste) {
      if (v.date && (!plusAncienne || v.date < plusAncienne)) plusAncienne = v.date;
      if (!estVenteDeVins(v.titre, v.descriptif)) continue;
      if (estVenteCaritative(v.titre, v.descriptif)) {
        compter('vente caritative écartée');
        continue;
      }
      if (!v.date) {
        compter('vente sans date lisible dans la liste');
        continue;
      }
      if (v.date < depuis || v.date > jusqu) continue;
      if (!ventes.some((x) => x.url === v.url)) ventes.push(v);
    }
    if (plusAncienne && plusAncienne < depuis) break;
  }
  log(`lyon-encheres : ${ventes.length} ventes de vins dans la fenêtre`);

  // 2. Lots de chaque vente, page par page.
  for (const vente of ventes) {
    if (etat.plafondAtteint) break;
    const idVente = vente.url.match(/auction-(\d+)/)?.[1] ?? vente.url;
    const premiere = await lire(vente.url);
    if (!premiere) continue;
    const page1 = analyserPageVente(premiere);
    if (!page1.date) {
      compter('vente sans date lisible sur sa page');
      continue;
    }
    if (page1.date < depuis || page1.date > jusqu) {
      compter('vente hors fenêtre (date de la page)');
      continue;
    }
    const titre = page1.titre || vente.titre;
    const lieu = lieuDeVente(titre, vente.descriptif, villeDeLaVente(premiere));
    if (page1.frais.volontaire === null) notes.push(`${titre} (${page1.date}) : aucun taux de frais publié, aucune ligne du référentiel produite (${vente.url}).`);
    const fraisTexte = page1.frais.volontaire !== null
      ? `la page de la vente indique « frais de vente : ${String(page1.frais.volontaire).replace('.', ',')} % »${page1.frais.judiciaire !== null ? ` et « frais judiciaires de ${String(page1.frais.judiciaire).replace('.', ',')} % TTC » pour les lots précédés d'un astérisque` : ''}`
      : 'aucun taux de frais acheteur publié sur la page de la vente';
    const dateLongue = texteBrut(premiere.match(/class="auction_date">(.*?)<\/div>/s)?.[1] ?? page1.date).replace(/\s+à\s+\d{1,2}h.*$/i, '');
    const sourceTitre = `${titre} – ${dateLongue} – Résultats (Lyon Enchères)`;

    const pagesVente = [page1];
    for (let r = 2; r <= Math.min(page1.pages, MAX_PAGES_VENTE); r += 1) {
      const html = await lire(avecPage(vente.url, r));
      if (!html) break;
      pagesVente.push(analyserPageVente(html));
    }
    if (page1.pages > MAX_PAGES_VENTE) notes.push(`${titre} (${page1.date}) : ${page1.pages} pages de lots, seules les ${MAX_PAGES_VENTE} premières lues.`);

    for (const [i, pageVente] of pagesVente.entries()) {
      const urlPage = avecPage(vente.url, i + 1);
      for (const lot of pageVente.lots) {
        compter('lots lus');
        if (!lot.adjuge) {
          compter('non vendu ou résultat non publié');
          continue;
        }
        let description = lot.description;
        let urlLue = urlPage;
        let adjuge = lot.adjuge;
        if (lot.tronquee) {
          if (!aIndice(description)) {
            compter('écarté : description tronquée sans indice du référentiel');
            continue;
          }
          if (etat.plafondAtteint) {
            compter('écarté : page du lot non lue (plafond de requêtes)');
            continue;
          }
          const urlLot = absolue(lot.href);
          const htmlLot = await lire(urlLot);
          if (!htmlLot) {
            compter('écarté : page du lot non lue');
            continue;
          }
          const pageLot = analyserPageLot(htmlLot);
          if (!pageLot.description || !pageLot.adjuge) {
            compter('écarté : page du lot sans description ou sans « Adjugé »');
            continue;
          }
          if (Math.abs(pageLot.adjuge.montant - lot.adjuge.montant) > 0.01) {
            compter('écarté : prix de la page du lot différent de la liste');
            continue;
          }
          description = pageLot.description;
          adjuge = pageLot.adjuge;
          urlLue = urlLot;
          compter('pages de lots lues');
        }
        const analyse = analyserDescriptionFr(description);
        if (analyse.raison) {
          compter(`écarté : ${analyse.raison}`);
          continue;
        }
        const frais = analyse.judiciaire ? pageVente.frais.judiciaire ?? page1.frais.judiciaire : page1.frais.volontaire;
        const rapprochement = rapprocherFr(index, analyse.libelle, { couleur: analyse.couleur, nomsAppellation, appellations });
        if (rapprochement.ambigu) {
          compter('écarté : plusieurs vins du référentiel possibles');
          continue;
        }
        if (rapprochement.incompatible) {
          compter(`écarté : rapprochement incompatible (${rapprochement.incompatible})`);
          continue;
        }
        const vin = rapprochement.vin ?? null;
        let millesime = analyse.millesime;
        if (!millesime && vin && nvAutorise.get(vin.name)) millesime = 'NV';
        if (!millesime) {
          compter(vin ? 'écarté : millésime absent' : 'hors référentiel sans millésime');
          continue;
        }
        const prix = prixParBouteille(adjuge.montant, analyse.quantite);
        let note = `Lot de ${analyse.quantite} × ${analyse.format} adjugé ${formaterEuros(adjuge.montant)} €`;
        if (analyse.quantite > 1) note += ` ; prix par ${analyse.format} = ${formaterEuros(adjuge.montant)} ÷ ${analyse.quantite} = ${formaterEuros(prix)} €`;
        note += `. « Adjugé : X € » sur la page publique de la vente : prix marteau ; ${fraisTexte}`;
        if (analyse.judiciaire) note += ' ; lot précédé d\'un astérisque : vente judiciaire, frais judiciaires appliqués';
        note += urlLue !== urlPage ? `. Description complète lue sur la page publique du lot (la liste de la vente ${urlPage} la tronque), prix recoupé.` : '.';
        note += ` Description publiée : ${description.slice(0, 160)}`;
        if (lot.estimation) note += ` Estimation ${lot.estimation}.`;
        const base = {
          vintage: millesime,
          kind: 'enchere_marteau',
          price: prix,
          currency: 'EUR',
          format: analyse.format,
          lot_quantity: analyse.quantite,
          includes_buyer_premium: false,
          ...(frais !== null && frais !== undefined ? { buyer_premium_pct: frais } : {}),
          observed_at: page1.date,
          country: 'FR',
          venue: lieu,
          sale_name: titre,
          lot_number: lot.numero,
          url: urlLue,
          license: source.license,
          source_title: sourceTitre,
          source_published_at: page1.date,
          evidence: quinzeMots(`${adjuge.texte} — ${description}`),
          notes: note,
        };
        if (vin) {
          if (frais === null || frais === undefined) {
            compter('écarté : prix marteau sans taux de frais publié');
            continue;
          }
          const ligne = { wine_name: vin.name, producer: vin.producer, ...base };
          ligne.external_ref = externalRef({ ...ligne, lot_number: `${idVente}-${lot.numero}` });
          lignes.push(ligne);
          compter(`lignes ${vin.country}`);
          continue;
        }
        const indices = indicesEspagnols(normaliserNom(description));
        if (!indices) {
          compter('hors référentiel (non espagnol)');
          continue;
        }
        const ligne = { wine_name: analyse.libelle, producer: '', ...indices, ...base, notes: `Hors référentiel (cuvée espagnole). ${note}` };
        ligne.external_ref = externalRef({ ...ligne, lot_number: `${idVente}-${lot.numero}` });
        horsReferentiel.push(ligne);
        compter('hors référentiel (Espagne)');
      }
    }
  }

  if (etat.plafondAtteint) notes.push(`Plafond de ${etat.maxRequetes} requêtes atteint : collecte incomplète.`);
  if (etat.nonLues) notes.push(`${etat.nonLues} page(s) non lue(s) (statut HTTP autre que 200).`);
  notes.push(`${ventes.length} ventes de vins dans la fenêtre.`);
  notes.push(`Tri : ${Object.entries(compteurs).map(([k, v]) => `${k} ${v}`).join(' ; ')}.`);
  log(`lyon-encheres : ${lignes.length} lignes, ${horsReferentiel.length} hors référentiel, ${etat.pagesLues} pages, ${etat.requetes} requêtes`);
  return { lignes, horsReferentiel, pagesLues: etat.pagesLues, notes };
}
