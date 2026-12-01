// Files are made in the browser from what the signed-in user may already see.
export function saveFile(name: string, body: string, type = 'text/plain') {
  // the leading mark lets spreadsheet programs read Indian scripts and the rupee sign
  const url = URL.createObjectURL(new Blob(['\uFEFF', body], { type: `${type};charset=utf-8` }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  URL.revokeObjectURL(url);
}

/** every cell is quoted, and text that a spreadsheet would run as a formula is kept as text */
export const toCsv = (rows: (string | number | undefined)[][]) =>
  rows.map((r) => r.map((c) => {
    const s = String(c ?? '');
    return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replaceAll('"', '""')}"`;
  }).join(',')).join('\r\n');
