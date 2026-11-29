import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function classify(paths) {
  const code = paths.filter((path) => !/^(docs\/|.*\.md$|\.github\/(ISSUE_TEMPLATE\/|CODEOWNERS$))/.test(path));
  return {
    app: code.length > 0,
    // Le mobile importe aussi des sources du backend (régions, règles du scan, contrat de l'API marché).
    mobile: code.some((path) =>
      /^(mobile\/|\.github\/|scripts\/|\.nvmrc$|package(-lock)?\.json$|backend\/src\/shared\/|backend\/src\/market-data\/contract\.ts$)/.test(path),
    ),
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const base = process.env.BASE_SHA;
  let result = { app: true, mobile: true };
  if (base && /^[a-f0-9]{40}$/.test(base) && !/^0+$/.test(base)) {
    const paths = execFileSync('git', ['diff', '--name-only', '-z', base, 'HEAD'], { encoding: 'utf8' }).split('\0').filter(Boolean);
    result = classify(paths);
  }
  appendFileSync(process.env.GITHUB_OUTPUT, Object.entries(result).map(([key, value]) => `${key}=${value}\n`).join(''));
}
