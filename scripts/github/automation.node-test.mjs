import test from 'node:test';
import assert from 'node:assert/strict';
import { desiredStatus } from './project-sync.mjs';
import { classify } from './changed-paths.mjs';
import { advisoryId, annotations, describeVulnerabilities, escapeData, loadAllowlist, partitionExceptions } from './audit.mjs';

const config = { statuses: { 'status: todo': 'Todo', 'status: in-progress': 'In Progress', 'status: review': 'Review', 'status: done': 'Done' } };
const issue = (state, ...labels) => ({ state, labels: labels.map((name) => ({ name })) });
test('closed tickets always win over stale labels and board state', () => {
  assert.equal(desiredStatus(issue('closed', 'status: todo'), 'Review', config), 'status: done');
});
test('reopening resets the ticket even with a stale done label', () => {
  assert.equal(desiredStatus(issue('open', 'status: done'), 'Done', config, 'reopened'), 'status: todo');
});
test('reconciliation repairs open tickets still marked done', () => {
  assert.equal(desiredStatus(issue('open', 'status: done'), 'Done', config), 'status: todo');
});
test('existing progress is preserved when adding a missing status label', () => {
  assert.equal(desiredStatus(issue('open'), 'In Progress', config), 'status: in-progress');
});
test('review takes precedence over conflicting open status labels', () => {
  assert.equal(desiredStatus(issue('open', 'status: todo', 'status: review'), 'Todo', config), 'status: review');
});
test('new issues enter todo', () => {
  assert.equal(desiredStatus(issue('open'), undefined, config), 'status: todo');
});
test('docs changes skip expensive application builds', () => {
  assert.deepEqual(classify(['README.md', 'docs/ci-cd.md']), { app: false, mobile: false });
});
test('frontend changes do not rebuild mobile', () => {
  assert.deepEqual(classify(['app/page.tsx']), { app: true, mobile: false });
});
test('mobile changes still run repository lint and mobile validation', () => {
  assert.deepEqual(classify(['mobile/App.tsx']), { app: true, mobile: true });
});
test('backend sources imported by the mobile app also validate mobile', () => {
  for (const path of ['backend/src/shared/regions.ts', 'backend/src/shared/types.ts', 'backend/src/market-data/contract.ts']) {
    assert.deepEqual(classify([path]), { app: true, mobile: true });
  }
  assert.deepEqual(classify(['backend/src/ocr/ocr.service.ts']), { app: true, mobile: false });
});
test('shared toolchain or workflow changes validate everything', () => {
  for (const path of ['package-lock.json', '.nvmrc', '.github/workflows/ci.yml', 'scripts/github/project-sync.mjs']) {
    assert.deepEqual(classify([path]), { app: true, mobile: true });
  }
});

const auditReport = {
  vulnerabilities: {
    multer: {
      name: 'multer', severity: 'high', isDirect: false, range: '<=2.4.0', nodes: ['node_modules/multer'],
      via: [{ title: 'Multer DoS', url: 'https://github.com/advisories/GHSA-aaaa-bbbb-cccc', severity: 'high' }],
      fixAvailable: true,
    },
    '@nestjs/platform-express': {
      name: '@nestjs/platform-express', severity: 'high', isDirect: true, range: '*', nodes: ['node_modules/@nestjs/platform-express'],
      via: ['multer'], fixAvailable: { name: '@nestjs/platform-express', version: '13.0.0', isSemVerMajor: true },
    },
    uuid: {
      name: 'uuid', severity: 'moderate', isDirect: false, range: '<9', nodes: ['node_modules/uuid'],
      via: [{ title: 'uuid bounds', url: 'https://github.com/advisories/GHSA-dddd-eeee-ffff', severity: 'moderate' }], fixAvailable: false,
    },
    next: {
      name: 'next', severity: 'critical', isDirect: true, range: '16.0.0 - 16.3.7', nodes: ['node_modules/next'],
      via: [
        { title: 'RCE', url: 'https://github.com/advisories/GHSA-1111-2222-3333', severity: 'critical' },
        { title: 'Leak', url: 'https://github.com/advisories/GHSA-4444-5555-6666', severity: 'moderate' },
      ],
      fixAvailable: { name: 'next', version: '16.4.0', isSemVerMajor: false },
    },
  },
};
const exception = (id, overrides = {}) => ({ id, scopes: ['web-backend'], expires: '2026-11-01', ticket: '#61', reason: 'outil de dev', ...overrides });
test('audit findings name each vulnerable package, its advisory and its fix', () => {
  const findings = describeVulnerabilities(auditReport);
  assert.deepEqual(findings.map((finding) => [finding.name, finding.blocking]), [
    ['next', true], ['@nestjs/platform-express', true], ['multer', true], ['uuid', false],
  ]);
  const multer = findings.find((finding) => finding.name === 'multer');
  assert.match(multer.line, /Multer DoS https:\/\/github\.com\/advisories\/GHSA-aaaa-bbbb-cccc/);
  assert.match(multer.line, /correctif : npm audit fix/);
  const nest = findings.find((finding) => finding.name === '@nestjs/platform-express');
  assert.match(nest.line, /via multer/);
  assert.match(nest.line, /@nestjs\/platform-express@13\.0\.0 \(semver-major\)/);
  assert.equal(advisoryId({ url: 'https://github.com/advisories/GHSA-AAAA-bbbb-CCCC' }), 'GHSA-aaaa-bbbb-cccc');
});
test('an exception accepts the advisory and the packages that only reach it', () => {
  const { active } = partitionExceptions([exception('GHSA-aaaa-bbbb-cccc')], 'web-backend', '2026-10-13');
  const findings = Object.fromEntries(describeVulnerabilities(auditReport, active).map((finding) => [finding.name, finding]));
  assert.equal(findings.multer.blocking, false);
  assert.equal(findings.multer.accepted, true);
  assert.equal(findings['@nestjs/platform-express'].blocking, false);
  assert.match(findings['@nestjs/platform-express'].line, /exception GHSA-aaaa-bbbb-cccc jusqu'au 2026-11-01 \(#61\)/);
  assert.equal(findings.next.blocking, true);
});
test('an excepted advisory does not hide another high or critical one', () => {
  const { active } = partitionExceptions([exception('GHSA-4444-5555-6666')], 'web-backend', '2026-10-13');
  const next = describeVulnerabilities(auditReport, active).find((finding) => finding.name === 'next');
  assert.equal(next.blocking, true);
  assert.equal(next.effective, 'critical');
});
test('expired or out-of-scope exceptions do not apply', () => {
  const entries = [exception('GHSA-aaaa-bbbb-cccc', { expires: '2026-10-12' }), exception('GHSA-1111-2222-3333', { scopes: ['mobile'] })];
  const { active, expired } = partitionExceptions(entries, 'web-backend', '2026-10-13');
  assert.equal(active.size, 0);
  assert.deepEqual(expired.map((entry) => entry.id), ['GHSA-aaaa-bbbb-cccc']);
  assert.equal(partitionExceptions(entries, 'mobile', '2026-10-13').active.size, 1);
});
test('exceptions must be justified, ticketed and short-lived', () => {
  assert.throws(() => partitionExceptions([exception('GHSA-aaaa-bbbb-cccc', { reason: ' ' })], 'web-backend', '2026-10-13'), /justification manquante/);
  assert.throws(() => partitionExceptions([exception('GHSA-aaaa-bbbb-cccc', { ticket: '' })], 'web-backend', '2026-10-13'), /ticket manquant/);
  assert.throws(() => partitionExceptions([exception('GHSA-aaaa-bbbb-cccc', { expires: '2027-06-01' })], 'web-backend', '2026-10-13'), /au-delà de 92 jours/);
  assert.throws(() => partitionExceptions([exception('CVE-2026-1')], 'web-backend', '2026-10-13'), /identifiant GHSA invalide/);
  assert.throws(() => partitionExceptions([exception('GHSA-aaaa-bbbb-cccc', { scopes: ['web'] })], 'web-backend', '2026-10-13'), /scopes/);
});
test('a dependency cycle does not hide an advisory', () => {
  const report = { vulnerabilities: {
    a: { name: 'a', severity: 'high', nodes: [], fixAvailable: false,
      via: ['b', { title: 'A bug', url: 'https://github.com/advisories/GHSA-abcd-abcd-abcd', severity: 'high' }] },
    b: { name: 'b', severity: 'high', nodes: [], fixAvailable: false, via: ['a'] },
  } };
  const plain = Object.fromEntries(describeVulnerabilities(report).map((finding) => [finding.name, finding]));
  assert.deepEqual(plain.b.advisories.map((advisory) => advisory.id), ['GHSA-abcd-abcd-abcd']);
  const { active } = partitionExceptions([exception('GHSA-abcd-abcd-abcd')], 'web-backend', '2026-10-13');
  for (const finding of describeVulnerabilities(report, active)) assert.equal(finding.blocking, false, finding.name);
});
test('an exception stops applying the day after it expires', () => {
  const entries = [exception('GHSA-aaaa-bbbb-cccc', { expires: '2026-10-28' })];
  assert.equal(partitionExceptions(entries, 'web-backend', '2026-10-28').active.size, 1);
  const { active, expired } = partitionExceptions(entries, 'web-backend', '2026-10-29');
  assert.equal(expired.length, 1);
  assert.equal(describeVulnerabilities(auditReport, active).find((finding) => finding.name === 'multer').blocking, true);
});
test('the committed allowlist is valid for both scopes', () => {
  const today = new Date().toISOString().slice(0, 10);
  for (const scope of ['web-backend', 'mobile']) assert.doesNotThrow(() => partitionExceptions(loadAllowlist(), scope, today));
});
test('audit annotations are escaped and capped per level', () => {
  const findings = Array.from({ length: 12 }, (_, i) => ({ name: `pkg${i}`, severity: 'high', blocking: true, line: `pkg${i}: a,b%\nc` }));
  const commands = annotations(findings, 'web');
  assert.equal(commands.length, 10);
  assert.ok(commands.every((command) => command.startsWith('::error title=npm audit (web) — ')));
  assert.ok(commands[0].endsWith('::pkg0: a,b%25%0Ac'));
  assert.match(commands[9], /3 autres paquets/);
  assert.equal(escapeData('50%\r\n'), '50%25%0D%0A');
});
