// Explicit D090 fixture entry point; never imported by application startup.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { tmpdir } = require('node:os');
const { URL } = require('node:url');
const verificationRoot = path.resolve(require.resolve('../package.json'), '../../.verification');

function admit() {
  const target = new URL(process.env.TEST_DATABASE_URL || '');
  assert.equal(process.env.NODE_ENV, 'test');
  assert.equal(process.env.PHASE5_RESET_ACK, 'RESET_ISOLATED_PHASE5_RESULTS');
  assert(['postgres:', 'postgresql:'].includes(target.protocol));
  assert(['localhost', '127.0.0.1'].includes(target.hostname));
  assert(target.port && !target.search && !target.hash);
  const recovery = process.env.PHASE5_CAMPAIGN === 'recovery';
  if (recovery) assert.match(target.pathname, /^\/whistle_test_phase5_restore[a-z0-9_]*$/);
  else assert.equal(target.pathname, '/whistle_test_phase5_results');
  if (process.env.DATABASE_URL) {
    const other = new URL(process.env.DATABASE_URL);
    assert(['postgres:', 'postgresql:'].includes(other.protocol));
    assert(
      !(
        decodeURIComponent(other.pathname) === target.pathname &&
        Number(other.port || '5432') === Number(target.port) &&
        ['localhost', '127.0.0.1', '[::1]'].includes(other.hostname)
      ),
    );
  }
  assert(['confirmation', 'correction', 'recovery'].includes(process.env.PHASE5_CAMPAIGN));
  assert.equal(process.env.MEDIA_STORAGE_PROFILE, 'local');
  const manifest = process.env.PHASE5_FIXTURE;
  assert(manifest && path.isAbsolute(manifest));
  const parent = fs.realpathSync(path.dirname(manifest));
  const normalize = (value) => (process.platform === 'win32' ? value.toLowerCase() : value);
  assert.equal(normalize(parent), normalize(path.resolve(path.dirname(manifest))));
  const within = (a, b) => {
    const relative = path.relative(normalize(a), normalize(b));
    return relative && !relative.startsWith('..') && !path.isAbsolute(relative);
  };
  assert([fs.realpathSync(tmpdir()), verificationRoot].some((root) => within(root, parent)));
  assert(!fs.existsSync(manifest));
  const media = fs.realpathSync(process.env.MEDIA_ROOT || '');
  assert.equal(normalize(media), normalize(path.resolve(process.env.MEDIA_ROOT)));
  assert(!fs.lstatSync(process.env.MEDIA_ROOT).isSymbolicLink());
  // .verification is also protected Windows transfer staging. T066 execution
  // separately requires the matching manifest/media copied into private Linux temp.
  assert([fs.realpathSync(tmpdir()), verificationRoot].some((root) => within(root, media)));
  assert(!within(media, manifest) && normalize(media) !== normalize(parent));
  return { manifest, target };
}

async function prepareRecovery(admitted) {
  const source = process.env.PHASE5_RECOVERY_SOURCE;
  assert(source && path.isAbsolute(source));
  const normalize = (value) => (process.platform === 'win32' ? value.toLowerCase() : value);
  assert.equal(normalize(fs.realpathSync(source)), normalize(path.resolve(source)));
  assert(!fs.lstatSync(source).isSymbolicLink());
  const sourceRelative = path.relative(path.dirname(admitted.manifest), source);
  assert(sourceRelative && !sourceRelative.startsWith('..') && !path.isAbsolute(sourceRelative));
  if (process.platform !== 'win32') assert.equal(fs.statSync(source).mode & 0o077, 0);
  const fixture = JSON.parse(fs.readFileSync(source, 'utf8'));
  assert.equal(fixture.evidenceKind, 'ISOLATED_PHASE5_RECOVERY');
  const { DatabaseService } = require('../dist/platform/database.service');
  const db = new DatabaseService(admitted.target.href);
  try {
    const match = await db.client.match.findUniqueOrThrow({ where: { id: fixture.matchId } });
    assert.equal(match.seasonId, fixture.seasonId);
    assert.equal(match.officialReportVersionId, fixture.reportVersionId);
    const manager = await db.client.account.findUniqueOrThrow({
      where: { id: fixture.managerLogin.id },
    });
    assert.equal(manager.username, fixture.managerLogin.username);
    assert(fixture.oldCookie);
    for (const model of [
      'seasonResultFreeze',
      'matchScheduleReconciliation',
      'resultEligibilityReviewCase',
      'seasonSummaryEligibilityHold',
    ])
      assert(
        (await db.client[model].count()) > 0,
        'Recovery requires actual workflow sources: ' + model,
      );
    const sharp = require('sharp');
    const { createHash } = require('node:crypto');
    const bytes = await sharp({
      create: { width: 32, height: 32, channels: 4, background: '#552cb6' },
    })
      .webp()
      .toBuffer();
    const id = randomUUID(),
      objectKey = id + '.webp';
    const checksum = createHash('sha256').update(bytes).digest('hex');
    fs.writeFileSync(path.join(process.env.MEDIA_ROOT, objectKey), bytes, {
      flag: 'wx',
      mode: 0o600,
    });
    await db.client.mediaAsset.create({
      data: {
        id,
        clubId: match.homeClubId,
        provider: 'LOCAL',
        objectKey,
        mimeType: 'image/webp',
        byteSize: bytes.length,
        width: 32,
        height: 32,
        checksum,
        storedBy: manager.id,
      },
    });
    fs.writeFileSync(
      admitted.manifest,
      JSON.stringify({ ...fixture, assetId: id, objectKey, checksum }),
      { flag: 'wx', mode: 0o600 },
    );
    console.log('PHASE5 protected recovery manifest prepared from actual workflow sources.');
  } finally {
    await db.close();
  }
}

async function decorate(tx, basis, campaign) {
  const { seasonId, regVersionId, accounts, matches } = basis;
  const regulationSettings = await tx.regulationVersion.findUniqueOrThrow({
    where: { id: regVersionId },
    select: {
      u21Cutoff: true,
      homegrownAgeStart: true,
      homegrownAgeEnd: true,
      homegrownSeasons: true,
      homegrownMonths: true,
      squadLimit: true,
      nonHomegrownLimit: true,
      clubCount: true,
      formatCode: true,
      legs: true,
      plannedMinutes: true,
      preparationMinutes: true,
      releaseMinutes: true,
      winPoints: true,
      drawPoints: true,
      lossPoints: true,
      qualificationCount: true,
      relegationCount: true,
    },
  });
  const receiptWindows = await tx.registrationWindow.findMany({
    where: { regulationVersionId: regVersionId },
    select: { intakeKind: true, opensAt: true, closesAt: true },
    orderBy: { opensAt: 'asc' },
  });
  await tx.seasonRoleAssignment.createMany({
    data: accounts.map((account) => ({
      accountId: account.id,
      seasonId,
      roleCode: 'RESULTS_OFFICER',
      grantedBy: accounts[0].id,
      grantedAt: new Date(),
    })),
  });
  const registrations = await tx.playerRegistration.findMany({
    where: { seasonId },
    include: {
      currentValidatedVersion: true,
      player: true,
    },
    orderBy: { player: { code: 'asc' } },
  });
  const goalkeeper = new Map();
  for (const registration of registrations)
    if (!goalkeeper.has(registration.clubId)) goalkeeper.set(registration.clubId, registration);
  const intents = [];
  for (let index = 0; index < matches.length; index++) {
    const match = matches[index],
      decider = index % 20,
      preparer = (decider + 1) % 20;
    const schedule = await tx.matchScheduleRevision.findFirstOrThrow({
      where: { matchId: match.id },
      orderBy: { number: 'desc' },
    });
    const kickoff = schedule.scheduledAt,
      end = new Date(kickoff.getTime() + 7200000);
    assert(
      end.getTime() < Date.now(),
      'Full-season fixture dates must be historical before the campaign.',
    );
    await tx.match.update({
      where: { id: match.id },
      data: { state: 'ENDED', actualKickoff: kickoff, actualEnd: end },
    });
    const reportCase = await tx.matchReportCase.create({ data: { seasonId, matchId: match.id } });
    const version = await tx.matchReportVersion.create({
      data: {
        seasonId,
        matchId: match.id,
        caseId: reportCase.id,
        versionNumber: 1,
        preparedBy: accounts[preparer].id,
        regulationVersionId: regVersionId,
        actualKickoff: kickoff,
        actualEnd: end,
        enteredHomeScore: 0,
        enteredAwayScore: 0,
        refereeName: 'Trọng tài D090',
        originalReportReference: `D090-${index + 1}`,
        signatureCheckedBy: accounts[preparer].id,
        signatureCheckedAt: end,
      },
    });
    const appearances = [];
    for (const clubId of [match.homeClubId, match.awayClubId]) {
      const registration = goalkeeper.get(clubId);
      const appearance = await tx.appearance.create({
        data: {
          reportVersionId: version.id,
          playerId: registration.playerId,
          clubId,
          registrationCaseId: registration.id,
          registrationVersionId: registration.currentValidatedVersionId,
          shirtNumber: registration.currentValidatedVersion.shirtNumber,
          matchPositionCode: 'GK',
          recordedName: registration.player.fullName,
        },
      });
      appearances.push({
        id: appearance.id,
        playerId: appearance.playerId,
        clubId,
        registrationCaseId: appearance.registrationCaseId,
        registrationVersionId: appearance.registrationVersionId,
        shirtNumber: appearance.shirtNumber,
        matchPositionCode: 'GK',
        name: registration.player.fullName,
      });
    }
    await tx.matchReportScheduleBasis.create({
      data: {
        reportVersionId: version.id,
        matchId: match.id,
        reviewedScheduleRevisionId: schedule.id,
      },
    });
    await tx.matchReportVersion.update({
      where: { id: version.id },
      data: { state: 'PENDING', submittedAt: end },
    });
    const official = campaign !== 'confirmation' || index < 80;
    if (official) {
      await tx.matchReportVersion.update({
        where: { id: version.id },
        data: {
          state: 'CONFIRMED',
          decidedBy: accounts[decider].id,
          decidedAt: end,
          officialSnapshot: {
            schemaVersion: 1,
            teams: {
              home: schedule.officialSnapshot.homeClub,
              away: schedule.officialSnapshot.awayClub,
            },
            source: {
              reportVersionId: version.id,
              matchId: match.id,
              seasonId,
              regulationVersionId: regVersionId,
            },
            referee: {
              name: version.refereeName,
              reference: version.originalReportReference,
              signatureCheckedBy: version.signatureCheckedBy,
              signatureCheckedAt: end.toISOString(),
            },
            appearances,
            goals: [],
            cards: [],
            schedule: {
              reviewedScheduleRevisionId: schedule.id,
              historicalScheduleRevisionId: null,
              discrepancyReason: null,
              reconciliationRequested: false,
            },
          },
        },
      });
      await tx.match.update({
        where: { id: match.id },
        data: { officialReportVersionId: version.id },
      });
      if (index === 0)
        await tx.seasonResultFreeze.create({
          data: {
            seasonId,
            firstOfficialReportVersionId: version.id,
            firstConfirmedAt: end,
            rankingRegulationVersionId: regVersionId,
          },
        });
    }
    intents.push({
      matchId: match.id,
      reportVersionId: version.id,
      decider,
      preparer,
      key: randomUUID(),
      expectedScore: [0, 0],
    });
  }
  return {
    campaign,
    intents,
    settings: {
      win: 3,
      draw: 1,
      loss: 0,
      Q: 4,
      R: 3,
      regulationVersionId: regVersionId,
      regulationSettings,
      receiptWindows,
      managedClubLogos: 20,
      playerPortraits: 'OPTIONAL_FALLBACK',
    },
    density: { appearancesPerMatch: 2, goalsPerMatch: 0, cardsPerMatch: 0 },
    expected: {
      finalClub: {
        played: 38,
        wins: 0,
        draws: 38,
        losses: 0,
        goalsFor: 0,
        goalsAgainst: 0,
        goalDifference: 0,
        points: '38',
      },
      goalkeeperCleanSheets: 38,
      personalGoals: 0,
      official: 380,
    },
  };
}

async function main() {
  let admitted;
  try {
    admitted = admit();
  } catch {
    throw new Error('PHASE5 fixture admission refused');
  }
  if (process.env.PHASE5_CAMPAIGN === 'recovery') return prepareRecovery(admitted);
  const campaign = process.env.PHASE5_CAMPAIGN;
  const seeds = await preparePair(admitted, { measured: campaign, warmup: campaign });
  const [measured, warmup] = seeds;
  const manifest = {
    ...measured,
    schemaVersion: 1,
    evidenceKind: 'ISOLATED_PHASE5_RESULTS',
    warmup,
    measured: {
      waves: 15,
      users: 20,
      offsetsSeconds: Array.from({ length: 15 }, (_, i) => i * 40),
      durationSeconds: 600,
      plannedValidIntents: 300,
      warmupSeconds: 60,
    },
    sourceOfficialReportVersionIds: measured.intents
      .filter((_, index) => campaign !== 'confirmation' || index < 80)
      .map((i) => i.reportVersionId),
  };
  const fd = fs.openSync(admitted.manifest, 'wx', 0o600);
  try {
    fs.writeFileSync(fd, JSON.stringify(manifest));
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  console.log(
    'PHASE5 isolated full-season and warm-up manifests prepared; credentials retained only in protected files.',
  );
}

async function preparePair(admitted, campaigns) {
  const { prepare } = require('./prepare-phase4-scheduling.cjs');
  const { DatabaseService } = require('../dist/platform/database.service');
  const { SeasonStatistics } = require('../dist/statistics-reporting/season-statistics.service');
  const measuredMedia = process.env.MEDIA_ROOT;
  const seeds = [];
  for (const namespace of ['measured', 'warmup']) {
    const filename = `${admitted.manifest}.${namespace}`;
    process.env.PHASE5_SEASON_FIXTURE = filename;
    process.env.MEDIA_ROOT = measuredMedia;
    await prepare({
      profile: 'results',
      namespace,
      existingSeasonId: seeds[0]?.seasonId,
      decorate: (tx, basis) => decorate(tx, basis, campaigns[namespace]),
    });
    const seed = JSON.parse(fs.readFileSync(filename, 'utf8'));
    const db = new DatabaseService(admitted.target.href);
    try {
      await db.write(
        [{ kind: 'season', key: seed.seasonId, mode: 'exclusive' }],
        async () => {},
        (context) => new SeasonStatistics().rebuildSeason(context, seed.seasonId, 1n),
      );
    } finally {
      await db.close();
    }
    seeds.push(seed);
  }
  return seeds;
}

// Never publish this mixed pair as a D105 campaign manifest.
async function prepareDemo() {
  const admitted = admit();
  assert.equal(process.env.PHASE5_CAMPAIGN, 'confirmation');
  return preparePair(admitted, { measured: 'confirmation', warmup: 'correction' });
}

module.exports = { admit, main, prepareDemo };
if (require.main === module)
  main().catch((error) => {
    console.error(
      error.message === 'PHASE5 fixture admission refused'
        ? error.message
        : 'PHASE5 fixture preparation failed; retain partial isolated artifacts for inspection, never reset during a campaign.',
    );
    process.exitCode = 1;
  });
