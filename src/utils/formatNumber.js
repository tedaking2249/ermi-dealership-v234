/**
 * Formats a number or numeric string with US-style comma thousand separators.
 * Returns an empty string for empty, null, undefined, or non-numeric values.
 */
export function formatNumber(value) {
  if (value === '' || value === null || value === undefined) return '';
  const cleaned = String(value).replace(/,/g, '').trim();
  if (!cleaned) return '';
  const num = Number(cleaned);
  if (Number.isNaN(num)) return '';
  return num.toLocaleString('en-US');
}

/**
 * Strips non-digit characters from input values and caps length.
 */
export function sanitizeDigits(value, maxLength = 12) {
  return String(value ?? '').replace(/\D/g, '').slice(0, maxLength);
}
