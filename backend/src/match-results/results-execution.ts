import {
  BusinessExecutionService,
  type BusinessExecutionScope,
  type BusinessReceiptIntent,
} from '../platform/business-execution';
import type { ReceiptCommand, ReceiptOutcome } from '../platform/command-receipt.service';
import type { TransactionContext } from '../platform/transaction-context';

/** Results commands share admission, final authority, receipts and bounded rollback retry.
 * Callers supply their full discovered lock plan and first-execution predicates.
 * Freeze the client intent before any lock wait; mutable latest state never rebases it.
 */
export class ResultsExecution {
  constructor(private readonly execution: BusinessExecutionService) {}

  execute(
    scope: BusinessExecutionScope,
    intent: BusinessReceiptIntent,
    work: (context: TransactionContext, command: ReceiptCommand) => Promise<ReceiptOutcome>,
    project: (
      context: TransactionContext,
      outcome: ReceiptOutcome,
    ) => Promise<ReceiptOutcome> = async (_context, outcome) => outcome,
  ): Promise<ReceiptOutcome> {
    if (
      !/^(MATCH_REPORT_|MATCH_ACTUAL_|OFFICIAL_RESULT_|MATCH_PROGRESSION_CORRECTION_|RESULT_ELIGIBILITY_REVIEW_)/.test(
        intent.action,
      )
    )
      throw new Error('A Results command action is required.');
    const frozen = Object.freeze({ ...intent, payload: Object.freeze({ ...intent.payload }) });
    if (
      !scope.locks.some(
        (lock) =>
          lock.kind === 'season' &&
          lock.mode === 'exclusive' &&
          lock.key === frozen.payload.seasonId,
      )
    )
      throw new Error('Results mutations require the exact exclusive Season lock.');
    const boundScope = {
      ...scope,
      principal: { ...scope.principal },
      locks: scope.locks.map((lock) => ({ ...lock })),
    };
    return this.execution.executeCritical(boundScope, frozen, work, project);
  }
}
