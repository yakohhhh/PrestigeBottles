/**
 * Lecteur CSV tolérant (RFC 4180) : guillemets, guillemets doublés, retours
 * à la ligne dans un champ, CRLF, BOM, séparateur `,` ou `;` détecté sur
 * l'en-tête. Les lignes commençant par `#` sont des commentaires.
 */
export interface CsvTable {
  headers: string[];
  /**
   * Lignes de données avec leur numéro dans le fichier, en-tête et commentaires compris
   * (1 = première ligne) : celui du tableur, et de l'éditeur tant qu'aucun champ ne
   * contient de retour à la ligne (#259).
   */
  rows: { line: number; values: Record<string, string> }[];
}

export function detectDelimiter(headerLine: string): ',' | ';' | '\t' {
  const counts = { ',': 0, ';': 0, '\t': 0 } as Record<',' | ';' | '\t', number>;
  let quoted = false;
  for (const char of headerLine) {
    if (char === '"') quoted = !quoted;
    else if (!quoted && char in counts) counts[char as ',' | ';' | '\t'] += 1;
  }
  if (counts[';'] > counts[','] && counts[';'] >= counts['\t']) return ';';
  if (counts['\t'] > counts[',']) return '\t';
  return ',';
}

/** Découpe le texte en enregistrements (tableaux de champs bruts). */
export function parseCsvRecords(text: string, delimiter: string): string[][] {
  const records: string[][] = [];
  let field = '';
  let record: string[] = [];
  let quoted = false;
  let fieldStarted = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"' && !fieldStarted) {
      quoted = true;
      fieldStarted = true;
    } else if (char === delimiter) {
      record.push(field);
      field = '';
      fieldStarted = false;
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i += 1;
      record.push(field);
      records.push(record);
      record = [];
      field = '';
      fieldStarted = false;
    } else {
      field += char;
      fieldStarted = true;
    }
  }
  if (field !== '' || record.length > 0) {
    record.push(field);
    records.push(record);
  }
  return records;
}

export function normalizeHeader(header: string): string {
  return header
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function parseCsv(text: string): CsvTable {
  const clean = text.replace(/^﻿/, '');
  const lines = clean.split(/\r?\n/);
  const headerIndex = lines.findIndex((line) => line.trim() !== '' && !line.trimStart().startsWith('#'));
  if (headerIndex < 0) return { headers: [], rows: [] };
  const delimiter = detectDelimiter(lines[headerIndex]);
  const records = parseCsvRecords(clean, delimiter);

  let headers: string[] = [];
  const rows: CsvTable['rows'] = [];
  for (const [recordIndex, record] of records.entries()) {
    const isBlank = record.every((value) => value.trim() === '');
    const isComment = record[0]?.trimStart().startsWith('#');
    if (isBlank || isComment) continue;
    if (headers.length === 0) {
      headers = record.map(normalizeHeader);
      continue;
    }
    const values: Record<string, string> = {};
    headers.forEach((header, index) => {
      if (header) values[header] = (record[index] ?? '').trim();
    });
    rows.push({ line: recordIndex + 1, values });
  }
  return { headers, rows };
}
