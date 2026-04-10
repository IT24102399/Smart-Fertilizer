/**
 * Calendar-date helpers for machinery rentals.
 * All YYYY-MM-DD strings are interpreted as UTC calendar dates (no local timezone shift).
 */

export const MACHINERY_ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/

function parseParts(iso: string): { y: number; m: number; d: number } | null {
  if (!MACHINERY_ISO_DATE_RE.test(iso)) return null
  const [ys, ms, ds] = iso.split('-')
  const y = Number(ys)
  const m = Number(ms)
  const d = Number(ds)
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return null
  if (m < 1 || m > 12 || d < 1 || d > 31) return null
  return { y, m, d }
}

/** Format UTC calendar components as YYYY-MM-DD */
function formatUtcYmd(y: number, monthIndex0: number, day: number): string {
  const dt = new Date(Date.UTC(y, monthIndex0, day))
  const yy = dt.getUTCFullYear()
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(dt.getUTCDate()).padStart(2, '0')
  return `${yy}-${mm}-${dd}`
}

/**
 * Add calendar days to an ISO date (n can be negative).
 */
export function addCalendarDays(iso: string, deltaDays: number): string {
  const p = parseParts(iso)
  if (!p) throw new Error(`Invalid ISO date: ${iso}`)
  const ms = Date.UTC(p.y, p.m - 1, p.d) + deltaDays * 86400000
  const dt = new Date(ms)
  return formatUtcYmd(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate())
}

/**
 * Inclusive end date for a rental: start + (durationDays - 1) calendar days.
 */
export function rentalInclusiveEnd(startDate: string, durationDays: number): string {
  if (durationDays < 1) return startDate
  return addCalendarDays(startDate, durationDays - 1)
}

/**
 * Two rentals overlap iff their inclusive day ranges intersect.
 */
export function rangesOverlap(
  aStart: string,
  aDurationDays: number,
  bStart: string,
  bDurationDays: number,
): boolean {
  if (aDurationDays < 1 || bDurationDays < 1) return false
  const aEnd = rentalInclusiveEnd(aStart, aDurationDays)
  const bEnd = rentalInclusiveEnd(bStart, bDurationDays)
  return aStart <= bEnd && bStart <= aEnd
}

/**
 * True if `dayIso` falls within [startDate, inclusiveEnd] for the rental.
 */
export function rangeCoversDay(startDate: string, durationDays: number, dayIso: string): boolean {
  if (durationDays < 1) return false
  const end = rentalInclusiveEnd(startDate, durationDays)
  return dayIso >= startDate && dayIso <= end
}

export function isValidIsoDate(iso: string): boolean {
  return parseParts(iso) !== null
}

/**
 * Each calendar day from `fromIso` through `toIso` inclusive (lexicographic order must have from <= to).
 */
export function eachDayInclusive(fromIso: string, toIso: string): string[] {
  if (fromIso > toIso) return []
  const out: string[] = []
  let cur = fromIso
  while (cur <= toIso) {
    out.push(cur)
    cur = addCalendarDays(cur, 1)
  }
  return out
}
