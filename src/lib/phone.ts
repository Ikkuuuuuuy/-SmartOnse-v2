/**
 * Philippine mobile number formatting and validation helpers.
 * Enforces no hyphens (`-`), supporting compact digits (e.g. `09171234567`)
 * or `+63 9xxxxxxxxx` / `+639xxxxxxxxx`.
 */

/**
 * Removes hyphens from a mobile number for display or storage.
 */
export function formatMobileNoHyphens(phone?: string | null): string {
  if (!phone) return '';
  return phone.replace(/-/g, '').replace(/\s+/g, ' ').trim();
}

/**
 * Sanitizes live input so hyphens (`-`) are stripped immediately while
 * allowing compact numbers (`09171234567`) or `+63 9xxxxxxxxx`.
 */
export function sanitizeMobileInput(value: string): string {
  return value.replace(/-/g, '');
}

/**
 * Validates Philippine mobile numbers (`09xxxxxxxxx`, `+639xxxxxxxxx`, or `+63 9xxxxxxxxx`).
 */
export function isValidPhilippineMobile(phone: string): boolean {
  const compact = phone.replace(/[\s\-()]/g, '');
  return /^(09\d{9}|\+639\d{9}|639\d{9})$/.test(compact);
}
