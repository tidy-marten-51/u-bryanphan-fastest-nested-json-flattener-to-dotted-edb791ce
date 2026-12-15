// Fastest Nested JSON Flattener to Dotted CSV (Node 22, stdlib only).
// Strategy: one JSON.parse, one flattening walk per row storing
// [column, csvCell, column, csvCell, ...] pairs, a null-prototype object
// as the column set, default JS sort for the header, then each row is
// materialised into a pre-sized array of empty cells and joined once.
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const name = readdirSync(inDir)[0];
const rows = JSON.parse(readFileSync(inDir + '/' + name, 'utf8'));

const NEEDS_QUOTE = /[",\n\r]/;

// CSV-escape one already-stringified cell, quoting only when required.
function esc(s) {
  if (!NEEDS_QUOTE.test(s)) return s;
  return '"' + (s.indexOf('"') < 0 ? s : s.replaceAll('"', '""')) + '"';
}

const colSet = Object.create(null);
const flatRows = new Array(rows.length);

// Recursive flatten: plain objects recurse with a dotted prefix, every
// other value (string / number / boolean / null / array) becomes a cell.
function walk(obj, prefix, out) {
  for (const key in obj) {
    const v = obj[key];
    const col = prefix + key;
    if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
      walk(v, col + '.', out);
    } else {
      if (!(col in colSet)) colSet[col] = 1;
      let cell;
      if (v === null) cell = '';
      else if (typeof v === 'string') cell = esc(v);
      else if (typeof v === 'object') cell = esc(JSON.stringify(v));
      else cell = '' + v; // number / boolean: same text as JSON.stringify
      out.push(col, cell);
    }
  }
}

for (let i = 0; i < rows.length; i++) {
  const out = [];
  walk(rows[i], '', out);
  flatRows[i] = out;
}

const cols = Object.keys(colSet);
cols.sort(); // default UTF-16 code-unit order, as specified
const index = Object.create(null);
for (let i = 0; i < cols.length; i++) index[cols[i]] = i;

const lines = new Array(rows.length + 1);
const header = new Array(cols.length);
for (let i = 0; i < cols.length; i++) header[i] = esc(cols[i]);
lines[0] = header.join(',');
const n = cols.length;
for (let i = 0; i < rows.length; i++) {
  const cells = new Array(n).fill('');
  const flat = flatRows[i];
  for (let j = 0; j < flat.length; j += 2) cells[index[flat[j]]] = flat[j + 1];
  lines[i + 1] = cells.join(',');
}

mkdirSync(outDir, { recursive: true });
writeFileSync(outDir + '/' + name.replace(/\.in$/, '.out'), lines.join('\n') + '\n');
