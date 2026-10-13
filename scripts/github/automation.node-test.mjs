import test from 'node:test';
import assert from 'node:assert/strict';
import { desiredStatus } from './project-sync.mjs';
import { classify } from './changed-paths.mjs';
import { annotations, describeVulnerabilities, escapeData } from './audit.mjs';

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
test('shared toolchain or workflow changes validate everything', () => {
  for (const path of ['package-lock.json', '.nvmrc', '.github/workflows/ci.yml', 'scripts/github/project-sync.mjs']) {
    assert.deepEqual(classify([path]), { app: true, mobile: true });
  }
});

const auditReport = {
  vulnerabilities: {
    multer: {
      name: 'multer', severity: 'high', isDirect: false, range: '<=2.4.0', nodes: ['node_modules/multer'],
      via: [{ title: 'Multer DoS', url: 'https://github.com/advisories/GHSA-test', severity: 'high' }],
      fixAvailable: true,
    },
    '@nestjs/platform-express': {
      name: '@nestjs/platform-express', severity: 'high', isDirect: true, range: '*', nodes: ['node_modules/@nestjs/platform-express'],
      via: ['multer'], fixAvailable: { name: '@nestjs/platform-express', version: '13.0.0', isSemVerMajor: true },
    },
    uuid: { name: 'uuid', severity: 'moderate', isDirect: false, range: '<9', nodes: ['node_modules/uuid'], via: [], fixAvailable: false },
  },
};
test('audit findings name each vulnerable package, its advisory and its fix', () => {
  const findings = describeVulnerabilities(auditReport);
  assert.deepEqual(findings.map((finding) => [finding.name, finding.blocking]), [
    ['@nestjs/platform-express', true], ['multer', true], ['uuid', false],
  ]);
  assert.match(findings[1].line, /Multer DoS https:\/\/github\.com\/advisories\/GHSA-test/);
  assert.match(findings[1].line, /correctif : npm audit fix/);
  assert.match(findings[0].line, /via multer/);
  assert.match(findings[0].line, /@nestjs\/platform-express@13\.0\.0 \(semver-major\)/);
});
test('audit annotations are escaped and capped per level', () => {
  const findings = Array.from({ length: 12 }, (_, i) => ({ name: `pkg${i}`, severity: 'high', blocking: true, line: `pkg${i}: a,b%\nc` }));
  const commands = annotations(findings, 'web');
  assert.equal(commands.length, 10);
  assert.ok(commands.every((command) => command.startsWith('::error title=npm audit (web) — ')));
  assert.ok(commands[0].includes('%3A') === false && commands[0].endsWith('pkg0: a,b%25%0Ac'));
  assert.match(commands[9], /3 autres paquets/);
  assert.equal(escapeData('50%\r\n'), '50%25%0D%0A');
});
