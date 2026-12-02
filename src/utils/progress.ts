export function progressPct(currentPage: number, pageCount: number): number {
  if (pageCount <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((currentPage / pageCount) * 100)));
}
