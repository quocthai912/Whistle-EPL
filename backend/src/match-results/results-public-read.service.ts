import { Injectable } from '@nestjs/common';
import type { PublicReadContext } from '../platform/public-read-execution';
import { invalidPublicSource } from '../public-queries/public-query.dto';
@Injectable()
export class ResultsPublicReadService {
  async official(context: PublicReadContext, seasonId: string, ids: string[]) {
    context.assertLockCoverage([{ kind: 'season', key: seasonId, mode: 'shared' }]);
    const matches = await context.db.match.findMany({
      where: { seasonId, id: { in: ids }, officialReportVersionId: { not: null } },
      select: {
        id: true,
        officialReportVersion: {
          select: {
            id: true,
            state: true,
            actualKickoff: true,
            actualEnd: true,
            enteredHomeScore: true,
            enteredAwayScore: true,
          },
        },
      },
    });
    return new Map(
      matches.map(({ id, officialReportVersion: r }) => {
        if (
          !r ||
          r.state !== 'CONFIRMED' ||
          !r.actualKickoff ||
          !r.actualEnd ||
          r.actualEnd <= r.actualKickoff ||
          r.enteredHomeScore === null ||
          r.enteredAwayScore === null ||
          r.enteredHomeScore < 0 ||
          r.enteredAwayScore < 0
        )
          invalidPublicSource();
        return [
          id,
          {
            pointer: r.id,
            result: {
              homeScore: r.enteredHomeScore,
              awayScore: r.enteredAwayScore,
              actualKickoff: r.actualKickoff.toISOString(),
              actualEnd: r.actualEnd.toISOString(),
            },
          },
        ] as const;
      }),
    );
  }
}
