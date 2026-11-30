export const DEFAULT_LIMIT = 50;
export const MAX_LIMIT = 200;

/** Returns the limit, or null when the query value is not an integer in 1..MAX_LIMIT. */
export function parseLimit(raw: string | undefined): number | null {
  if (raw === undefined) {
    return DEFAULT_LIMIT;
  }
  if (!/^\d+$/.test(raw)) {
    return null;
  }
  const value = Number(raw);
  return value >= 1 && value <= MAX_LIMIT ? value : null;
}
