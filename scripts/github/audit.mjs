import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, appendFileSync } from 'node:fs';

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
const summary = `### npm audit — ${process.env.AUDIT_SCOPE || 'local'}\n\n| Severity | Count |\n|---|---:|\n${['critical', 'high', 'moderate', 'low'].map((level) => `| ${level} | ${counts[level]} |`).join('\n')}\n\nFull report: workflow artifact. Remediation: #61.\n`;
console.log(summary);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
if (counts.high + counts.critical > 0) {
  if (process.env.SECURITY_AUDIT_BLOCKING === 'true') process.exitCode = 1;
  else console.log('::warning::High/critical vulnerabilities found. See audit artifact and #61. Set SECURITY_AUDIT_BLOCKING=true after remediation.');
}
