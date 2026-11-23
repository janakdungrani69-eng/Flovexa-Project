/**
 * Helper to download structured data as an Excel-compatible CSV file with UTF-8 BOM.
 * Excel automatically recognizes UTF-8 BOM (\uFEFF) and displays special characters,
 * Hindi text, and currencies correctly without formatting issues.
 */

export function downloadCsvFile(filename: string, headers: string[], rows: (string | number | null | undefined)[][]) {
  if (typeof window === "undefined") return;

  const escapeCell = (val: string | number | null | undefined): string => {
    if (val === null || val === undefined) return '""';
    const str = String(val).replace(/"/g, '""');
    // If string contains comma, quote, or newline, wrap in quotes
    return `"${str}"`;
  };

  const csvContent = [
    headers.map(escapeCell).join(","),
    ...rows.map((row) => row.map(escapeCell).join(",")),
  ].join("\r\n");

  const blob = new Blob(["\uFEFF" + csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", filename.endsWith(".csv") ? filename : `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Format a phone number so Excel displays it as text instead of scientific notation (e.g. 9.1E+11)
 */
export function formatPhoneForExcel(phone: string | null | undefined): string {
  if (!phone) return "";
  const cleaned = phone.replace(/[^0-9+]/g, "");
  // Prepend single quote or tab so Excel treats as plain text
  return cleaned ? `\t${cleaned}` : "";
}

/**
 * Format timestamp to Indian Standard Time (IST) readable format
 */
export function formatDateForExcel(isoString: string | null | undefined): string {
  if (!isoString) return "";
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return String(isoString);
    return d.toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
    });
  } catch {
    return String(isoString);
  }
}
