import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const mobileRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const repositoryRoot = join(mobileRoot, '..');

function sourceFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.(?:ts|tsx)$/.test(entry.name) ? [path] : [];
  });
}

const mobileSource = sourceFiles(join(mobileRoot, 'src'))
  .map((path) => readFileSync(path, 'utf8'))
  .join('\n');
const scanner = readFileSync(join(mobileRoot, 'src/screens/scanner/ScannerScreen.tsx'), 'utf8');
const navigator = readFileSync(join(mobileRoot, 'src/navigation/RootNavigator.tsx'), 'utf8');
const offers = readFileSync(join(repositoryRoot, 'docs/offres.md'), 'utf8');

test('la démo mobile ne conserve ni valeur aléatoire ni parcours abandonné (#213)', () => {
  assert.doesNotMatch(mobileSource, /Math\.random/);
  assert.doesNotMatch(mobileSource, /notaire/i);
  assert.equal(existsSync(join(mobileRoot, 'src/screens/succession/SuccessionScreen.tsx')), false);
  assert.equal(existsSync(join(mobileRoot, 'src/screens/notaire/NotaireScreen.tsx')), false);
});

test('un code inconnu produit une abstention explicite sans prix (#213)', () => {
  assert.match(scanner, /setScannedWine\(null\);\s*setScanState\('not_found'\)/);
  assert.match(scanner, /Bouteille non reconnue/);
  assert.match(scanner, /Aucune estimation n’est affichée pour un code inconnu/);
  assert.doesNotMatch(scanner, /Scan démo|Demo scan/i);
});

test('les données fictives sont annoncées partout et le scan mobile n’est plus vendu (#213)', () => {
  assert.match(navigator, /Démo — données fictives/);
  assert.doesNotMatch(offers, /Scan mobile/i);
  assert.match(offers, /Inventaire depuis le pilote web/);
});

test('aucun bouton ni ligne de réglage sans action, aucun rapport vendu', () => {
  // `=>` contient un « > » : on le retire avant de chercher la fin de la balise.
  const balises = mobileSource.replaceAll('=>', '').match(/<(?:Button|NavRow|LabelLink)\b[\s\S]*?\/>/g) ?? [];
  assert.ok(balises.length > 0);
  assert.deepEqual(balises.filter((balise) => !balise.includes('onPress')), []);
  assert.doesNotMatch(mobileSource, /rapports? pdf|générer un rapport/i);
});

test('les offres affichées sont celles de docs/offres.md', () => {
  const profile = readFileSync(join(mobileRoot, 'src/screens/profile/ProfileScreen.tsx'), 'utf8');
  for (const [offre, prix] of [['Découverte', '0 €'], ['Patrimoine', '59 €/an'], ['Expert', '149 €/an']]) {
    assert.ok(offers.includes(`| **${offre}** | ${prix} |`), `${offre} absent de docs/offres.md`);
    assert.ok(profile.includes(`label: '${offre}',\n    price: '${prix.replace('/', ' / ')}'`), `${offre} absent du profil`);
  }
});
