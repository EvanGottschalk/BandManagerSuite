import { CSV_DELIMITERS } from '@config/music';

// A small RFC 4180 CSV reader: quoted fields, escaped quotes (""), commas and line breaks
// inside quotes, CRLF or LF endings, and a leading byte-order mark. Shared by the browser
// (import preview) and the server (the import itself).

export type CsvTable = { headers: string[]; rows: string[][] };

const QUOTE = '"';
const BOM = '﻿';

/** Picks the delimiter that splits the first line into the most columns. */
export function detectDelimiter(text: string): string {
  const firstLine = text.replace(BOM, '').split(/\r?\n/, 1)[0] ?? '';
  let best: string = CSV_DELIMITERS[0];
  let bestCount = 0;
  for (const delimiter of CSV_DELIMITERS) {
    const count = splitRecords(firstLine, delimiter, 1)[0]?.length ?? 0;
    if (count > bestCount) {
      best = delimiter;
      bestCount = count;
    }
  }
  return best;
}

/** Splits CSV text into records (arrays of fields). Stops after `maxRecords`. */
function splitRecords(text: string, delimiter: string, maxRecords: number): string[][] {
  const records: string[][] = [];
  let record: string[] = [];
  let field = '';
  let inQuotes = false;
  let i = 0;

  const endField = () => {
    record.push(field);
    field = '';
  };
  const endRecord = () => {
    endField();
    // Skip blank lines (a single empty field).
    if (!(record.length === 1 && record[0] === '')) records.push(record);
    record = [];
  };

  while (i < text.length && records.length < maxRecords) {
    const char = text[i]!;
    if (inQuotes) {
      if (char === QUOTE) {
        if (text[i + 1] === QUOTE) {
          field += QUOTE;
          i += 2;
          continue;
        }
        inQuotes = false;
      } else {
        field += char;
      }
      i++;
      continue;
    }
    if (char === QUOTE && field === '') {
      inQuotes = true;
    } else if (char === delimiter) {
      endField();
    } else if (char === '\n' || char === '\r') {
      endRecord();
      if (char === '\r' && text[i + 1] === '\n') i++;
    } else {
      field += char;
    }
    i++;
  }
  if ((field !== '' || record.length > 0) && records.length < maxRecords) endRecord();
  return records;
}

/**
 * Parses CSV text into a header row and data rows. Rows are padded or trimmed to the header
 * width. `maxRows` caps the data rows read (the caller checks `truncated`).
 */
export function parseCsv(text: string, maxRows: number): CsvTable & { truncated: boolean } {
  const clean = text.startsWith(BOM) ? text.slice(1) : text;
  const delimiter = detectDelimiter(clean);
  const records = splitRecords(clean, delimiter, maxRows + 2);
  const headers = (records[0] ?? []).map((h) => h.trim());
  const body = records.slice(1, maxRows + 1);
  const rows = body.map((r) => headers.map((_, index) => (r[index] ?? '').trim()));
  return { headers, rows, truncated: records.length > maxRows + 1 };
}

/** Header comparison key: lowercase, letters and digits only ("Earnings (USD)" → "earningsusd"). */
export function headerKey(header: string): string {
  return header.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/** Quotes a value for CSV output when needed. */
export function csvCell(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** Writes rows as comma-separated CSV text. */
export function toCsv(rows: readonly (readonly string[])[]): string {
  return rows.map((r) => r.map(csvCell).join(',')).join('\n');
}

/** A copy of the table with only the given columns (by header), as CSV text. */
export function keepColumns(table: CsvTable, headers: readonly string[]): string {
  const indexes = [...new Set(headers)].map((h) => table.headers.indexOf(h)).filter((i) => i >= 0);
  return toCsv([indexes.map((i) => table.headers[i]!), ...table.rows.map((r) => indexes.map((i) => r[i] ?? ''))]);
}
