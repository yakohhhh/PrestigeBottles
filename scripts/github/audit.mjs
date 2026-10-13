import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const BLOCKING = new Set(['critical', 'high']);
const SEVERITY_ORDER = ['critical', 'high', 'moderate', 'low', 'info'];
// GitHub keeps at most 10 annotations of each level per step.
const MAX_ANNOTATIONS = 10;

/** Escapes a workflow command value (https://github.com/actions/toolkit/blob/main/packages/core/src/command.ts). */
export function escapeData(value) {
  return String(value).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
}

export function escapeProperty(value) {
  return escapeData(value).replace(/:/g, '%3A').replace(/,/g, '%2C');
}

function describeFix(fixAvailable) {
  if (fixAvailable === true) return 'npm audit fix';
  if (fixAvailable && typeof fixAvailable === 'object') {
    return `${fixAvailable.name}@${fixAvailable.version}${fixAvailable.isSemVerMajor ? ' (semver-major)' : ''}`;
  }
  return 'aucun correctif publié';
}

/**
 * Résume un rapport `npm audit --json` (format 2) en une ligne par paquet
 * vulnérable, triée par sévérité, pour que l'échec soit lisible directement
 * dans la PR sans télécharger l'artifact.
 */
export function describeVulnerabilities(report) {
  const entries = Object.values(report?.vulnerabilities ?? {});
  return entries
    .map((entry) => {
      const advisories = (entry.via ?? []).filter((via) => typeof via === 'object');
      const through = (entry.via ?? []).filter((via) => typeof via === 'string');
      const parts = [
        `${entry.name} (${entry.severity}${entry.isDirect ? ', direct' : ''})`,
        `versions vulnérables ${entry.range || '?'}`,
      ];
      if (advisories.length) parts.push(advisories.map((via) => `${via.title} ${via.url}`).join(' ; '));
      if (through.length) parts.push(`via ${through.join(', ')}`);
      if (entry.nodes?.length) parts.push(`emplacements ${entry.nodes.join(', ')}`);
      parts.push(`correctif : ${describeFix(entry.fixAvailable)}`);
      return { name: entry.name, severity: entry.severity, blocking: BLOCKING.has(entry.severity), line: parts.join(' — ') };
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

export function run() {
  const scope = process.env.AUDIT_SCOPE || 'local';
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
  const findings = describeVulnerabilities(report);
  const details = findings.length
    ? `\n\n| Sévérité | Paquet | Détail |\n|---|---|---|\n${findings.map((finding) => `| ${finding.severity} | ${finding.name} | ${finding.line.replace(/\|/g, '\\|')} |`).join('\n')}`
    : '';
  const summary = `### npm audit — ${scope}\n\n| Severity | Count |\n|---|---:|\n${['critical', 'high', 'moderate', 'low'].map((level) => `| ${level} | ${counts[level]} |`).join('\n')}${details}\n\nFull report: workflow artifact. Remediation: #61.\n`;
  console.log(summary);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  if (process.env.GITHUB_ACTIONS) for (const command of annotations(findings, scope)) console.log(command);
  if (counts.high + counts.critical > 0) {
    if (process.env.SECURITY_AUDIT_BLOCKING === 'true') process.exitCode = 1;
    else console.log('::warning::High/critical vulnerabilities found. See audit artifact and #61. Set SECURITY_AUDIT_BLOCKING=true after remediation.');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run();
}
