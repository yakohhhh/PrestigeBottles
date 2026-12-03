import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { ErreurCollecte } from './commun.mjs';
import { ErreurHorsCreneau, ErreurHttp, UA_VEILLE, analyserRobots, cheminAutorise, creerHttp, dansCreneau, extrairePdfTexte, sansParametres } from './http.mjs';

/** Fiches simulées : bonhams autorisé, millon « à demander », aucun autre hôte connu. */
const verifier = (url, jour) => {
  const hote = new URL(url).hostname.replace(/^www\./, '');
  if (hote === 'bonhams.com' || hote === 'lyon-encheres.fr') return jour <= '2026-12-31' ? { ok: true } : { ok: false, motif: 'fiche bonhams provisoire, relecture humaine à faire' };
  if (hote === 'millon.com') return { ok: false, motif: 'fiche millon : à demander' };
  return { ok: false, motif: `aucune fiche de légalité pour ${hote}` };
};

/** Serveur simulé : `routes[url]` = réponse ou liste de réponses successives ; chaque appel est journalisé. */
function serveur(routes) {
  const appels = [];
  const reponse = (spec) => {
    if (spec instanceof Response) return spec;
    const { status = 200, corps = '', headers = {} } = spec;
    return new Response(status === 204 || status >= 300 && status < 400 ? null : corps, { status, headers });
  };
  const fetchImpl = async (url, init) => {
    appels.push({ url, init });
    const route = routes[url];
    if (route === undefined) return new Response('absent', { status: 404 });
    if (Array.isArray(route)) return reponse(route.length > 1 ? route.shift() : route[0]);
    return reponse(route);
  };
  return { appels, fetchImpl };
}

/** Horloge simulée : `dormir` avance le temps sans attendre. */
function horloge(depart = Date.parse('2026-12-01T06:00:00Z')) {
  let t = depart;
  const attentes = [];
  return {
    maintenant: () => t,
    dormir: async (ms) => {
      attentes.push(ms);
      t += ms;
    },
    avancer: (ms) => (t += ms),
    attentes,
  };
}

const client = (routes, options = {}) => {
  const srv = serveur(routes);
  const h = horloge();
  const journal = [];
  const http = creerHttp({ fetchImpl: srv.fetchImpl, verifier, jour: '2026-12-01', journal: (ligne) => journal.push(ligne), dormir: h.dormir, maintenant: h.maintenant, ...options });
  return { http, srv, h, journal };
};

test('robots.txt : groupe dédié ou *, règle la plus longue, Allow à égalité, Crawl-delay', () => {
  const robots = analyserRobots(['User-agent: *', 'Disallow: /prive/', 'Allow: /prive/public', 'Crawl-delay: 5', '', 'User-agent: Bytespider', 'Disallow: /', '# fin'].join('\n'));
  assert.equal(robots.crawlDelayMs, 5000);
  assert.equal(cheminAutorise(robots.regles, '/auction/1/lot/2/'), true);
  assert.equal(cheminAutorise(robots.regles, '/prive/x'), false);
  assert.equal(cheminAutorise(robots.regles, '/prive/public/y'), true);
  const dedie = analyserRobots('User-agent: *\nDisallow: /\n\nUser-agent: PrestigeBottles-veille\nDisallow: /recherche\nDisallow: /*.pdf$');
  assert.equal(cheminAutorise(dedie.regles, '/lot/1'), true);
  assert.equal(cheminAutorise(dedie.regles, '/recherche?q=a'), false);
  assert.equal(cheminAutorise(dedie.regles, '/catalogue.pdf'), false);
  assert.equal(cheminAutorise(dedie.regles, '/catalogue.pdf/page'), true);
  assert.equal(cheminAutorise([], '/tout'), true);
});

test('get : robots.txt lu une fois par hôte, User-Agent de la veille, aucun cookie, journal sans paramètres', async () => {
  const { http, srv, journal } = client({
    'https://www.bonhams.com/robots.txt': { corps: 'User-agent: *\nDisallow: /search' },
    'https://www.bonhams.com/auction/1/lot/2/?utm=secret@mail': { corps: '<html>Sold for 1,000</html>', headers: { 'set-cookie': 'sid=1', 'content-type': 'text/html' } },
    'https://www.bonhams.com/auction/1/lot/3/': { corps: 'lot 3' },
  });
  const page = await http.get('https://www.bonhams.com/auction/1/lot/2/?utm=secret@mail');
  assert.equal(page.status, 200);
  assert.match(page.texte, /Sold for/);
  assert.equal(page.enTetes['content-type'], 'text/html');
  assert.ok(!('set-cookie' in page.enTetes));
  await http.get('https://www.bonhams.com/auction/1/lot/3/');
  assert.deepEqual(srv.appels.map((a) => a.url), ['https://www.bonhams.com/robots.txt', 'https://www.bonhams.com/auction/1/lot/2/?utm=secret@mail', 'https://www.bonhams.com/auction/1/lot/3/']);
  for (const appel of srv.appels) {
    assert.equal(appel.init.headers['user-agent'], UA_VEILLE);
    assert.equal(appel.init.redirect, 'manual');
    assert.ok(!('cookie' in appel.init.headers));
  }
  assert.equal(http.requetes, 3);
  assert.equal(journal.length, 3);
  assert.match(journal[1], /^2026-12-01T\d{2}:\d{2}:\d{2}\.\d{3}Z\tbonhams\.com\t\/auction\/1\/lot\/2\/\t200\t\d+$/);
  assert.ok(journal.every((ligne) => !ligne.includes('secret') && !ligne.includes('@')));
  assert.equal(sansParametres('https://www.bonhams.com/a?b=c#d'), 'https://www.bonhams.com/a');
});

test('robots.txt refusé : la page n’est jamais demandée', async () => {
  const { http, srv } = client({
    'https://www.bonhams.com/robots.txt': { corps: 'User-agent: *\nDisallow: /search\nDisallow: /auction/*/results' },
    'https://www.bonhams.com/search?q=petrus': { corps: 'résultats' },
  });
  await assert.rejects(http.get('https://www.bonhams.com/search?q=petrus'), (e) => e instanceof ErreurCollecte && /robots\.txt interdit/.test(e.message));
  await assert.rejects(http.get('https://www.bonhams.com/auction/9/results'), /robots\.txt interdit/);
  assert.deepEqual(srv.appels.map((a) => a.url), ['https://www.bonhams.com/robots.txt']);
  assert.equal(http.refus.length, 2);
});

test('robots.txt absent (404) : tout est permis ; indisponible (5xx) : l’hôte est fermé', async () => {
  const ouvert = client({ 'https://www.bonhams.com/robots.txt': { status: 404 }, 'https://www.bonhams.com/lot/1': { corps: 'ok' } });
  assert.equal((await ouvert.http.get('https://www.bonhams.com/lot/1')).texte, 'ok');
  const ferme = client({ 'https://www.bonhams.com/robots.txt': { status: 503 }, 'https://www.bonhams.com/lot/1': { corps: 'ok' } });
  await assert.rejects(ferme.http.get('https://www.bonhams.com/lot/1'), /robots\.txt indisponible/);
  assert.equal(ferme.srv.appels.length, 3, 'robots.txt tenté trois fois, la page jamais');
});

test('hôte sans fiche « autorisé » valide au jour du relevé : refusé avant toute requête', async () => {
  const { http, srv } = client({ 'https://www.millon.com/robots.txt': { corps: '' }, 'https://inconnu.example/robots.txt': { corps: '' } });
  await assert.rejects(http.get('https://www.millon.com/vente/1'), /hôte refusé \(millon\.com\) : fiche millon : à demander/);
  await assert.rejects(http.json('https://inconnu.example/api'), /aucune fiche de légalité pour inconnu\.example/);
  assert.equal(srv.appels.length, 0);
  assert.equal(http.requetes, 0);
  const perime = client({}, { jour: '2027-01-01' });
  await assert.rejects(perime.http.get('https://www.bonhams.com/lot/1'), /relecture humaine/);
  await assert.rejects(http.get('http://www.bonhams.com/lot/1'), /URL non https/);
});

test('cadence : au moins 2 s entre deux requêtes vers un même hôte, Crawl-delay plus long respecté', async () => {
  const { http, h } = client({
    'https://www.bonhams.com/robots.txt': { corps: 'User-agent: *\nCrawl-delay: 3' },
    'https://www.bonhams.com/lot/1': { corps: 'a' },
    'https://www.bonhams.com/lot/2': { corps: 'b' },
    'https://lyon-encheres.fr/robots.txt': { corps: '' },
    'https://lyon-encheres.fr/lot/1': { corps: 'c' },
  });
  await http.get('https://www.bonhams.com/lot/1');
  await http.get('https://www.bonhams.com/lot/2');
  await http.get('https://lyon-encheres.fr/lot/1');
  // robots → lot 1 : 3 s (Crawl-delay) ; lot 1 → lot 2 : 3 s ; Lyon : robots puis page, 2 s.
  assert.deepEqual(h.attentes, [3000, 3000, 2000]);
  const rapide = client({ 'https://www.bonhams.com/robots.txt': { corps: '' }, 'https://www.bonhams.com/lot/1': { corps: 'a' } }, { cadenceMs: 500 });
  await rapide.http.get('https://www.bonhams.com/lot/1');
  assert.deepEqual(rapide.h.attentes, [500]);
});

test('Visit-time : créneau UTC, début inclus, fin exclue, minuit franchi, valeur illisible fermée (#276)', () => {
  const ouvert = (valeurs, heure) => dansCreneau(analyserRobots(['User-agent: *', ...valeurs.map((v) => `Visit-time: ${v}`)].join('\n')).creneaux, Date.parse(`2026-12-01T${heure}Z`));
  assert.deepEqual(['00:00:00', '04:59:59', '05:00:00', '23:59:59'].map((h) => ouvert(['0000-0500'], h)), [true, true, false, false]);
  assert.deepEqual(['02:30:00', '12:00:00'].map((h) => ouvert(['00:00 - 05:00 # UTC'], h)), [true, false]);
  assert.deepEqual(['21:59:00', '22:00:00', '03:59:00', '04:00:00'].map((h) => ouvert(['2200-0400'], h)), [false, true, true, false]);
  assert.deepEqual(['23:59:59', '00:00:00'].map((h) => ouvert(['0000-2400'], h)), [true, true]);
  assert.deepEqual(['01:30:00', '12:30:00', '14:00:00'].map((h) => ouvert(['0100-0200', '1200-1300'], h)), [true, true, false]);
  for (const illisible of ['la nuit', '2500-2600', '0060-0500', '0000']) assert.equal(ouvert([illisible], '02:00:00'), false, illisible);
  assert.equal(ouvert([], '12:00:00'), true, 'sans directive, aucune limite');
  // Le groupe dédié à la veille remplace « * », créneau compris.
  assert.deepEqual(analyserRobots('User-agent: *\nVisit-time: 0000-0500\n\nUser-agent: PrestigeBottles-veille\nAllow: /').creneaux, []);
});

test('Visit-time : hors créneau, seul robots.txt est lu ; contrôlé de nouveau après chaque attente (#276)', async () => {
  const routes = () => ({
    'https://www.bonhams.com/robots.txt': { corps: 'User-agent: *\nCrawl-delay: 10\nVisit-time: 0000-0500' },
    'https://www.bonhams.com/lot/1': { corps: 'a' },
    'https://www.bonhams.com/lot/2': [{ status: 503 }, { corps: 'trop tard' }],
  });
  const a = (heure) => {
    const h = horloge(Date.parse(`2026-12-01T${heure}Z`));
    return client(routes(), { dormir: h.dormir, maintenant: h.maintenant });
  };
  const horsCreneau = (e) => e instanceof ErreurHorsCreneau && e instanceof ErreurCollecte && /bonhams\.com : hors du créneau Visit-time 0000-0500 \(UTC\) de robots\.txt, à \d{2}:\d{2} UTC/.test(e.message);

  const ferme = a('06:00:00');
  await assert.rejects(ferme.http.get('https://www.bonhams.com/lot/1'), horsCreneau);
  assert.deepEqual(ferme.srv.appels.map((x) => x.url), ['https://www.bonhams.com/robots.txt']);
  assert.equal(ferme.http.requetes, 1);
  assert.match(ferme.http.refus[0].motif, /Visit-time/);

  // robots.txt à 04:59:45, lot 1 à 04:59:55 ; l'attente de 10 s mène lot 2 à 05:00:05 : jamais demandé.
  const limite = a('04:59:45');
  assert.equal((await limite.http.get('https://www.bonhams.com/lot/1')).texte, 'a');
  await assert.rejects(limite.http.get('https://www.bonhams.com/lot/2'), horsCreneau);
  assert.equal(limite.http.requetes, 2);

  // Nouvelle tentative après un 503 : même contrôle.
  const reprise = a('04:59:45');
  await assert.rejects(reprise.http.get('https://www.bonhams.com/lot/2'), horsCreneau);
  assert.equal(reprise.srv.appels.filter((x) => x.url.endsWith('/lot/2')).length, 1);
});

test('429 et 5xx : deux nouvelles tentatives avec délai croissant, puis erreur ; Retry-After respecté', async () => {
  const { http, srv, h } = client({
    'https://www.bonhams.com/robots.txt': { corps: '' },
    'https://www.bonhams.com/lot/1': [{ status: 503 }, { status: 429, headers: { 'retry-after': '7' } }, { corps: 'enfin' }],
    'https://www.bonhams.com/lot/2': [{ status: 500 }, { status: 502 }, { status: 503 }],
  });
  assert.equal((await http.get('https://www.bonhams.com/lot/1')).texte, 'enfin');
  assert.equal(srv.appels.filter((a) => a.url.endsWith('/lot/1')).length, 3);
  // cadence 2 s après robots.txt, puis backoff 2 s (qui vaut cadence), puis Retry-After 7 s > backoff 4 s.
  assert.deepEqual(h.attentes, [2000, 2000, 7000]);
  await assert.rejects(http.get('https://www.bonhams.com/lot/2'), (e) => e instanceof ErreurHttp && e.status === 503 && /après 2 nouvelles tentatives/.test(e.message));
  assert.equal(srv.appels.filter((a) => a.url.endsWith('/lot/2')).length, 3);
  assert.equal(http.requetes, 7);
  await assert.rejects(http.get('https://www.bonhams.com/absent'), (e) => e instanceof ErreurHttp && e.status === 404);
});

test('plafond de requêtes : robots et tentatives comprises, jamais dépassé', async () => {
  const { http } = client({ 'https://www.bonhams.com/robots.txt': { corps: '' }, 'https://www.bonhams.com/lot/1': { corps: 'a' }, 'https://www.bonhams.com/lot/2': { corps: 'b' } }, { maxRequetes: 2 });
  await http.get('https://www.bonhams.com/lot/1');
  await assert.rejects(http.get('https://www.bonhams.com/lot/2'), /plafond de 2 requêtes/);
  assert.equal(http.requetes, 2);
});

test('redirections suivies à la main : chaque hôte traversé passe légalité et robots', async () => {
  const { http, srv } = client({
    'https://www.bonhams.com/robots.txt': { corps: '' },
    'https://www.bonhams.com/ancien': { status: 301, headers: { location: '/nouveau' } },
    'https://www.bonhams.com/nouveau': { corps: 'ici' },
    'https://www.bonhams.com/ailleurs': { status: 302, headers: { location: 'https://www.millon.com/x' } },
  });
  const page = await http.get('https://www.bonhams.com/ancien');
  assert.equal(page.texte, 'ici');
  assert.equal(page.url, 'https://www.bonhams.com/nouveau');
  await assert.rejects(http.get('https://www.bonhams.com/ailleurs'), /hôte refusé \(millon\.com\)/);
  assert.ok(srv.appels.every((a) => !a.url.includes('millon')));
});

test('json : objet ou erreur lisible', async () => {
  const { http } = client({ 'https://www.bonhams.com/robots.txt': { corps: '' }, 'https://www.bonhams.com/api': { corps: '{"lots":[1]}' }, 'https://www.bonhams.com/html': { corps: '<html>' } });
  assert.deepEqual(await http.json('https://www.bonhams.com/api'), { lots: [1] });
  await assert.rejects(http.json('https://www.bonhams.com/html'), /réponse non JSON/);
});

test('journal requests.log écrit sur disque', async () => {
  const dossier = mkdtempSync(join(tmpdir(), 'veille-http-'));
  const chemin = join(dossier, 'bonhams', 'requests.log');
  const srv = serveur({ 'https://www.bonhams.com/robots.txt': { corps: '' }, 'https://www.bonhams.com/lot/1': { corps: 'a' } });
  const h = horloge();
  const http = creerHttp({ fetchImpl: srv.fetchImpl, verifier, jour: '2026-12-01', journal: chemin, dormir: h.dormir, maintenant: h.maintenant });
  await http.get('https://www.bonhams.com/lot/1');
  const lignes = readFileSync(chemin, 'utf8').trimEnd().split('\n');
  assert.equal(lignes.length, 2);
  assert.match(lignes[0], /\tbonhams\.com\t\/robots\.txt\t200\t/);
});

/** PDF minimal (une police standard, un texte par page) pour l'extraction. */
function miniPdf(pages) {
  const objets = [];
  const ajouter = (corps) => {
    objets.push(corps);
    return objets.length;
  };
  const catalogue = ajouter(null);
  const pagesObj = ajouter(null);
  const police = ajouter('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const ids = pages.map((texte) => {
    const flux = `BT /F1 12 Tf 50 700 Td (${texte.replace(/[()\\]/g, '\\$&')}) Tj ET`;
    const contenu = ajouter(`<< /Length ${flux.length} >>\nstream\n${flux}\nendstream`);
    return ajouter(`<< /Type /Page /Parent ${pagesObj} 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${police} 0 R >> >> /Contents ${contenu} 0 R >>`);
  });
  objets[catalogue - 1] = `<< /Type /Catalog /Pages ${pagesObj} 0 R >>`;
  objets[pagesObj - 1] = `<< /Type /Pages /Kids [${ids.map((id) => `${id} 0 R`).join(' ')}] /Count ${ids.length} >>`;
  let sortie = '%PDF-1.4\n';
  const offsets = [];
  objets.forEach((corps, i) => {
    offsets.push(sortie.length);
    sortie += `${i + 1} 0 obj\n${corps}\nendobj\n`;
  });
  const xref = sortie.length;
  sortie += `xref\n0 ${objets.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objets.length + 1} /Root ${catalogue} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(sortie, 'latin1');
}

test('pdfTexte : texte des pages séparées par \\f (pdfjs-dist, sans réseau)', async () => {
  const pdf = miniPdf(['Lot 12 Vega Sicilia Unico 2010 - Sold for 1250 EUR', 'Page deux']);
  assert.equal(await extrairePdfTexte(new Uint8Array(pdf)), 'Lot 12 Vega Sicilia Unico 2010 - Sold for 1250 EUR\fPage deux');
  const { http, srv } = client({
    'https://www.bonhams.com/robots.txt': { corps: '' },
    'https://www.bonhams.com/resultats.pdf': new Response(pdf, { status: 200, headers: { 'content-type': 'application/pdf' } }),
  });
  assert.match(await http.pdfTexte('https://www.bonhams.com/resultats.pdf'), /^Lot 12 .*\fPage deux$/);
  assert.equal(srv.appels.at(-1).init.headers.accept, 'application/pdf');
});

test('robots.txt : plusieurs groupes du même agent se fusionnent, la règle la plus longue l\'emporte (RFC 9309)', () => {
  const robots = analyserRobots('User-agent: *\nDisallow: /\n\nUser-agent: *\nAllow: /api/\nCrawl-delay: 3\n');
  assert.equal(robots.regles.length, 2);
  assert.equal(robots.crawlDelayMs, 3000);
  assert.equal(cheminAutorise(robots.regles, '/api/auctions'), true, 'Allow: /api/ plus long que Disallow: /');
  assert.equal(cheminAutorise(robots.regles, '/en/onlineauction'), false);
});
