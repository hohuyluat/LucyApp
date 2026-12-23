/** Ngày lịch theo múi giờ người dùng, dạng 'YYYY-MM-DD'. */
export type LocalDate = string;

export function localDate(now: Date, timeZone: string): LocalDate {
  // en-CA cho định dạng YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

function toDayNumber(d: LocalDate): number {
  const [y, m, day] = d.split("-").map(Number) as [number, number, number];
  return Math.round(Date.UTC(y, m - 1, day) / 86400000);
}

export function daysBetween(from: LocalDate, to: LocalDate): number {
  return toDayNumber(to) - toDayNumber(from);
}

export function addDays(d: LocalDate, n: number): LocalDate {
  return new Date((toDayNumber(d) + n) * 86400000).toISOString().slice(0, 10);
}
