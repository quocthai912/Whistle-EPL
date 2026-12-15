import { isISO8601 } from 'class-validator';
import { invalid } from '../identity-access/accounts.dto';

/** Reject impossible calendar dates and ambiguous offsets before saving a UTC instant. */
export function parseUtcInstant(value: string): Date {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?Z$/.test(value) ||
    !isISO8601(value, { strict: true, strictSeparator: true })
  )
    throw invalid();
  return new Date(value);
}
