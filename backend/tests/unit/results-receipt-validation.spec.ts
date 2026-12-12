import { randomUUID } from 'node:crypto';
import { CommandReceiptService } from '../../src/platform/command-receipt.service';
import type { TransactionContext } from '../../src/platform/transaction-context';

describe('Results receipt admission', () => {
  it('rejects a blank disposition before acquiring a receipt lock', async () => {
    const lockReceipt = jest.fn(() => {
      throw new Error('Receipt work started');
    });
    const targetId = randomUUID();
    const command = {
      accountId: randomUUID(),
      action: 'RESULT_ELIGIBILITY_REVIEW_DECIDED' as const,
      key: randomUUID(),
      targetId,
      payload: {
        seasonId: randomUUID(),
        submittedVersionId: targetId,
        expectedRevision: '1',
        contentDigest: 'a'.repeat(64),
        reviewedBasisDigest: 'b'.repeat(64),
        disposition: '   ',
      },
    };
    await expect(
      new CommandReceiptService().execute(
        { lockReceipt } as unknown as TransactionContext,
        command,
        async () => {
          throw new Error('Decision work started');
        },
        async (_ctx, outcome) => outcome,
      ),
    ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    expect(lockReceipt).not.toHaveBeenCalled();
  });
});
