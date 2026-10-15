// Temporaire : publie chaque erreur ESLint en annotation GitHub (diagnostic de #164).
module.exports = (results) => {
  const lines = [];
  for (const result of results) {
    for (const m of result.messages) {
      if (m.severity !== 2) continue;
      const text = `${m.ruleId || 'fatal'}: ${m.message}`.replace(/\r?\n/g, ' ');
      lines.push(`::error file=${result.filePath},line=${m.line || 1},col=${m.column || 1}::${text}`);
    }
  }
  const errors = lines.length;
  lines.push(`::warning title=ESLint summary::${errors} error(s) in ${results.filter((r) => r.errorCount).length} file(s): ${results.filter((r) => r.errorCount).map((r) => r.filePath.replace(process.cwd() + '/', '') + '=' + r.errorCount).join(', ')}`);
  return lines.join('\n');
};
