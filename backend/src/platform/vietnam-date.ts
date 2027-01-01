/** Vietnam uses UTC+7 throughout the year. */
export function currentVietnamDateIso(nowUtc: Date): string {
  return new Date(nowUtc.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}
