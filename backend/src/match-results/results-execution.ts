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
    const frozen = freezeResultsIntent(intent);
    return this.executeIntent(scope, async () => frozen, work, project);
  }

  executeIntent(
    scope: BusinessExecutionScope,
    buildIntent: (context: TransactionContext) => Promise<BusinessReceiptIntent>,
    work: (context: TransactionContext, command: ReceiptCommand) => Promise<ReceiptOutcome>,
    project: (
      context: TransactionContext,
      outcome: ReceiptOutcome,
    ) => Promise<ReceiptOutcome> = async (_context, outcome) => outcome,
  ): Promise<ReceiptOutcome> {
    const boundScope = {
      ...scope,
      principal: { ...scope.principal },
      locks: scope.locks.map((lock) => ({ ...lock })),
    };
    return this.execution.executeCritical(
      boundScope,
      async (context) => {
        const frozen = freezeResultsIntent(await buildIntent(context));
        context.assertLockCoverage([
          { kind: 'season', key: frozen.payload.seasonId, mode: 'exclusive' },
        ]);
        return frozen;
      },
      async (context, command) => {
        const outcome = await work(context, command);
        await context.recheckAuthority();
        return outcome;
      },
      project,
    );
  }
}

function freezeResultsIntent(intent: BusinessReceiptIntent): BusinessReceiptIntent {
  if (
    !/^(MATCH_REPORT_|MATCH_ACTUAL_|OFFICIAL_RESULT_|MATCH_PROGRESSION_CORRECTION_|RESULT_ELIGIBILITY_REVIEW_)/.test(
      intent.action,
    )
  )
    throw new Error('A Results command action is required.');
  return Object.freeze({ ...intent, payload: Object.freeze({ ...intent.payload }) });
}
