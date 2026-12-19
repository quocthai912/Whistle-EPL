import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import type { DatabaseService } from '../../src/platform/database.service';
import { SeasonStatistics } from '../../src/statistics-reporting/season-statistics.service';
import {
  createPhase5SchemaSeason,
  phase5ReportFixtures,
  confirmPhase5Report,
} from './phase-5-schema';

/** Explicit D090 relational source fixture. Never used by startup or treated as UC18 evidence. */
export async function prepareStatisticsRead(
  sql: PoolClient,
  db: DatabaseService,
  actors: { officer: string; manager: string; admin: string },
  input: {
    clubs: readonly string[];
    matches: readonly {
      home: string;
      away: string;
      homeScore: number;
      awayScore: number;
      round?: number;
    }[];
    qualificationCount?: number;
    relegationCount?: number;
    profilesPerClub?: number;
    swapPlayersAfterFirstMatch?: boolean;
  },
) {
  const season = await createPhase5SchemaSeason(
    sql,
    actors.officer,
    actors.manager,
    randomUUID().slice(0, 6).toUpperCase(),
    {
      clubCount: input.clubs.length,
      qualificationCount: input.qualificationCount ?? 0,
      relegationCount: input.relegationCount ?? 1,
      fixtures: input.matches.map((m, i) => ({
        home: input.clubs.indexOf(m.home),
        away: input.clubs.indexOf(m.away),
        round: m.round ?? i + 1,
      })),
    },
  );
  let profileCount = season.clubs.length;
  for (const [i, club] of season.clubs.entries()) {
    await sql.query("UPDATE club_application_version SET state='APPROVED' WHERE id=$1", [
      club.applicationVersionId,
    ]);
    await sql.query('UPDATE club_application SET current_accepted_version_id=$1 WHERE id=$2', [
      club.applicationVersionId,
      club.applicationId,
    ]);
    if ((input.profilesPerClub ?? 1) > 1) {
      const created = await sql.query(
        "INSERT INTO player(id,code,full_name,birth_date,nationality_code,position_code) SELECT gen_random_uuid(),$1||'_'||n::text,$1||' player '||n::text,'2000-01-01','ENG','GK' FROM generate_series(2,$2::int) n",
        [`P${season.seasonId.slice(0, 8).toUpperCase()}_${i}`, input.profilesPerClub],
      );
      profileCount += created.rowCount ?? 0;
    }
  }
  const beforeTransfer = [...season.clubs],
    afterTransfer = [...season.clubs];
  if (input.swapPlayersAfterFirstMatch) {
    for (const [i, club] of season.clubs.entries()) {
      const oldVersion = randomUUID();
      await sql.query(
        "INSERT INTO registration_version(id,season_id,case_id,version_number,prepared_by,state,shirt_number,playing_start,playing_end) VALUES($1,$2,$3,2,$4,'VALID',1,'2026-08-01T00:00:00Z','2026-08-21T00:00:00Z')",
        [oldVersion, season.seasonId, club.registrationId, actors.officer],
      );
      beforeTransfer[i] = { ...club, registrationVersionId: oldVersion };
      const player = season.clubs[1 - i],
        registrationId = randomUUID(),
        versionId = randomUUID();
      await sql.query(
        'INSERT INTO player_registration(id,season_id,club_id,player_id) VALUES($1,$2,$3,$4)',
        [registrationId, season.seasonId, club.clubId, player.playerId],
      );
      await sql.query(
        "INSERT INTO registration_version(id,season_id,case_id,version_number,prepared_by,state,shirt_number,playing_start,playing_end) VALUES($1,$2,$3,1,$4,'VALID',1,'2026-08-21T00:00:00Z','2027-06-01T00:00:00Z')",
        [versionId, season.seasonId, registrationId, actors.officer],
      );
      await sql.query(
        'UPDATE player_registration SET current_validated_version_id=$1 WHERE id=$2',
        [versionId, registrationId],
      );
      afterTransfer[i] = {
        ...club,
        playerId: player.playerId,
        registrationId,
        registrationVersionId: versionId,
      };
    }
  }
  for (const [i, match] of season.matches.entries()) {
    const score = input.matches[i];
    const builder = phase5ReportFixtures(sql, actors.officer, { ...season, matches: [match] });
    const report = await builder.draft();
    const playingClubs = input.swapPlayersAfterFirstMatch
      ? i === 0
        ? beforeTransfer
        : afterTransfer
      : season.clubs;
    const home = await builder.appearance(
      report.versionId,
      playingClubs.find((c) => c.clubId === match.home.clubId)!,
    );
    const away = await builder.appearance(
      report.versionId,
      playingClubs.find((c) => c.clubId === match.away.clubId)!,
    );
    await sql.query(
      "UPDATE match SET state='ENDED',actual_kickoff='2026-08-20T10:00:00Z',actual_end='2026-08-20T12:00:00Z' WHERE id=$1",
      [match.matchId],
    );
    await sql.query(
      "UPDATE match_report_version SET actual_kickoff='2026-08-20T10:00:00Z',actual_end='2026-08-20T12:00:00Z',regulation_version_id=$1,entered_home_score=$2,entered_away_score=$3,referee_name='Synthetic referee',original_report_reference='D090 read fixture',signature_checked_by=$4,signature_checked_at=now() WHERE id=$5",
      [season.regulationId, score.homeScore, score.awayScore, actors.officer, report.versionId],
    );
    await sql.query(
      'INSERT INTO match_report_schedule_basis(report_version_id,match_id,reviewed_schedule_revision_id) VALUES($1,$2,$3)',
      [report.versionId, match.matchId, match.revisionId],
    );
    if (input.swapPlayersAfterFirstMatch) {
      const kickoff = new Date(Date.UTC(2026, 7, 20 + i, 10)),
        end = new Date(Date.UTC(2026, 7, 20 + i, 12));
      await sql.query('UPDATE match SET actual_kickoff=$1,actual_end=$2 WHERE id=$3', [
        kickoff,
        end,
        match.matchId,
      ]);
      await sql.query(
        'UPDATE match_report_version SET actual_kickoff=$1,actual_end=$2 WHERE id=$3',
        [kickoff, end, report.versionId],
      );
    }
    for (const [appearance, count] of [
      [home, score.homeScore],
      [away, score.awayScore],
    ] as const)
      for (let g = 0; g < count; g++)
        await sql.query(
          'INSERT INTO goal_event(id,report_version_id,appearance_id,goal_type_id,main_minute,added_minute) VALUES($1,$2,$3,$4,$5,0)',
          [randomUUID(), report.versionId, appearance, season.goalType, g + 1],
        );
    await sql.query(
      "UPDATE match_report_version SET state='PENDING',submitted_at=now() WHERE id=$1",
      [report.versionId],
    );
    await confirmPhase5Report(sql, report.versionId, actors.manager);
    await sql.query('UPDATE match SET official_report_version_id=$1 WHERE id=$2', [
      report.versionId,
      match.matchId,
    ]);
    if (i === 0)
      await sql.query(
        'INSERT INTO season_result_freeze(season_id,first_official_report_version_id,first_confirmed_at,ranking_regulation_version_id) SELECT season_id,id,decided_at,$1 FROM match_report_version WHERE id=$2',
        [season.regulationId, report.versionId],
      );
  }
  await db.client.seasonRoleAssignment.create({
    data: {
      accountId: actors.officer,
      seasonId: season.seasonId,
      roleCode: 'RESULTS_OFFICER',
      grantedBy: actors.admin,
      grantedAt: await db.now(),
    },
  });
  await prepareInitialStatistics(db, season.seasonId);
  return { ...season, profileCount };
}

/** Initialize only freshly seeded official sources, never as a side effect of a query. */
export async function prepareInitialStatistics(db: DatabaseService, seasonId: string) {
  await db.write(
    [{ kind: 'season', key: seasonId, mode: 'exclusive' }],
    async () => {},
    (c) => new SeasonStatistics().rebuildSeason(c, seasonId, 1n),
  );
}
