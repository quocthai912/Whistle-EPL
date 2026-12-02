/** Explicit Asia/Ho_Chi_Minh wall-time conversion shared by business editors. */
export function utcInstantToHcmInput(value: string | null | undefined): string {
  if (!value || !Number.isFinite(Date.parse(value))) return '';
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    fractionalSecondDigits: 3,
    hourCycle: 'h23',
  }).formatToParts(new Date(value));
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}:${get('second')}.${get('fractionalSecond')}`;
}

export function hcmInputToUtcInstant(value: string): string | null {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?$/.exec(value);
  if (!match) return null;
  const [, date, hour, minute, second = '00', fraction = ''] = match;
  const calendarDate = new Date(`${date}T00:00:00.000Z`);
  if (
    !Number.isFinite(calendarDate.getTime()) ||
    calendarDate.toISOString().slice(0, 10) !== date ||
    Number(hour) > 23 ||
    Number(minute) > 59 ||
    Number(second) > 59
  )
    return null;
  const normalized = `${date}T${hour}:${minute}:${second}.${fraction.padEnd(3, '0')}`;
  const instant = new Date(`${normalized}+07:00`);
  if (!Number.isFinite(instant.getTime())) return null;
  const utc = instant.toISOString();
  return utcInstantToHcmInput(utc) === normalized ? utc : null;
}
