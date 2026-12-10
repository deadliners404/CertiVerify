// Neutralize spreadsheet formula triggers at cell start (including after
// leading whitespace/tabs/CR/LF) and at the start of any line in multiline cells.
export const sanitizeCsvCell = (value) => {
  const text = String(value ?? '');
  const lineHardened = text.replace(/([\r\n]+)([ \t]*[=+\-@])/g, "$1'$2");
  return /^(?:[ \t\r\n]*[=+\-@]|[\t\r\n])/.test(lineHardened) ? `'${lineHardened}` : lineHardened;
};

export const quoteCsvCell = (value) => `"${sanitizeCsvCell(value).replace(/"/g, '""')}"`;

export const buildCsv = (rows) => rows.map((row) => row.map(quoteCsvCell).join(',')).join('\n');
