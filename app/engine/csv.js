"use strict";
// Reads a CSV table as spreadsheets write it: quoted cells with commas, line breaks and doubled quotes in them; CRLF, LF or CR; comma,
// semicolon or tab. A cell is always text: nothing is a number, a date or a formula here. Pure.
const LIMITS = Object.freeze({ rows: 2000, columns: 100 });

class CsvError extends Error { constructor(code, message, row) { super(message); this.code = code; if (row) this.row = row; } }

// The separator: the one found most often outside quotes in the first row.
function delimiterOf(text) {
  const n = { ",": 0, ";": 0, "\t": 0 };
  for (let i = 0, quoted = false; i < text.length; i++) {
    const c = text[i];
    if (c === '"') quoted = !quoted;
    else if (!quoted && (c === "\n" || c === "\r")) break;
    else if (!quoted && Object.hasOwn(n, c)) n[c]++;
  }
  return Object.keys(n).reduce((best, c) => n[c] > n[best] ? c : best);
}

// { delimiter, rows: [{ row, cells }] }. `row` is the number a spreadsheet shows beside it, from 1. Rows with nothing in them are left out.
function parse(text, limits = {}) {
  const L = { ...LIMITS, ...limits }, delimiter = delimiterOf(text), rows = [];
  let cells = [], cell = "", at = "start", row = 1; // start of a cell | plain | quoted | closed (after the closing quote)
  const endCell = () => {
    if (cells.length >= L.columns) throw new CsvError("LIMIT_EXCEEDED", `Row ${row} has more than ${L.columns} columns.`, row);
    cells.push(cell); cell = ""; at = "start";
  };
  const endRow = () => {
    endCell();
    if (cells.some(c => c.trim() !== "")) {
      if (rows.length > L.rows) throw new CsvError("LIMIT_EXCEEDED", `The table has more than ${L.rows} rows. Split it into several files.`, row);
      rows.push({ row, cells });
    }
    cells = []; row++;
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (at === "quoted") {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += '"'; i++; }
      else at = "closed";
    } else if (c === delimiter) endCell();
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; endRow(); }
    else if (at === "closed") { if (c !== " ") throw new CsvError("BAD_CSV", `Row ${row}: there is text after a closing quote. A quote inside a cell is written twice.`, row); }
    else if (c === '"' && at === "start") at = "quoted";
    else { cell += c; at = "plain"; }
  }
  if (at === "quoted") throw new CsvError("BAD_CSV", `Row ${row}: a quote is opened and never closed.`, row);
  if (cell !== "" || cells.length || at !== "start") endRow();
  return { delimiter, rows };
}

module.exports = { parse, CsvError, LIMITS };
