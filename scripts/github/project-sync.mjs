import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function desiredStatus(issue, current, config, action) {
  if (issue.state.toLowerCase() === 'closed') return 'status: done';
  if (action === 'reopened') return 'status: todo';
  const labels = issue.labels.map((label) => typeof label === 'string' ? label : label.name);
  for (const status of ['status: review', 'status: in-progress', 'status: todo']) {
    if (labels.includes(status)) return status;
  }
  return Object.entries(config.statuses).find(([label, value]) =>
    label !== 'status: done' && value === current)?.[0] ?? 'status: todo';
}

export function api(path, data, method = data ? 'POST' : 'GET') {
  const args = ['api', path, '--method', method];
  if (data) args.push('--input', '-');
  const result = execFileSync('gh', args, {
    input: data ? JSON.stringify(data) : undefined, encoding: 'utf8', timeout: 60_000,
    stdio: ['pipe', 'pipe', 'pipe'], maxBuffer: 10 * 1024 * 1024,
  });
  return result ? JSON.parse(result) : {};
}
function graphql(query, variables) {
  const result = api('graphql', { query, variables });
  if (result.errors) throw new Error(JSON.stringify(result.errors));
  return result.data;
}

export function sync() {
  if (process.env.GITHUB_ACTIONS && !process.env.GH_TOKEN) {
    throw new Error('Configure PROJECTS_TOKEN with repository issues write and project write access. See docs/ci-cd.md.');
  }
  const config = JSON.parse(readFileSync(new URL('../../.github/project.json', import.meta.url)));
  const repo = process.env.GITHUB_REPOSITORY || 'yakohhhh/PrestigeBottles';
  const [owner, name] = repo.split('/');
  const event = process.env.GITHUB_EVENT_PATH ? JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH)) : {};
  const dryRun = process.argv.includes('--dry-run');
  const fields = [];
  let cursor = null;
  do {
    const data = graphql(`query($id: ID!, $cursor: String) { node(id: $id) { ... on ProjectV2 {
      fields(first: 100, after: $cursor) { pageInfo { hasNextPage endCursor } nodes {
        ... on ProjectV2Field { id name }
        ... on ProjectV2SingleSelectField { id name options { id name } }
      } }
    } } }`, { id: config.id, cursor });
    if (!data.node) throw new Error('Project unavailable: check token and .github/project.json.');
    fields.push(...data.node.fields.nodes);
    cursor = data.node.fields.pageInfo.hasNextPage ? data.node.fields.pageInfo.endCursor : null;
  } while (cursor);
  const field = (name) => {
    const found = fields.find((item) => item.name === name);
    if (!found) throw new Error(`Missing project field: ${name}. See docs/ci-cd.md.`);
    return found;
  };
  const statusField = field(config.statusField);
  field(config.closedByField);
  field(config.closedAtField);
  for (const status of Object.values(config.statuses)) {
    if (!statusField.options?.some((option) => option.name === status)) throw new Error(`Missing Status option: ${status}`);
  }
  const items = new Map();
  cursor = null;
  do {
    const data = graphql(`query($id: ID!, $cursor: String) { node(id: $id) { ... on ProjectV2 {
      items(first: 100, after: $cursor) { pageInfo { hasNextPage endCursor } nodes {
        id content { ... on Issue { id } }
        fieldValues(first: 100) { nodes {
          ... on ProjectV2ItemFieldSingleSelectValue { name field { ... on ProjectV2SingleSelectField { name } } }
          ... on ProjectV2ItemFieldTextValue { text field { ... on ProjectV2Field { name } } }
        } }
      } }
    } } }`, { id: config.id, cursor });
    for (const item of data.node.items.nodes) if (item.content?.id) items.set(item.content.id, item);
    cursor = data.node.items.pageInfo.hasNextPage ? data.node.items.pageInfo.endCursor : null;
  } while (cursor);
  const issues = [];
  if (event.issue) {
    issues.push(api(`repos/${repo}/issues/${event.issue.number}`));
  } else {
    for (let page = 1; ; page++) {
      const batch = api(`repos/${repo}/issues?state=all&per_page=100&page=${page}`);
      issues.push(...batch.filter((issue) => !issue.pull_request));
      if (batch.length < 100) break;
    }
  }
  let failures = 0;
  for (const issue of issues) {
    try {
      let item = items.get(issue.node_id);
      const values = new Map((item?.fieldValues.nodes ?? []).filter((v) => v.field).map((v) => [v.field.name, v.text ?? v.name]));
      const status = desiredStatus(issue, values.get(config.statusField), config, event.action);
      console.log(`#${issue.number}: ${config.statuses[status]}${dryRun ? ' (dry run)' : ''}`);
      if (dryRun) continue;
      if (!item) {
        item = graphql(`mutation($project: ID!, $content: ID!) {
          addProjectV2ItemById(input: {projectId: $project, contentId: $content}) { item { id } }
        }`, { project: config.id, content: issue.node_id }).addProjectV2ItemById.item;
      }
      const update = (name, value) => {
        if ((values.get(name) ?? null) === value) return;
        const target = field(name);
        const variables = { project: config.id, item: item.id, field: target.id };
        if (value === null) {
          graphql(`mutation($project: ID!, $item: ID!, $field: ID!) {
            clearProjectV2ItemFieldValue(input: {projectId: $project, itemId: $item, fieldId: $field}) { projectV2Item { id } }
          }`, variables);
        } else {
          const option = target.options?.find((option) => option.name === value);
          if (target.options && !option) return;
          graphql(`mutation($project: ID!, $item: ID!, $field: ID!, $value: ProjectV2FieldValue!) {
            updateProjectV2ItemFieldValue(input: {projectId: $project, itemId: $item, fieldId: $field, value: $value}) { projectV2Item { id } }
          }`, { ...variables, value: option ? { singleSelectOptionId: option.id } : { text: value } });
        }
      };
      update(config.statusField, config.statuses[status]);
      let closer = null;
      if (issue.state === 'closed') {
        const data = graphql(`query($owner: String!, $name: String!, $number: Int!) {
          repository(owner: $owner, name: $name) { issue(number: $number) {
            timelineItems(last: 1, itemTypes: [CLOSED_EVENT]) { nodes { ... on ClosedEvent { actor { login } } } }
          } }
        }`, { owner, name, number: issue.number });
        closer = data.repository.issue.timelineItems.nodes[0]?.actor?.login ?? 'unknown (deleted account)';
      }
      update(config.closedByField, closer);
      update(config.closedAtField, issue.state === 'closed' ? issue.closed_at : null);
      for (const [prefix, target] of [['priority:', 'Priority'], ['sprint:', 'Sprint'], ['epic:', 'Epic']]) {
        const labels = issue.labels.filter((label) => label.name.startsWith(prefix));
        if (labels.length === 1 && fields.some((f) => f.name === target)) {
          const raw = labels[0].name.slice(prefix.length).trim();
          if (raw) update(target, target === 'Sprint' ? `Sprint ${raw}` : raw[0].toUpperCase() + raw.slice(1));
        }
      }
      if (!issue.labels.some((label) => label.name === status)) {
        api(`repos/${repo}/issues/${issue.number}/labels`, { labels: [status] });
      }
      for (const label of issue.labels) {
        if (label.name in config.statuses && label.name !== status) {
          api(`repos/${repo}/issues/${issue.number}/labels/${encodeURIComponent(label.name)}`, undefined, 'DELETE');
        }
      }
    } catch (error) {
      failures++;
      console.error(`#${issue.number}: ${error.message}`);
    }
  }
  if (failures) throw new Error(`${failures} issue(s) failed to synchronize. Re-run to repair.`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { sync(); } catch (error) { console.error(error.message); process.exitCode = 1; }
}
