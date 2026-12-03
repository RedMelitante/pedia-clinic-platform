/**
 * Philippine mobile numbers. Stored as +639XXXXXXXXX; shown as 0917 123 4567.
 * Accepts the ways people type them: 09171234567, 9171234567, 639171234567,
 * +63 917 123 4567, with spaces, dashes or brackets.
 */
export function normalizePhMobile(input: string): string | null {
  const digits = input.replace(/[\s\-().]/g, "");
  const match = /^(?:\+?63|0)?(9\d{9})$/.exec(digits);
  return match ? `+63${match[1]}` : null;
}

export function formatPhMobile(stored: string): string {
  const match = /^\+63(9\d{2})(\d{3})(\d{4})$/.exec(stored);
  return match ? `0${match[1]} ${match[2]} ${match[3]}` : stored;
}
