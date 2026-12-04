import { HttpFailure } from '../../shared/http/client';
export function isSchedulingCsrfFailure(error: unknown): error is HttpFailure {
  return error instanceof HttpFailure && ['CSRF_INVALID', 'CSRF_REJECTED'].includes(error.code);
}
/** Only a read (including read-only validation) establishes loss of discoverability. */
export function isSchedulingReadLoss(error: unknown): error is HttpFailure {
  return (
    error instanceof HttpFailure &&
    [403, 404].includes(error.status) &&
    !isSchedulingCsrfFailure(error)
  );
}
