import type { SessionView } from '../../shared/http/session-store';
import { HttpFailure } from '../../shared/http/client';

/** Navigation hints only. Every command still needs a server-computed allowedAction. */
export function resultsAccess(session: SessionView | null | undefined, seasonId: string) {
  const roles =
    session && !session.changeRequired
      ? (session.seasonRoles?.filter((r) => r.seasonId === seasonId) ?? [])
      : [];
  const officer = roles.some((r) => r.roleCode === 'RESULTS_OFFICER');
  const manager = roles.some((r) => r.roleCode === 'SEASON_MANAGER');
  const delegated =
    officer &&
    !!session?.preparationCapabilities?.delegated.some(
      (c) => c.seasonId === seasonId && c.actionCode === 'PREPARE_OFFICIAL_RESULT_CORRECTION',
    );
  return {
    canRead: officer || manager,
    canPrepare: officer,
    canPrepareCorrection: manager || delegated,
    canDecide: manager,
  };
}
export function isResultsReadLoss(error: unknown): error is HttpFailure {
  return (
    error instanceof HttpFailure &&
    [401, 403, 404].includes(error.status) &&
    !['CSRF_INVALID', 'CSRF_REJECTED'].includes(error.code)
  );
}
