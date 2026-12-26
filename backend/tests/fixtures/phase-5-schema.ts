import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';

/** Builds the declared selective snapshot at the SQL fixture seam, not through UC18. */
export async function confirmPhase5Report(db: PoolClient, versionId: string, decider: string) {
  const report = (await db.query('SELECT * FROM match_report_version WHERE id=$1', [versionId]))
    .rows[0];
  const basis = (
    await db.query('SELECT * FROM match_report_schedule_basis WHERE report_version_id=$1', [
      versionId,
    ])
  ).rows[0];
  const appearances = (
    await db.query(
      `SELECT a.id,a.player_id AS "playerId",a.club_id AS "clubId",a.registration_case_id AS "registrationCaseId",a.registration_version_id AS "registrationVersionId",a.shirt_number AS "shirtNumber",a.match_position_code AS "matchPositionCode",coalesce(a.recorded_name,p.full_name) AS name FROM appearance a JOIN player p ON p.id=a.player_id WHERE a.report_version_id=$1 ORDER BY a.id`,
      [versionId],
    )
  ).rows;
  const goals = (
    await db.query(
      `SELECT e.id,e.appearance_id AS "appearanceId",e.goal_type_id AS "typeId",t.code,t.name,t.is_own_goal AS "isOwnGoal",e.main_minute AS "mainMinute",e.added_minute AS "addedMinute" FROM goal_event e JOIN goal_type t ON t.id=e.goal_type_id WHERE e.report_version_id=$1 ORDER BY e.id`,
      [versionId],
    )
  ).rows;
  const cards = (
    await db.query(
      `SELECT e.id,e.appearance_id AS "appearanceId",e.card_type_id AS "typeId",t.code,t.name,t.meaning,e.main_minute AS "mainMinute",e.added_minute AS "addedMinute" FROM card_event e JOIN card_type t ON t.id=e.card_type_id WHERE e.report_version_id=$1 ORDER BY e.id`,
      [versionId],
    )
  ).rows;
  const allocation = (
    await db.query('SELECT official_snapshot FROM match_schedule_revision WHERE id=$1', [
      basis.reviewed_schedule_revision_id,
    ])
  ).rows[0].official_snapshot;
  const snapshot = {
    schemaVersion: 1,
    teams: { home: allocation.homeClub, away: allocation.awayClub },
    source: {
      reportVersionId: versionId,
      matchId: report.match_id,
      seasonId: report.season_id,
      regulationVersionId: report.regulation_version_id,
    },
    referee: {
      name: report.referee_name,
      reference: report.original_report_reference,
      signatureCheckedBy: report.signature_checked_by,
      signatureCheckedAt: report.signature_checked_at.toISOString(),
    },
    appearances,
    goals,
    cards,
    schedule: {
      reviewedScheduleRevisionId: basis.reviewed_schedule_revision_id,
      historicalScheduleRevisionId: basis.historical_schedule_revision_id,
      discrepancyReason: basis.discrepancy_reason,
      reconciliationRequested: basis.reconciliation_requested,
    },
  };
  await db.query(
    "UPDATE match_report_version SET state='CONFIRMED',submitted_at=coalesce(submitted_at,now()),decided_by=$1,decided_at=clock_timestamp(),official_snapshot=$2 WHERE id=$3",
    [decider, JSON.stringify(snapshot), versionId],
  );
  return snapshot;
}

/** Controlled relational fixture, not evidence of upstream workflow acceptance. */
export async function createPhase5SchemaSeason(
  db: PoolClient,
  actor: string,
  decider: string,
  label: string,
  scoring: {
    includeOwnGoal?: boolean;
    loadYear?: number;
    keeperCodes?: string[];
    winterWindow?: { opensAt: string; closesAt: string };
    winPoints?: number;
    lossPoints?: number;
    clubCount?: number;
    homeGrounds?: readonly string[];
    qualificationCount?: number;
    relegationCount?: number;
    fixtures?: readonly { home: number; away: number; round: number; slot?: string | null }[];
    registrationWindow?: { opensAt: string; closesAt: string };
    clubWindow?: { opensAt: string; closesAt: string };
  } = {},
) {
  const year = scoring.loadYear ?? 2026;
  if (!Number.isInteger(year) || year < 1900 || year > 2100)
    throw new Error('Invalid fixture year');
  const seasonId = randomUUID();
  const regulationCaseId = randomUUID();
  const regulationId = randomUUID();
  const scheduleCaseId = randomUUID();
  const scheduleId = randomUUID();
  if (scoring.homeGrounds && scoring.homeGrounds.length !== (scoring.clubCount ?? 2))
    throw new Error('Supply one home ground per club.');
  const sharedCode = 'GROUND_' + label;
  const stadiums = (scoring.homeGrounds ?? [sharedCode]).map((name, index) => ({
    id: randomUUID(),
    code: scoring.homeGrounds ? sharedCode + '_' + index : sharedCode,
    name,
  }));
  const homeGrounds = new Map<string, (typeof stadiums)[number]>();
  await db.query(
    `INSERT INTO season(id,code,name,competition_name,start_date,end_date)
     VALUES($1,$2,$2,'Schema fixture','${year}-08-01','${year + 1}-05-31')`,
    [seasonId, `P5_${label}`],
  );
  await db.query('INSERT INTO regulation_case(id,season_id) VALUES($1,$2)', [
    regulationCaseId,
    seasonId,
  ]);
  await db.query(
    `INSERT INTO regulation_version(id,season_id,case_id,version_number,prepared_by)
     VALUES($1,$2,$3,1,$4)`,
    [regulationId, seasonId, regulationCaseId, actor],
  );
  const goalType = randomUUID();
  const cardType = randomUUID();
  if (scoring.includeOwnGoal)
    await db.query(
      `INSERT INTO goal_type(id,regulation_version_id,code,name,is_own_goal,enabled) VALUES($1,$2,'C','Own goal',true,true)`,
      [randomUUID(), regulationId],
    );
  await db.query(
    `INSERT INTO goal_type(id,regulation_version_id,code,name,is_own_goal,enabled)
     VALUES($1,$2,'A','Ordinary goal',false,true)`,
    [goalType, regulationId],
  );
  await db.query(
    `INSERT INTO card_type(id,regulation_version_id,code,name,meaning,enabled)
     VALUES($1,$2,'Y','Yellow card','YELLOW',true)`,
    [cardType, regulationId],
  );
  await db.query(
    `INSERT INTO ranking_priority(regulation_version_id,position,criterion_code)
     VALUES($1,1,'POINTS'),($1,2,'GOAL_DIFFERENCE'),($1,3,'GOALS_FOR')`,
    [regulationId],
  );
  // Historical approved basis is a controlled fixture, not evidence of UC06.
  if (scoring.clubWindow)
    await db.query(
      "INSERT INTO registration_window(id,regulation_version_id,intake_kind,opens_at,closes_at) VALUES($1,$2,'CLUB_APPLICATION',$3,$4)",
      [randomUUID(), regulationId, scoring.clubWindow.opensAt, scoring.clubWindow.closesAt],
    );
  for (const window of [scoring.registrationWindow, scoring.winterWindow])
    if (window)
      await db.query(
        "INSERT INTO registration_window(id,regulation_version_id,intake_kind,opens_at,closes_at) VALUES($1,$2,'PLAYER_CHANGE',$3,$4)",
        [randomUUID(), regulationId, window.opensAt, window.closesAt],
      );
  await db.query(
    `UPDATE regulation_version SET state='EFFECTIVE',effective_mode='IMMEDIATE',
     submitted_at='${year}-07-19T00:00:00Z',approved_at='${year}-07-20T00:00:00Z',
     decided_at='${year}-07-20T00:00:00Z',decided_by=$2,active_from='${year}-08-01T00:00:00Z',
     squad_limit=25,non_homegrown_limit=17,homegrown_seasons=3,homegrown_months=36,
     homegrown_age_start=15,homegrown_age_end=21,u21_cutoff='${year - 21}-01-01',club_count=$5,
     format_code='DOUBLE_ROUND_ROBIN',legs=2,planned_minutes=120,preparation_minutes=30,
     release_minutes=30,win_points=$3,draw_points=1,loss_points=$4,
     qualification_count=$6,relegation_count=$7 WHERE id=$1`,
    [
      regulationId,
      decider,
      scoring.winPoints ?? 3,
      scoring.lossPoints ?? 0,
      Math.max(4, scoring.clubCount ?? 4),
      scoring.qualificationCount ?? 0,
      scoring.relegationCount ?? 1,
    ],
  );
  // A second approved historical catalog in the SAME season distinguishes
  // exact regulation context from a weaker season-only event check.
  const otherRegulationId = randomUUID();
  const otherGoalType = randomUUID();
  const otherCardType = randomUUID();
  await db.query(
    `INSERT INTO regulation_version(id,season_id,case_id,version_number,prepared_by)
     VALUES($1,$2,$3,2,$4)`,
    [otherRegulationId, seasonId, regulationCaseId, actor],
  );
  await db.query(
    `INSERT INTO goal_type(id,regulation_version_id,code,name,is_own_goal,enabled)
     VALUES($1,$2,'A','Other approved goal catalog',false,true)`,
    [otherGoalType, otherRegulationId],
  );
  await db.query(
    `INSERT INTO card_type(id,regulation_version_id,code,name,meaning,enabled)
     VALUES($1,$2,'Y','Other approved card catalog','YELLOW',true)`,
    [otherCardType, otherRegulationId],
  );
  await db.query(
    `UPDATE regulation_version SET state='SUPERSEDED',effective_mode='IMMEDIATE',
     submitted_at='${year}-07-01T00:00:00Z',approved_at='${year}-07-02T00:00:00Z',
     decided_at='${year}-07-02T00:00:00Z',decided_by=$2,
     active_from='${year}-07-02T00:00:00Z',active_until='${year}-08-01T00:00:00Z' WHERE id=$1`,
    [otherRegulationId, decider],
  );
  for (const stadium of stadiums)
    await db.query('INSERT INTO stadium(id,code,name) VALUES($1,$2,$3)', [
      stadium.id,
      stadium.code,
      stadium.name,
    ]);
  await db.query('INSERT INTO schedule_case(id,season_id) VALUES($1,$2)', [
    scheduleCaseId,
    seasonId,
  ]);
  await db.query(
    `INSERT INTO schedule_version(id,season_id,case_id,version_number,prepared_by,regulation_version_id)
     VALUES($1,$2,$3,1,$4,$5)`,
    [scheduleId, seasonId, scheduleCaseId, actor, regulationId],
  );
  const clubs = [];
  for (let index = 0; index < (scoring.clubCount ?? 2); index++) {
    const clubId = randomUUID();
    const ground = stadiums[scoring.homeGrounds ? index : 0];
    homeGrounds.set(clubId, ground);
    const stadiumId = ground.id;
    const applicationId = randomUUID();
    const applicationVersionId = randomUUID();
    const playerId: string = randomUUID();
    const registrationId: string = randomUUID();
    const registrationVersionId: string = randomUUID();
    const name = `Club ${label}${index}`;
    const abbreviation = `${label}${index}`;
    await db.query('INSERT INTO club(id,code,name,abbreviation) VALUES($1,$2,$3,$4)', [
      clubId,
      `P5_${label}${index}`,
      name,
      abbreviation,
    ]);
    await db.query('INSERT INTO club_application(id,season_id,club_id) VALUES($1,$2,$3)', [
      applicationId,
      seasonId,
      clubId,
    ]);
    await db.query(
      `INSERT INTO club_application_version(id,season_id,case_id,version_number,prepared_by,home_stadium_id)
       VALUES($1,$2,$3,1,$4,$5)`,
      [applicationVersionId, seasonId, applicationId, actor, stadiumId],
    );
    await db.query(
      `INSERT INTO schedule_version_participation_basis(id,season_id,schedule_version_id,club_id,
       club_application_id,approved_application_version_id,home_stadium_id)
       VALUES($1,$2,$3,$4,$5,$6,$7)`,
      [randomUUID(), seasonId, scheduleId, clubId, applicationId, applicationVersionId, stadiumId],
    );
    await db.query(
      `INSERT INTO player(id,code,full_name,birth_date,nationality_code,position_code)
       VALUES($1,$2,$2,'2000-01-01','ENG','GK')`,
      [playerId, scoring.keeperCodes?.[index] ?? `P5_${label}${index}`],
    );
    await db.query(
      'INSERT INTO player_registration(id,season_id,club_id,player_id) VALUES($1,$2,$3,$4)',
      [registrationId, seasonId, clubId, playerId],
    );
    if (!scoring.keeperCodes)
      await db.query(
        `INSERT INTO registration_version(id,season_id,case_id,version_number,prepared_by,state,
       shirt_number,playing_start,playing_end)
       VALUES($1,$2,$3,1,$4,'VALID',1,'${year}-08-01T00:00:00Z','${year + 1}-06-01T00:00:00Z')`,
        [registrationVersionId, seasonId, registrationId, actor],
      );
    clubs.push({
      clubId,
      applicationId,
      applicationVersionId,
      playerId,
      registrationId,
      registrationVersionId,
      name,
      abbreviation,
    });
  }
  const matches = [];
  const rounds = new Map<number, string>();
  for (const fixture of scoring.fixtures ?? [
    { home: 0, away: 1, round: 1 },
    { home: 1, away: 0, round: 2 },
  ]) {
    const number = fixture.round;
    const roundId = rounds.get(number) ?? randomUUID();
    rounds.set(number, roundId);
    const matchId = randomUUID();
    const itemId = randomUUID();
    const revisionId = randomUUID();
    const home = clubs[fixture.home];
    const away = clubs[fixture.away];
    await db.query(
      `INSERT INTO schedule_draft_item(id,season_id,schedule_version_id,round_number,
       home_club_id,away_club_id,scheduled_at,stadium_id)
       VALUES($1,$2,$3,$4,$5,$6,$8,$7)`,
      [
        itemId,
        seasonId,
        scheduleId,
        number,
        home.clubId,
        away.clubId,
        homeGrounds.get(home.clubId)!.id,
        fixture.slot ?? `${year}-08-20T10:00:00Z`,
      ],
    );
    matches.push({ roundId, matchId, itemId, revisionId, number, home, away, slot: fixture.slot });
  }
  await db.query(
    `UPDATE schedule_version SET state='PENDING',submitted_at='${year}-08-01T00:00:00Z' WHERE id=$1`,
    [scheduleId],
  );
  await db.query(
    `UPDATE schedule_version SET state='APPROVED',decided_at='${year}-08-02T00:00:00Z',decided_by=$1,
     official_snapshot=$2 WHERE id=$3`,
    [
      actor,
      JSON.stringify({
        schemaVersion: 1,
        source: { scheduleVersionId: scheduleId, regulationVersionId: regulationId },
        participationBasis: clubs.map((club) => ({
          club: { id: club.clubId, name: club.name, abbreviation: club.abbreviation },
          clubApplicationId: club.applicationId,
          approvedApplicationVersionId: club.applicationVersionId,
          homeStadiumId: homeGrounds.get(club.clubId)!.id,
        })),
        stadiums,
      }),
      scheduleId,
    ],
  );
  for (const match of matches) {
    await db.query(
      'INSERT INTO round(id,season_id,number) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',
      [match.roundId, seasonId, match.number],
    );
    await db.query(
      `INSERT INTO match(id,season_id,round_id,home_club_id,away_club_id,approved_draft_item_id,initial_version_id)
       VALUES($1,$2,$3,$4,$5,$6,$7)`,
      [
        match.matchId,
        seasonId,
        match.roundId,
        match.home.clubId,
        match.away.clubId,
        match.itemId,
        scheduleId,
      ],
    );
    await db.query(
      `INSERT INTO match_schedule_revision(id,season_id,match_id,number,scheduled_at,stadium_id,
       allocation_state,initial_version_id,official_snapshot,created_at)
       VALUES($1,$2,$3,1,$7,$4,$8,$5,$6,'${year}-08-02T00:00:00Z')`,
      [
        match.revisionId,
        seasonId,
        match.matchId,
        homeGrounds.get(match.home.clubId)!.id,
        scheduleId,
        JSON.stringify({
          schemaVersion: 1,
          source: { initialVersionId: scheduleId, approvedDraftItemId: match.itemId },
          homeClub: {
            id: match.home.clubId,
            name: match.home.name,
            abbreviation: match.home.abbreviation,
          },
          awayClub: {
            id: match.away.clubId,
            name: match.away.name,
            abbreviation: match.away.abbreviation,
          },
          stadium: homeGrounds.get(match.home.clubId)!,
        }),
        match.slot === undefined ? `${year}-08-20T10:00:00Z` : match.slot,
        match.slot === null ? 'RELEASED' : 'ALLOCATED',
      ],
    );
    await db.query('UPDATE match SET current_schedule_revision_id=$1 WHERE id=$2', [
      match.revisionId,
      match.matchId,
    ]);
  }
  return {
    seasonId,
    regulationId,
    otherRegulationId,
    goalType,
    cardType,
    otherGoalType,
    otherCardType,
    clubs,
    matches,
    scheduleId,
  };
}

export type Phase5SchemaSeason = Awaited<ReturnType<typeof createPhase5SchemaSeason>>;

export function phase5ReportFixtures(db: PoolClient, actor: string, a: Phase5SchemaSeason) {
  async function draft(f = a, match = f.matches[0]) {
    const caseId = randomUUID();
    const versionId = randomUUID();
    await db.query('INSERT INTO match_report_case(id,season_id,match_id) VALUES($1,$2,$3)', [
      caseId,
      f.seasonId,
      match.matchId,
    ]);
    await db.query(
      `INSERT INTO match_report_version(id,season_id,case_id,match_id,version_number,prepared_by)
       VALUES($1,$2,$3,$4,1,$5)`,
      [versionId, f.seasonId, caseId, match.matchId, actor],
    );
    return { caseId, versionId, matchId: match.matchId };
  }

  async function appearance(versionId: string, club = a.clubs[0], id: string = randomUUID()) {
    await db.query(
      `INSERT INTO appearance(id,report_version_id,player_id,club_id,registration_case_id,
       registration_version_id,shirt_number,match_position_code) VALUES($1,$2,$3,$4,$5,$6,1,'GK')`,
      [id, versionId, club.playerId, club.clubId, club.registrationId, club.registrationVersionId],
    );
    return id;
  }

  async function pending(submit = true, homeAppearanceId?: string) {
    const report = await draft();
    await db.query('UPDATE match_report_version SET regulation_version_id=$1 WHERE id=$2', [
      a.regulationId,
      report.versionId,
    ]);
    const appearanceId = await appearance(report.versionId, a.clubs[0], homeAppearanceId);
    await appearance(report.versionId, a.clubs[1]);
    const goalId = randomUUID();
    const cardId = randomUUID();
    await db.query(
      `INSERT INTO goal_event(id,report_version_id,appearance_id,goal_type_id,main_minute,added_minute)
       VALUES($1,$2,$3,$4,45,2)`,
      [goalId, report.versionId, appearanceId, a.goalType],
    );
    await db.query(
      `INSERT INTO card_event(id,report_version_id,appearance_id,card_type_id,main_minute,added_minute)
       VALUES($1,$2,$3,$4,90,1)`,
      [cardId, report.versionId, appearanceId, a.cardType],
    );
    await db.query(
      `INSERT INTO match_report_schedule_basis(report_version_id,match_id,reviewed_schedule_revision_id)
       VALUES($1,$2,$3)`,
      [report.versionId, report.matchId, a.matches[0].revisionId],
    );
    await db.query(
      `UPDATE match SET state='ENDED',actual_kickoff='2026-08-20T10:00:00Z',
       actual_end='2026-08-20T12:00:00Z',revision=revision+1 WHERE id=$1`,
      [report.matchId],
    );
    await db.query(
      `UPDATE match_report_version SET actual_kickoff='2026-08-20T10:00:00Z',
       actual_end='2026-08-20T12:00:00Z',regulation_version_id=$1,entered_home_score=$4,
       entered_away_score=$5,referee_name='Fixture referee',original_report_reference='BM3 fixture',
       signature_checked_by=$2,signature_checked_at=now() WHERE id=$3`,
      [
        a.regulationId,
        actor,
        report.versionId,
        a.matches[0].home.clubId === a.clubs[0].clubId ? 1 : 0,
        a.matches[0].away.clubId === a.clubs[0].clubId ? 1 : 0,
      ],
    );
    if (submit)
      await db.query(
        "UPDATE match_report_version SET state='PENDING',submitted_at=now() WHERE id=$1",
        [report.versionId],
      );
    return { ...report, appearanceId, goalId, cardId };
  }

  return { draft, appearance, pending };
}
