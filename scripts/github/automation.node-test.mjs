import test from 'node:test';
import assert from 'node:assert/strict';
import { desiredStatus } from './project-sync.mjs';
import { classify } from './changed-paths.mjs';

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
