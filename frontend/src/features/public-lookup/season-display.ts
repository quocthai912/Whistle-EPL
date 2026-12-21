import { utcInstantToHcmInput } from '../../shared/hcm-time';
import { formatDisplayDate } from '../../shared/date-format';
import type { SeasonSummary } from './public-model';

export function loadedTime(value: string) {
  const local = utcInstantToHcmInput(value);
  return formatDisplayDate(local.slice(0, 10)) + ' ' + local.slice(11, 16);
}
export function seasonState(row: SeasonSummary, asOf: string) {
  if (row.state === 'CLOSED') return 'Đã đóng';
  return row.startDate > utcInstantToHcmInput(asOf).slice(0, 10)
    ? 'Đang mở · Sắp diễn ra'
    : 'Đang mở';
}
