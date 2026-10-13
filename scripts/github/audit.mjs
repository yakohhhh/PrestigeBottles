import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const BLOCKING = new Set(['critical', 'high']);
const SEVERITY_ORDER = ['critical', 'high', 'moderate', 'low', 'info'];
const SCOPES = new Set(['web-backend', 'mobile']);
// GitHub keeps at most 10 annotations of each level per step.
const MAX_ANNOTATIONS = 10;
// An exception must be re-evaluated at least every three months.
const MAX_EXCEPTION_DAYS = 92;
const ALLOWLIST = new URL('../../.github/audit-allowlist.json', import.meta.url);

/** Escapes a workflow command value (https://github.com/actions/toolkit/blob/main/packages/core/src/command.ts). */
export function escapeData(value) {
  return String(value).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
}

export function escapeProperty(value) {
  return escapeData(value).replace(/:/g, '%3A').replace(/,/g, '%2C');
}

const normalizeId = (id) => String(id).trim().toLowerCase();

/** Identifiant GHSA d'un avis npm audit (l'URL pointe vers github.com/advisories/GHSA-…). */
export function advisoryId(via) {
  const match = /GHSA(?:-[0-9a-z]{4}){3}/i.exec(via?.url ?? '');
  return match ? `GHSA${match[0].slice(4).toLowerCase()}` : String(via?.source ?? via?.title ?? 'inconnu');
}

const daysBetween = (from, to) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/**
 * Valide les exceptions et sépare celles qui s'appliquent au périmètre audité
 * aujourd'hui de celles qui ont expiré. Une liste invalide fait échouer l'audit :
 * une exception doit être justifiée, rattachée à un ticket et limitée dans le temps.
 */
export function partitionExceptions(entries, scope, today) {
  const errors = [];
  const active = new Map();
  const expired = [];
  for (const [index, entry] of (entries ?? []).entries()) {
    const label = entry?.id ?? `#${index}`;
    if (!/^GHSA(-[0-9a-z]{4}){3}$/i.test(entry?.id ?? '')) errors.push(`${label} : identifiant GHSA invalide`);
    if (!entry?.reason?.trim()) errors.push(`${label} : justification manquante`);
    if (!/^#\d+$/.test(entry?.ticket ?? '')) errors.push(`${label} : ticket manquant (format #123)`);
    if (!Array.isArray(entry?.scopes) || !entry.scopes.length || entry.scopes.some((value) => !SCOPES.has(value))) {
      errors.push(`${label} : scopes doit lister ${[...SCOPES].join(' et/ou ')}`);
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(entry?.expires ?? '') || Number.isNaN(Date.parse(entry.expires))) {
      errors.push(`${label} : expires doit être une date AAAA-MM-JJ`);
    } else if (daysBetween(today, entry.expires) > MAX_EXCEPTION_DAYS) {
      errors.push(`${label} : expiration au-delà de ${MAX_EXCEPTION_DAYS} jours, réévaluer plus tôt`);
    }
    if (errors.length) continue;
    const applies = !SCOPES.has(scope) || entry.scopes.includes(scope);
    if (!applies) continue;
    if (entry.expires < today) expired.push(entry);
    else active.set(normalizeId(entry.id), entry);
  }
  if (errors.length) throw new Error(`Liste d'exceptions d'audit invalide (.github/audit-allowlist.json) :\n- ${errors.join('\n- ')}`);
  return { active, expired };
}

export function loadAllowlist(url = ALLOWLIST) {
  try {
    return JSON.parse(readFileSync(url, 'utf8')).advisories ?? [];
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

function describeFix(fixAvailable) {
  if (fixAvailable === true) return 'npm audit fix';
  if (fixAvailable && typeof fixAvailable === 'object') {
    return `${fixAvailable.name}@${fixAvailable.version}${fixAvailable.isSemVerMajor ? ' (semver-major)' : ''}`;
  }
  return 'aucun correctif publié';
}

const mostSevere = (severities) => SEVERITY_ORDER.find((level) => severities.includes(level)) ?? null;

/**
 * Résume un rapport `npm audit --json` (format 2) en une ligne par paquet
 * vulnérable, triée par sévérité. Les avis couverts par une exception active
 * sont retirés du calcul de sévérité : un paquet n'est bloquant que s'il reste
 * exposé à un avis high/critical non couvert, directement ou par ses dépendances.
 */
export function describeVulnerabilities(report, exceptions = new Map()) {
  const vulnerabilities = report?.vulnerabilities ?? {};
  // Parcours complet depuis chaque paquet : un cycle dans les dépendances ne
  // doit pas faire oublier un avis (pas de résultat partiel mis en cache).
  const reachable = (name) => {
    const found = new Map();
    const visited = new Set();
    const visit = (current) => {
      if (visited.has(current)) return;
      visited.add(current);
      for (const via of vulnerabilities[current]?.via ?? []) {
        if (typeof via === 'string') visit(via);
        else found.set(normalizeId(advisoryId(via)), { id: advisoryId(via), severity: via.severity, title: via.title, url: via.url, package: via.name ?? current });
      }
    };
    visit(name);
    return [...found.values()];
  };

  return Object.values(vulnerabilities)
    .map((entry) => {
      const advisories = reachable(entry.name);
      const excepted = advisories.filter((advisory) => exceptions.has(normalizeId(advisory.id)));
      const remaining = advisories.filter((advisory) => !exceptions.has(normalizeId(advisory.id)));
      const effective = advisories.length ? mostSevere(remaining.map((advisory) => advisory.severity)) : entry.severity;
      const blocking = BLOCKING.has(effective);
      const accepted = !blocking && BLOCKING.has(entry.severity);
      const direct = (entry.via ?? []).filter((via) => typeof via === 'object');
      const through = (entry.via ?? []).filter((via) => typeof via === 'string');
      const parts = [
        `${entry.name} (${entry.severity}${entry.isDirect ? ', direct' : ''})`,
        `versions vulnérables ${entry.range || '?'}`,
      ];
      if (direct.length) parts.push(direct.map((via) => `${via.title} ${via.url}`).join(' ; '));
      if (through.length) parts.push(`via ${through.join(', ')}`);
      if (entry.nodes?.length) parts.push(`emplacements ${entry.nodes.join(', ')}`);
      parts.push(`correctif : ${describeFix(entry.fixAvailable)}`);
      if (excepted.length) {
        parts.push(`exception${excepted.length > 1 ? 's' : ''} ${excepted.map((advisory) => {
          const exception = exceptions.get(normalizeId(advisory.id));
          return `${exception.id} jusqu'au ${exception.expires} (${exception.ticket})`;
        }).join(', ')}`);
      }
      return { name: entry.name, severity: entry.severity, effective, blocking, accepted, advisories, line: parts.join(' — ') };
    })
    .sort((a, b) => SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity) || a.name.localeCompare(b.name));
}

/** Construit les commandes d'annotation GitHub (erreurs bloquantes, avertissements sinon). */
export function annotations(findings, scope) {
  const commands = [];
  for (const [level, selected] of [
    ['error', findings.filter((finding) => finding.blocking)],
    ['warning', findings.filter((finding) => !finding.blocking)],
  ]) {
    if (!selected.length) continue;
    const shown = selected.length > MAX_ANNOTATIONS ? selected.slice(0, MAX_ANNOTATIONS - 1) : selected;
    for (const finding of shown) {
      commands.push(`::${level} title=${escapeProperty(`npm audit (${scope}) — ${finding.name}`)}::${escapeData(finding.line)}`);
    }
    if (shown.length < selected.length) {
      const rest = selected.slice(shown.length);
      commands.push(`::${level} title=${escapeProperty(`npm audit (${scope}) — ${rest.length} autres paquets`)}::${escapeData(rest.map((finding) => finding.line).join('\n'))}`);
    }
  }
  return commands;
}

const status = (finding) => (finding.blocking ? 'bloquant' : finding.accepted ? 'exception' : 'non bloquant');

export function run() {
  const scope = process.env.AUDIT_SCOPE || 'local';
  const today = new Date().toISOString().slice(0, 10);
  const { active, expired } = partitionExceptions(loadAllowlist(), scope, today);
  const result = spawnSync('npm', ['audit', '--json', '--package-lock-only', '--audit-level=high'], {
    encoding: 'utf8', timeout: 120_000, maxBuffer: 20 * 1024 * 1024,
  });
  mkdirSync('audit-results', { recursive: true });
  writeFileSync('audit-results/npm-audit.json', result.stdout || '{}');
  if (result.error) throw result.error;
  let report;
  try { report = JSON.parse(result.stdout); } catch { throw new Error('npm audit returned invalid JSON. Check registry connectivity.'); }
  if (report.error || !report.metadata?.vulnerabilities || ![0, 1].includes(result.status)) {
    throw new Error(`npm audit failed: ${JSON.stringify(report.error || result.stderr)}`);
  }
  const counts = report.metadata.vulnerabilities;
  const findings = describeVulnerabilities(report, active);
  const blocking = findings.filter((finding) => finding.blocking);
  const present = new Set(findings.flatMap((finding) => finding.advisories.map((advisory) => normalizeId(advisory.id))));
  const unused = [...active.values()].filter((entry) => !present.has(normalizeId(entry.id)));
  const details = findings.length
    ? `\n\n| Statut | Sévérité | Paquet | Détail |\n|---|---|---|---|\n${findings.map((finding) => `| ${status(finding)} | ${finding.severity} | ${finding.name} | ${finding.line.replace(/\|/g, '\\|')} |`).join('\n')}`
    : '';
  const summary = `### npm audit — ${scope}\n\n| Severity | Count |\n|---|---:|\n${['critical', 'high', 'moderate', 'low'].map((level) => `| ${level} | ${counts[level]} |`).join('\n')}\n\nBloquants après exceptions : **${blocking.length}**${details}\n\nFull report: workflow artifact. Exceptions: \`.github/audit-allowlist.json\`. Remediation: #61.\n`;
  console.log(summary);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  if (process.env.GITHUB_ACTIONS) {
    for (const command of annotations(findings, scope)) console.log(command);
    for (const entry of expired) {
      console.log(`::warning title=${escapeProperty(`Exception d'audit expirée — ${entry.id}`)}::${escapeData(`Expirée le ${entry.expires} (${entry.ticket}) : corriger la dépendance ou réévaluer l'exception.`)}`);
    }
    for (const entry of unused) {
      console.log(`::notice title=${escapeProperty(`Exception d'audit inutilisée — ${entry.id}`)}::${escapeData(`L'avis n'apparaît plus dans le périmètre ${scope} : supprimer l'entrée si c'est aussi le cas pour les autres périmètres.`)}`);
    }
  }
  if (blocking.length > 0) {
    if (process.env.SECURITY_AUDIT_BLOCKING === 'true') process.exitCode = 1;
    else console.log('::warning::High/critical vulnerabilities found. See audit artifact and #61. Set SECURITY_AUDIT_BLOCKING=true after remediation.');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run();
}
