/**
 * Shared export helpers for the admin control center. CSV files carry a UTF-8
 * BOM so Arabic text opens correctly in Excel, and rows are rendered from the
 * same records shown on screen — no invented data.
 */

export function adminRowsToCsv(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return '';
  const headers = Object.keys(rows[0]);
  const escape = (value: unknown) => {
    const text = value === null || value === undefined ? '' : String(value);
    // Neutralize spreadsheet formula injection: a cell starting with =, +, -
    // or @ (optionally after a tab/CR) is executed as a formula when the CSV
    // is opened in Excel/Sheets. A leading single quote forces text.
    const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
    return /[",\n;]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return [
    headers.join(','),
    ...rows.map((row) => headers.map((header) => escape(row[header])).join(',')),
  ].join('\r\n');
}

export function downloadAdminCsv(
  filename: string,
  rows: Record<string, unknown>[],
): void {
  const blob = new Blob([`\uFEFF${adminRowsToCsv(rows)}`], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
