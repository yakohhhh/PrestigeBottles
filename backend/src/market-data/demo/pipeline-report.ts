import { formatEuro } from '../../market/explainable-estimate';
import type { DemoDurations, DemoStep, PipelineDemoReport } from './pipeline-demo';

/**
 * Rendu Markdown du rapport de démonstration. Déterministe : aucun appel à
 * l'horloge ni à `Intl` ; les durées mesurées sont rendues à part
 * (`renderDurations`), seule partie qui varie d'une exécution à l'autre.
 */

const BASIS_LABELS: Record<string, string> = {
  'ventes-conclues': 'Cote (ventes conclues)',
  'prix-de-detail': 'Prix de détail (pas une valeur de revente)',
  'donnees-insuffisantes': 'Données insuffisantes',
};
const LEVEL_LABELS: Record<string, string> = { faible: 'faible', moyen: 'moyenne', eleve: 'élevée' };
const STEP_LABELS: Record<string, string> = {
  import: 'Import',
  nettoyage: 'Nettoyage',
  normalisation: 'Normalisation',
  rapprochement: 'Rapprochement',
  dedoublonnage: 'Dédoublonnage',
  stockage: 'Stockage',
  journalisation: 'Journalisation',
};

function pct(part: number, total: number): string {
  if (!total) return '—';
  return `${((part / total) * 100).toFixed(1).replace('.', ',')} %`;
}

function counts(map: Record<string, number | string>): string {
  const entries = Object.entries(map);
  return entries.length ? entries.map(([key, value]) => `${key} : ${value}`).join(' ; ') : '—';
}

function cell(text: string): string {
  return text.replace(/\|/g, '\\|').replace(/\n/g, ' ');
}

function stepTable(steps: DemoStep[]): string[] {
  const lines = ['| Étape | Entrée | Sortie | Refus par motif | Compteurs |', '| --- | ---: | ---: | --- | --- |'];
  for (const step of steps) {
    lines.push(`| ${STEP_LABELS[step.name] ?? step.name} | ${step.inCount} | ${step.outCount} | ${cell(counts(step.rejected))} | ${cell(counts(step.details))} |`);
  }
  return lines;
}

export function renderPipelineReport(report: PipelineDemoReport, options: { durationsFile?: string } = {}): string {
  const r = report;
  const durationsFile = options.durationsFile ?? 'rapport-pipeline-durees.md';
  const prices = r.runs[1];
  const out: string[] = [];
  out.push('# Rapport de démonstration du pipeline de données');
  out.push('');
  out.push(
    `> Généré par \`npm run demo:pipeline\` (${r.mode === 'instantane' ? 'instantané figé' : 'API en direct'}), méthode \`${r.methodVersion}\`. ` +
      'Tous les chiffres ci-dessous sont calculés par le pipeline à partir des données reçues ; rien n\'est saisi à la main. ' +
      `Les durées mesurées, seule partie variable d'une exécution à l'autre, sont dans [${durationsFile}](${durationsFile}).`,
  );
  out.push('');
  out.push(`- **Date de référence** (fenêtres de récence, pondération) : ${r.referenceDate}`);
  out.push(`- **Source** : ${r.input.attribution} — ${r.input.licence} — API ${r.input.api} (documentation ${r.input.documentation})`);
  if (r.input.capturedAt) out.push(`- **Capture de l'instantané** : ${r.input.capturedAt}`);
  out.push(
    `- **Requête** : catégories ${r.input.categories.map((c) => `\`${c}\``).join(', ') || '—'} ; paramètres ${counts(r.input.params)} ; ${r.input.maxPages} pages max par catégorie`,
  );
  out.push(`- **Reçu** : ${r.input.requests} requêtes, ${r.input.itemsReceived} prix distincts ; devises ${counts(r.input.currencies)} ; relevés du ${r.input.dateRange?.from ?? '—'} au ${r.input.dateRange?.to ?? '—'}`);
  out.push(
    `- **Taux BCE** : dernière publication ${r.input.fx.latestDate ?? '—'} (${r.input.fx.latestCurrencies} devises)` +
      (r.input.fx.series ? ` ; série journalière ${r.input.fx.series.from} → ${r.input.fx.series.to} (${r.input.fx.series.currencies.join(', ')}, ${r.input.fx.series.days} jours) préchargée` : ''),
  );
  out.push(`- **Référentiel de départ** : ${r.referentiel.winesBefore} cuvées (aucun prix) ; ${r.referentiel.winesAfter} après le passage`);
  if (r.input.unrecordedRequests.length) out.push(`- **Requêtes absentes de l'instantané** (réponse 404) : ${r.input.unrecordedRequests.join(', ')}`);
  out.push('');

  out.push('## Journal par étape');
  out.push('');
  for (const run of r.runs) {
    out.push(`### ${run.label}`);
    out.push('');
    out.push(
      `Statut \`${run.status}\` — reçus ${run.itemsFetched}, insérés ${run.itemsInserted}, mis à jour ${run.itemsUpdated}, refusés ${run.itemsRejected}` +
        (run.error ? ` — avertissement : ${run.error}` : ''),
    );
    out.push('');
    out.push(...stepTable(run.steps));
    out.push('');
  }

  out.push('## Rapprochement au référentiel');
  out.push('');
  const m = r.matching;
  out.push(`- Observations écrites : **${m.observations}**`);
  out.push(`- Rattachées à une cuvée du référentiel de départ : **${m.toReferentiel}** (${pct(m.toReferentiel, m.observations)})`);
  out.push(`- Rattachées à une cuvée créée depuis le code-barres (catégories Open Food Facts) : **${m.createdFromBarcode}** (${pct(m.createdFromBarcode, m.observations)}) — ${m.winesCreated} cuvée(s) créée(s), dont ${m.createdWithKnownProducer} chez un producteur déjà au référentiel (cuvée courante absente d'un référentiel centré sur les cuvées de prestige)`);
  out.push(`- Méthodes d'appariement : ${counts(m.methods)}`);
  out.push('');
  for (const [title, list] of [
    ['Exemples rattachés au référentiel de départ', m.referentielExamples],
    ['Exemples de cuvées créées depuis le code-barres', m.createdExamples],
  ] as const) {
    out.push(`**${title}**`);
    out.push('');
    if (!list.length) {
      out.push('Aucun.');
    } else {
      out.push('| Produit publié (marque — nom) | Cuvée du référentiel | Millésime | Méthode |', '| --- | --- | --- | --- |');
      for (const e of list) out.push(`| ${cell(e.label)} | ${cell(e.wine)} | ${e.vintage} | ${e.method} |`);
    }
    out.push('');
  }

  out.push('## Dédoublonnage');
  out.push('');
  out.push(`- Prix signalés en double par Open Prices (\`duplicate_of\`) : ${r.dedup.sourceDuplicates}`);
  out.push(`- Fusionnés dans le lot (même \`dedup_key\`) : ${r.dedup.mergedInBatch}`);
  out.push(`- Déjà connus au premier passage : ${r.dedup.alreadyKnown}`);
  out.push(
    `- Rejeu immédiat du même passage : ${r.dedup.replay.inserted} insertion(s), ${r.dedup.replay.updated} mise(s) à jour, ${r.dedup.replay.unchanged} inchangée(s) non réécrite(s), ${r.dedup.replay.rejected} refus — ` +
      (r.dedup.replay.inserted === 0 ? 'aucun doublon créé.' : 'ATTENTION : des insertions au rejeu signalent une clé instable.'),
  );
  out.push('');

  out.push('## Couverture finale');
  out.push('');
  const c = r.coverage;
  out.push(`- ${c.observations} observations, ${c.wines} cuvées, ${c.vintages} millésimes (vin × millésime)`);
  out.push(`- Millésimes éligibles (valeur de référence ≥ 50 € / 75 cl) : ${c.eligibleVintages} sur ${c.vintages}`);
  out.push(`- Par région (cuvées) : ${counts(c.byRegion)}`);
  out.push(`- Par type (cuvées) : ${counts(c.byType)}`);
  out.push('');

  out.push('## Estimations explicables (vins × millésimes avec au moins 2 observations)');
  out.push('');
  if (!r.estimates.length) {
    out.push('Aucun vin × millésime n\'a au moins 2 observations.');
  } else {
    out.push('| Cuvée | Millésime | Base | Fourchette (P25 – médiane – P75, € / 75 cl) | n | Sources | Lieux | Période | Confiance |');
    out.push('| --- | --- | --- | --- | ---: | ---: | ---: | --- | --- |');
    for (const e of r.estimates) {
      const range = e.mid === null ? '—' : `${formatEuro(e.low!)} – ${formatEuro(e.mid)} – ${formatEuro(e.high!)}`;
      out.push(
        `| ${cell(e.wine)} | ${e.vintage} | ${BASIS_LABELS[e.basis]} | ${range} | ${e.observationsCount} | ${e.sourcesCount} | ${e.venuesCount} | ${e.from ?? '—'} → ${e.to ?? '—'} | ${e.confidenceScore}/100 (${LEVEL_LABELS[e.confidenceLevel]}) |`,
      );
    }
    out.push('');
    out.push('<details><summary>Explication pas à pas de chaque estimation</summary>');
    out.push('');
    for (const e of r.estimates) {
      out.push(`**${e.wine} ${e.vintage}**`);
      out.push('');
      for (const line of e.explanation) out.push(`1. ${line}`);
      out.push('');
    }
    out.push('</details>');
  }
  out.push('');

  out.push('## Limites observées (calculées sur ces données)');
  out.push('');
  const l = r.limits;
  out.push(`- **Millésimes** : ${l.vintages.nonVintage} observations sur ${l.vintages.observations} sont « NV » (${pct(l.vintages.nonVintage, l.vintages.observations)}) : les fiches produit portent rarement le millésime, un prix « NV » ne s'applique pas à une bouteille millésimée.`);
  out.push(
    `- **Contenance** : ${l.volume.unknownVolume} prix sur ${l.volume.received} reçus refusés faute de contenance (${pct(l.volume.unknownVolume, l.volume.received)}) ; ` +
      `format déduit de la contenance pour ${l.volume.formatFromVolume} observation(s), supposé 75 cl pour ${l.volume.formatDefault}.`,
  );
  out.push(`- **Appellation** : ${l.appellation.unknown} cuvées sur ${l.appellation.wines} sans appellation connue (${pct(l.appellation.unknown, l.appellation.wines)}).`);
  out.push(`- **Périmètre** : ${l.spirits} spiritueux et ${l.outOfScope} produits hors périmètre refusés.`);
  out.push(`- **Seuil de 50 € / 75 cl** : ${l.belowThreshold.rejected} prix refusés sur ${l.belowThreshold.received} reçus (${pct(l.belowThreshold.rejected, l.belowThreshold.received)}), malgré le filtre \`price__gte\` de la requête (le seuil porte sur l'équivalent 75 cl en euros).`);
  out.push(`- **Prix remisés** conservés et signalés : ${l.discounted} ; preuves : ${counts(l.proofTypes)}.`);
  out.push(
    `- **Concentration géographique** : pays ${counts(l.concentration.countries)} ; ${l.concentration.distinctCities} ville(s), ${l.concentration.distinctStores} enseigne(s) ou magasin(s). ` +
      `Villes les plus représentées : ${l.concentration.topCities.map((x) => `${x.name} (${x.count})`).join(', ') || '—'}. ` +
      `Enseignes : ${l.concentration.topStores.map((x) => `${x.name} (${x.count})`).join(', ') || '—'}.`,
  );
  out.push(
    `- **Dispersion des prix** : ${l.dispersion.vintagesWithTwoOrMore} vin(s) × millésime(s) avec au moins 2 prix ; écart (max − min) / médiane médian ` +
      `${l.dispersion.medianSpreadPct === null ? '—' : `${String(l.dispersion.medianSpreadPct).replace('.', ',')} %`}` +
      (l.dispersion.max ? ` ; maximum ${String(l.dispersion.max.spreadPct).replace('.', ',')} % (${l.dispersion.max.wine} ${l.dispersion.max.vintage}).` : '.'),
  );
  out.push(`- **Ancienneté** : ${l.olderThanOneYear} observation(s) sur ${l.vintages.observations} ont plus d'un an à la date de référence (elles pèsent moins de la moitié d'une observation du jour).`);
  const sales = l.natures['vente-conclue'] ?? 0;
  out.push(
    `- **Nature** : ${counts(l.natures)}` +
      (sales < 3 ? ' — moins de 3 ventes conclues : aucune cote ne peut être publiée, seuls des repères « prix de détail ».' : '.'),
  );
  out.push(`- **Temps de traitement** : voir [${durationsFile}](${durationsFile}).`);
  out.push('');
  if (prices && prices.status !== 'succes') out.push(`> Statut du passage Open Prices : \`${prices.status}\`.`);
  return `${out.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd()}\n`;
}

export function renderDurations(durations: DemoDurations, context: { generatedAt: string; mode: string }): string {
  const out: string[] = [];
  out.push('# Durées mesurées du pipeline (démonstration)');
  out.push('');
  out.push(
    `> Mesurées le ${context.generatedAt} (${context.mode === 'instantane' ? 'instantané figé, réponses servies localement' : 'API en direct, réseau compris'}). ` +
      'Seule partie du rapport qui varie d\'une exécution à l\'autre (machine, charge) ; l\'étape « import » inclut la collecte par le connecteur.',
  );
  out.push('');
  const names = durations.runs[0]?.steps.map((s) => s.name) ?? [];
  out.push(`| Passage | ${names.map((n) => STEP_LABELS[n] ?? n).join(' | ')} | Total |`);
  out.push(`| --- | ${names.map(() => '---:').join(' | ')} | ---: |`);
  for (const run of durations.runs) {
    out.push(`| ${run.label} | ${run.steps.map((s) => `${String(s.durationMs).replace('.', ',')} ms`).join(' | ')} | ${String(run.totalMs).replace('.', ',')} ms |`);
  }
  out.push('');
  out.push(`Total des trois passages : ${String(durations.totalMs).replace('.', ',')} ms.`);
  return `${out.join('\n')}\n`;
}
