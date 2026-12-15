const { randomUUID } = require('node:crypto');
const {
  closeSync,
  existsSync,
  fsyncSync,
  lstatSync,
  openSync,
  readdirSync,
  realpathSync,
  unlinkSync,
  writeFileSync,
} = require('node:fs');
const { tmpdir } = require('node:os');
const { dirname, isAbsolute, join, relative, resolve } = require('node:path');
const { URL } = require('node:url');
const sharp = require('sharp');
const { DatabaseService } = require('../dist/platform/database.service');
const {
  SecurityPrimitivesService,
} = require('../dist/identity-access/security-primitives.service');
const { LocalMediaStore, mediaChecksum } = require('../dist/media/local-media.store');
const {
  assessRegistrationEligibility,
} = require('../dist/registry-registration/registration-eligibility');
const { generateFixtures } = require('../dist/scheduling/fixture-generator');

const POSITIONS = ['GK', 'LB', 'CB', 'RB', 'CDM', 'CM', 'CAM', 'LW', 'LM', 'RW', 'RM', 'ST', 'CF'];
const TOTAL_CLUBS = 20;
const PLAYERS_PER_CLUB = 30;
const HOMEGROWN_PER_CLUB = 8;
const NON_HOMEGROWN_PER_CLUB = 17;
const TOTAL_PLAYERS = TOTAL_CLUBS * PLAYERS_PER_CLUB;
const TOTAL_ROUNDS = 38;
const TOTAL_FIXTURES = 380;
const TOTAL_CHANGE_REQUESTS = 25;

function normalizeFsPath(value) {
  return process.platform === 'win32' ? value.toLowerCase() : value;
}

function isPathWithin(parent, child) {
  const rel = relative(normalizeFsPath(parent), normalizeFsPath(child));
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

function normalizedDbIdentity(target) {
  return {
    host: ['localhost', '127.0.0.1', '[::1]'].includes(target.hostname.toLowerCase())
      ? 'loopback'
      : target.hostname.toLowerCase(),
    port: Number(target.port || '5432'),
    database: decodeURIComponent(target.pathname.slice(1)),
  };
}

function validateTargets(profile, existingSeasonId) {
  const url = new URL(process.env.TEST_DATABASE_URL || '');
  const operational = process.env.DATABASE_URL ? new URL(process.env.DATABASE_URL) : null;
  const sameTarget =
    operational &&
    JSON.stringify(normalizedDbIdentity(operational)) === JSON.stringify(normalizedDbIdentity(url));
  const destination =
    profile === 'results'
      ? process.env.PHASE5_SEASON_FIXTURE
      : process.env.PHASE4_SCHEDULING_FIXTURE;
  const mediaRoot = process.env.MEDIA_ROOT;
  const mediaProfile = process.env.MEDIA_STORAGE_PROFILE;

  if (
    process.env.NODE_ENV !== 'test' ||
    !['postgres:', 'postgresql:'].includes(url.protocol) ||
    !url.port ||
    !['localhost', '127.0.0.1'].includes(url.hostname) ||
    url.pathname !==
      (profile === 'results'
        ? '/whistle_test_phase5_results'
        : '/whistle_test_phase4_scheduling') ||
    url.search ||
    url.hash ||
    !destination ||
    !isAbsolute(destination) ||
    mediaProfile !== 'local' ||
    !mediaRoot ||
    !isAbsolute(mediaRoot) ||
    (operational &&
      (!['postgres:', 'postgresql:'].includes(operational.protocol) ||
        !operational.hostname ||
        !operational.port ||
        !operational.pathname.slice(1) ||
        operational.search ||
        operational.hash)) ||
    sameTarget
  ) {
    throw new Error(
      'Dedicated whistle_test_phase4_scheduling database, isolated local MEDIA_ROOT and protected output path are required.',
    );
  }

  const resolvedMedia = resolve(mediaRoot);
  const canonicalMedia = realpathSync(resolvedMedia);
  const mediaStat = lstatSync(resolvedMedia);
  const sameMedia = normalizeFsPath(canonicalMedia) === normalizeFsPath(resolvedMedia);
  const repoRoot = realpathSync(resolve(require.resolve('../package.json'), '../..'));
  const canonicalTmp = realpathSync(resolve(tmpdir()));
  const insideTmp = isPathWithin(canonicalTmp, canonicalMedia);
  const expectedVerification = join(repoRoot, '.verification');
  let allowedVerification = null;
  if (!insideTmp && existsSync(expectedVerification)) {
    const verStat = lstatSync(expectedVerification);
    if (verStat.isSymbolicLink() || !verStat.isDirectory()) {
      throw new Error('Redirected or symlinked .verification root is not allowed.');
    }
    const canonicalVer = realpathSync(expectedVerification);
    if (normalizeFsPath(canonicalVer) !== normalizeFsPath(expectedVerification)) {
      throw new Error('Redirected or symlinked .verification root is not allowed.');
    }
    allowedVerification = canonicalVer;
  }
  const mediaPosixLower = canonicalMedia.replace(/\\/g, '/').toLowerCase();
  if (
    !sameMedia ||
    !mediaStat.isDirectory() ||
    mediaStat.isSymbolicLink() ||
    mediaPosixLower.includes('/var/lib/whistle') ||
    (!insideTmp && (!allowedVerification || !isPathWithin(allowedVerification, canonicalMedia)))
  ) {
    throw new Error('MEDIA_ROOT must be a real isolated directory under temp or .verification.');
  }

  const existingMedia = readdirSync(resolvedMedia).filter(
    (name) => name.endsWith('.webp') || name.startsWith('.cleanup-'),
  );
  const warmup = profile === 'results' && existingSeasonId;
  if (warmup ? readdirSync(resolvedMedia).length !== TOTAL_CLUBS : existingMedia.length > 0) {
    throw new Error('Prepare only an empty isolated MEDIA_ROOT.');
  }

  return { url, destination, mediaRoot: resolvedMedia };
}

async function generateSyntheticLogoWebp(index) {
  const r = 30 + ((index * 41) % 190);
  const g = 45 + ((index * 59) % 180);
  const b = 60 + ((index * 73) % 170);
  const bytes = await sharp({
    create: { width: 128, height: 128, channels: 4, background: { r, g, b, alpha: 1 } },
  })
    .webp({ quality: 82 })
    .toBuffer();
  return { bytes, width: 128, height: 128, checksum: mediaChecksum(bytes) };
}

// Two isolated fixture adapters reuse the same full-season Registry/Scheduling basis.
async function prepare({
  profile = 'scheduling',
  namespace = '',
  existingSeasonId,
  decorate,
} = {}) {
  if (
    !['scheduling', 'results'].includes(profile) ||
    (profile === 'results' &&
      (!['measured', 'warmup'].includes(namespace) ||
        process.env.PHASE5_RESET_ACK !== 'RESET_ISOLATED_PHASE5_RESULTS'))
  )
    throw new Error('Explicit isolated fixture profile required.');
  const { url, destination, mediaRoot } = validateTargets(profile, existingSeasonId);
  const prefix = profile === 'results' ? `P5_${namespace.toUpperCase()}` : 'P4';
  const seasonCode = profile === 'results' ? `P5_${namespace.toUpperCase()}` : 'EPL-TEST-2026';
  const db = new DatabaseService(url.href);
  const storage = new LocalMediaStore(mediaRoot, 'local');
  const createdFiles = [];
  let reservation;
  let owned = false;
  let databaseCloseAttempted = false;
  let complete = false;
  let retainArtifacts = false;

  try {
    reservation = openSync(destination, 'wx', 0o600);
    owned = true;

    const [
      accountCount,
      seasonCount,
      clubCount,
      stadiumCount,
      playerCount,
      matchCount,
      mediaCount,
      positionCount,
      nationalityCount,
    ] = await Promise.all([
      db.client.account.count(),
      db.client.season.count(),
      db.client.club.count(),
      db.client.stadium.count(),
      db.client.player.count(),
      db.client.match.count(),
      db.client.mediaAsset.count(),
      db.client.position.count(),
      db.client.nationality.count(),
    ]);
    if (
      !existingSeasonId &&
      (accountCount ||
        seasonCount ||
        clubCount ||
        stadiumCount ||
        playerCount ||
        matchCount ||
        mediaCount)
    ) {
      throw new Error('Prepare only an empty dedicated Phase 4 scheduling database.');
    }
    if (
      existingSeasonId &&
      (profile !== 'results' ||
        namespace !== 'warmup' ||
        seasonCount !== 1 ||
        !(await db.client.season.findFirst({
          where: { id: existingSeasonId, code: 'P5_MEASURED' },
        })))
    )
      throw new Error('Warm-up requires exactly its previously prepared measured fixture.');
    if (existingSeasonId) {
      const applications = await db.client.clubApplication.findMany({
        where: { seasonId: existingSeasonId },
        select: { club: { select: { currentLogo: true } } },
      });
      const assets = applications.map((application) => application.club.currentLogo);
      const names = readdirSync(mediaRoot);
      if (
        assets.length !== TOTAL_CLUBS ||
        assets.some((asset) => !asset || asset.provider !== 'LOCAL' || asset.contentDeletedAt) ||
        new Set(assets.map((asset) => asset?.objectKey)).size !== TOTAL_CLUBS ||
        names.some((name) => !assets.some((asset) => asset.objectKey === name))
      )
        throw new Error('Warm-up requires its measured season managed logos.');
      for (const asset of assets)
        await storage.read(asset.objectKey, asset.byteSize, asset.checksum);
    }
    if (positionCount < 13 || nationalityCount < 253) {
      throw new Error('Approved reference catalogs must be migrated before seeding.');
    }

    const password = 'Synthetic phase4 scheduling ' + randomUUID();
    const passwordHash = await new SecurityPrimitivesService().hashPassword(password);
    const regApprovedAt = new Date('2026-06-01T08:00:00.000Z');
    const now = new Date('2026-08-10T10:00:00.000Z');
    const seasonId = randomUUID();
    const regCaseId = randomUUID();
    const regVersionId = randomUUID();
    const clubWindowId = randomUUID();
    const playerWindow1Id = randomUUID();
    const playerWindow2Id = randomUUID();

    const accounts = Array.from({ length: 20 }, (_, index) => ({
      id: randomUUID(),
      username:
        (profile === 'results' ? `p5.${namespace}.` : 'p4.load.') +
        String(index + 1).padStart(2, '0'),
      personnelCode: prefix + '_LD_' + String(index + 1).padStart(2, '0'),
      fullName: 'Nhân viên kiểm thử tải Lịch P4 ' + String(index + 1).padStart(2, '0'),
      passwordHash,
      mustChangePassword: false,
    }));

    const preparerId = accounts[0].id;
    const approverId = accounts[1].id;

    const clubs = Array.from({ length: TOTAL_CLUBS }, (_, index) => {
      const num = String(index + 1).padStart(2, '0');
      return {
        id: randomUUID(),
        code: `${prefix}_CLB_${num}`,
        name: index === 0 ? 'Câu lạc bộ Đà Nẵng Scale' : `Câu lạc bộ Ngoại hạng P4 ${num}`,
        abbreviation: index === 0 ? 'DN01' : `C${num}`,
      };
    });

    const stadiums = Array.from({ length: TOTAL_CLUBS }, (_, index) => {
      const num = String(index + 1).padStart(2, '0');
      return {
        id: randomUUID(),
        code: `${prefix}_STD_${num}`,
        name: index === 0 ? 'Sân vận động Hòa Xuân 01' : `Sân vận động Ngoại hạng P4 ${num}`,
        location: index === 0 ? 'Đà Nẵng' : `Thành phố ${num}`,
      };
    });

    // Generate 20 managed WebP club logos on LocalMediaStore (D090 authorized asset prerequisites).
    const logoAssets = [];
    for (let i = 0; i < TOTAL_CLUBS; i += 1) {
      const assetId = randomUUID();
      const objectKey = `${assetId}.webp`;
      const logo = await generateSyntheticLogoWebp(i);
      createdFiles.push(objectKey);
      await storage.put(objectKey, logo.bytes);
      logoAssets.push({
        id: assetId,
        clubId: clubs[i].id,
        provider: 'LOCAL',
        objectKey,
        mimeType: 'image/webp',
        byteSize: logo.bytes.length,
        width: logo.width,
        height: logo.height,
        checksum: logo.checksum,
        storedBy: preparerId,
        createdAt: now,
      });
    }

    // D090 full-season prerequisites: 600 players + 600 valid registrations (30/club).
    const players = [];
    for (let clubIdx = 0; clubIdx < TOTAL_CLUBS; clubIdx += 1) {
      for (let slot = 0; slot < PLAYERS_PER_CLUB; slot += 1) {
        const idx = clubIdx * PLAYERS_PER_CLUB + slot;
        const num = String(idx + 1).padStart(3, '0');
        const isHomegrown = slot < HOMEGROWN_PER_CLUB;
        const isNonHomegrown =
          slot >= HOMEGROWN_PER_CLUB && slot < HOMEGROWN_PER_CLUB + NON_HOMEGROWN_PER_CLUB;
        const isU21 = !isHomegrown && !isNonHomegrown;
        players.push({
          id: randomUUID(),
          code: `${prefix}_PLR_${num}`,
          fullName: idx === 0 ? 'Nguyễn Hoàng Đà Nẵng 001' : `Cầu thủ D090 P4 ${num}`,
          birthDate: isU21
            ? new Date('2006-04-20T00:00:00.000Z')
            : isHomegrown
              ? new Date('1999-05-10T00:00:00.000Z')
              : new Date('1998-03-15T00:00:00.000Z'),
          nationalityCode: isU21 ? 'VN' : isHomegrown ? 'ENG' : 'FR',
          positionCode: POSITIONS[slot % POSITIONS.length],
          clubIdx,
          slot,
          isHomegrown,
          isU21,
        });
      }
    }

    const generated = generateFixtures({
      clubCount: TOTAL_CLUBS,
      formatCode: 'DOUBLE_ROUND_ROBIN',
      legs: 2,
      clubs: clubs.map((c) => ({ id: c.id, code: c.code })),
    });
    if (generated.fixtures.length !== TOTAL_FIXTURES) {
      throw new Error('Unexpected fixture count from approved generator.');
    }

    const clubById = new Map(clubs.map((c) => [c.id, c]));
    const stadiumByClubId = new Map(clubs.map((c, idx) => [c.id, stadiums[idx]]));

    const scheduleCaseId = randomUUID();
    const scheduleVersionId = randomUUID();
    const rounds = Array.from({ length: TOTAL_ROUNDS }, (_, idx) => ({
      id: randomUUID(),
      seasonId,
      number: idx + 1,
      createdAt: now,
    }));
    const roundByNumber = new Map(rounds.map((r) => [r.number, r]));

    // Build 380 draft items, 380 official Matches, and 380 initial MatchScheduleRevisions.
    const draftItems = [];
    const matches = [];
    const matchRevisions = [];
    const baseKickoffMs = Date.UTC(2026, 7, 15, 13, 0, 0);

    for (let idx = 0; idx < generated.fixtures.length; idx += 1) {
      const fx = generated.fixtures[idx];
      const homeClub = clubById.get(fx.homeClubId);
      const awayClub = clubById.get(fx.awayClubId);
      const homeStadium = stadiumByClubId.get(fx.homeClubId);
      const slotInRound = idx % 10;
      const scheduledAt = new Date(
        baseKickoffMs +
          (fx.roundNumber - 1) * (profile === 'results' ? 2 : 7) * 86_400_000 +
          slotInRound * 4 * 3_600_000,
      );
      const draftItemId = randomUUID();
      const matchId = randomUUID();
      const revId = randomUUID();
      draftItems.push({
        id: draftItemId,
        seasonId,
        scheduleVersionId,
        roundNumber: fx.roundNumber,
        homeClubId: fx.homeClubId,
        awayClubId: fx.awayClubId,
        scheduledAt,
        stadiumId: homeStadium.id,
        createdAt: now,
      });
      matches.push({
        id: matchId,
        seasonId,
        roundId: roundByNumber.get(fx.roundNumber).id,
        homeClubId: fx.homeClubId,
        awayClubId: fx.awayClubId,
        approvedDraftItemId: draftItemId,
        initialVersionId: scheduleVersionId,
        state: 'NOT_STARTED',
        currentScheduleRevisionId: null,
        revision: 1n,
        createdAt: now,
        updatedAt: now,
        _initialRevId: revId,
        _roundNumber: fx.roundNumber,
        _scheduledAt: scheduledAt,
        _stadium: homeStadium,
        _homeClub: homeClub,
        _awayClub: awayClub,
      });
      matchRevisions.push({
        id: revId,
        seasonId,
        matchId,
        number: 1,
        scheduledAt,
        stadiumId: homeStadium.id,
        allocationState: 'ALLOCATED',
        initialVersionId: scheduleVersionId,
        changeVersionId: null,
        officialSnapshot: {
          schemaVersion: 1,
          source: { initialVersionId: scheduleVersionId, approvedDraftItemId: draftItemId },
          homeClub: {
            id: homeClub.id,
            name: homeClub.name,
            abbreviation: homeClub.abbreviation,
          },
          awayClub: {
            id: awayClub.id,
            name: awayClub.name,
            abbreviation: awayClub.abbreviation,
          },
          stadium: {
            id: homeStadium.id,
            code: homeStadium.code,
            name: homeStadium.name,
          },
        },
        createdAt: now,
      });
    }

    // Build 25 ScheduleChangeCases (for >20 pagination: 20 on page 1 + 5 on page 2).
    // Request 0 is APPROVED (ALLOCATE -> match[0] revision 2); Requests 1..24 are PENDING_APPROVAL/DRAFT.
    const changeCases = [];
    const changeVersions = [];
    const changeItems = [];
    const extraRevisions = [];
    for (let i = 0; i < TOTAL_CHANGE_REQUESTS; i += 1) {
      const m = matches[i];
      const caseId = randomUUID();
      const versionId = randomUUID();
      const isApproved = i === 0;
      const createdAt = new Date(now.getTime() + (i + 1) * 60_000);
      const proposedAt = new Date(m._scheduledAt.getTime() + 2 * 3_600_000);
      const proposedStadium = i === 0 ? stadiums[1] : m._stadium;

      changeCases.push({
        id: caseId,
        seasonId,
        currentDraftVersionId: null,
        currentAcceptedVersionId: null,
        revision: isApproved ? 3n : 2n,
        createdAt,
        updatedAt: createdAt,
        _versionId: versionId,
        _isApproved: isApproved,
      });
      changeVersions.push({
        id: versionId,
        seasonId,
        caseId,
        versionNumber: 1,
        preparedBy: preparerId,
        revision: isApproved ? 2n : 1n,
        state: isApproved ? 'APPROVED' : 'PENDING',
        submittedAt: createdAt,
        decidedAt: isApproved ? createdAt : null,
        decidedBy: isApproved ? approverId : null,
        decisionReason: isApproved ? 'Phê duyệt điều chỉnh kiểm thử tải T037.' : null,
        action: 'ALLOCATE',
        reason: `Đề xuất điều chỉnh lịch kiểm thử tải #${String(i + 1).padStart(2, '0')}`,
        supportingBasis: 'Công văn kiểm thử tải D090.',
        createdAt,
      });
      const changeItemId = randomUUID();
      changeItems.push({
        id: changeItemId,
        seasonId,
        changeVersionId: versionId,
        matchId: m.id,
        expectedScheduleRevisionId: m._initialRevId,
        expectedMatchRevision: 1n,
        proposedAt,
        proposedStadiumId: proposedStadium.id,
        createdAt,
      });
      if (isApproved) {
        const rev2Id = randomUUID();
        m._currentRevId = rev2Id;
        m._scheduledAt = proposedAt;
        m._stadium = proposedStadium;
        extraRevisions.push({
          id: rev2Id,
          seasonId,
          matchId: m.id,
          number: 2,
          scheduledAt: proposedAt,
          stadiumId: proposedStadium.id,
          allocationState: 'ALLOCATED',
          initialVersionId: null,
          changeVersionId: versionId,
          officialSnapshot: {
            schemaVersion: 1,
            source: {
              initialVersionId: m.initialVersionId,
              approvedDraftItemId: m.approvedDraftItemId,
              changeVersionId: versionId,
            },
            homeClub: {
              id: m._homeClub.id,
              name: m._homeClub.name,
              abbreviation: m._homeClub.abbreviation,
            },
            awayClub: {
              id: m._awayClub.id,
              name: m._awayClub.name,
              abbreviation: m._awayClub.abbreviation,
            },
            stadium: {
              id: proposedStadium.id,
              code: proposedStadium.code,
              name: proposedStadium.name,
            },
          },
          createdAt,
        });
      }
    }

    let manifestPrepared = false;
    try {
      await db.client.$transaction(
        async (tx) => {
          await tx.account.createMany({ data: accounts });
          await tx.season.create({
            data: {
              id: seasonId,
              code: seasonCode,
              name: 'Giải Ngoại hạng Kiểm thử Quy mô Lịch 2026',
              competitionName: 'English Premier League (Test)',
              startDate: new Date('2026-08-01T00:00:00.000Z'),
              endDate: new Date('2027-05-31T00:00:00.000Z'),
              state: 'OPEN',
            },
          });
          await tx.seasonRoleAssignment.createMany({
            data: accounts.flatMap((acc) => [
              {
                accountId: acc.id,
                seasonId,
                roleCode: 'SCHEDULING_OFFICER',
                grantedBy: preparerId,
                grantedAt: now,
              },
              {
                accountId: acc.id,
                seasonId,
                roleCode: 'SEASON_MANAGER',
                grantedBy: preparerId,
                grantedAt: now,
              },
            ]),
          });
          await tx.regulationCase.create({
            data: {
              id: regCaseId,
              seasonId,
              revision: 2n,
              createdAt: regApprovedAt,
              updatedAt: regApprovedAt,
            },
          });
          await tx.regulationVersion.create({
            data: {
              id: regVersionId,
              seasonId,
              caseId: regCaseId,
              versionNumber: 1,
              preparedBy: preparerId,
              state: 'DRAFT',
              effectiveMode: 'IMMEDIATE',
              squadLimit: 25,
              nonHomegrownLimit: 17,
              homegrownSeasons: 3,
              homegrownMonths: 36,
              homegrownAgeStart: 15,
              homegrownAgeEnd: 21,
              u21Cutoff: new Date('2005-01-01T00:00:00.000Z'),
              clubCount: TOTAL_CLUBS,
              formatCode: 'DOUBLE_ROUND_ROBIN',
              legs: 2,
              plannedMinutes: 120,
              preparationMinutes: 30,
              releaseMinutes: 30,
              winPoints: 3,
              drawPoints: 1,
              lossPoints: 0,
              qualificationCount: 4,
              relegationCount: 3,
              createdAt: regApprovedAt,
            },
          });
          await tx.registrationWindow.createMany({
            data: [
              {
                id: clubWindowId,
                regulationVersionId: regVersionId,
                intakeKind: 'CLUB_APPLICATION',
                opensAt: new Date('2026-05-31T17:00:00.000Z'),
                closesAt: new Date('2026-07-31T17:00:00.000Z'),
              },
              {
                id: playerWindow1Id,
                regulationVersionId: regVersionId,
                intakeKind: 'PLAYER_CHANGE',
                opensAt: new Date('2026-05-31T17:00:00.000Z'),
                closesAt: new Date('2026-08-31T17:00:00.000Z'),
              },
              {
                id: playerWindow2Id,
                regulationVersionId: regVersionId,
                intakeKind: 'PLAYER_CHANGE',
                opensAt: new Date('2026-12-31T17:00:00.000Z'),
                closesAt: new Date('2027-01-31T17:00:00.000Z'),
              },
            ],
          });
          await tx.rankingPriority.createMany({
            data: [
              { versionId: regVersionId, position: 1, criterionCode: 'POINTS' },
              { versionId: regVersionId, position: 2, criterionCode: 'GOAL_DIFFERENCE' },
              { versionId: regVersionId, position: 3, criterionCode: 'GOALS_FOR' },
            ],
          });
          await tx.goalType.createMany({
            data: [
              {
                regulationVersionId: regVersionId,
                code: 'NORMAL',
                name: 'Bàn thắng',
                isOwnGoal: false,
                enabled: true,
              },
              {
                regulationVersionId: regVersionId,
                code: 'OWN',
                name: 'Phản lưới',
                isOwnGoal: true,
                enabled: true,
              },
            ],
          });
          await tx.cardType.createMany({
            data: [
              {
                regulationVersionId: regVersionId,
                code: 'Y',
                name: 'Thẻ vàng',
                meaning: 'YELLOW',
                enabled: true,
              },
              {
                regulationVersionId: regVersionId,
                code: 'R',
                name: 'Thẻ đỏ',
                meaning: 'RED',
                enabled: true,
              },
            ],
          });
          await tx.regulationVersion.update({
            where: { id: regVersionId },
            data: {
              state: 'EFFECTIVE',
              submittedAt: regApprovedAt,
              approvedAt: regApprovedAt,
              decidedAt: regApprovedAt,
              decidedBy: approverId,
              decisionReason: 'Quy định kiểm thử D090/D097 cô lập PHASE 4.',
              activeFrom: regApprovedAt,
              activationProcessedAt: regApprovedAt,
            },
          });
          await tx.season.update({
            where: { id: seasonId },
            data: { currentRegulationVersionId: regVersionId, updatedAt: now },
          });

          await tx.club.createMany({ data: clubs });
          await tx.stadium.createMany({ data: stadiums });
          await tx.mediaAsset.createMany({ data: logoAssets });
          for (const asset of logoAssets) {
            await tx.club.update({
              where: { id: asset.clubId },
              data: { currentLogoId: asset.id },
            });
          }

          await tx.player.createMany({
            data: players.map((p) => ({
              id: p.id,
              code: p.code,
              fullName: p.fullName,
              birthDate: p.birthDate,
              nationalityCode: p.nationalityCode,
              positionCode: p.positionCode,
              createdAt: now,
              updatedAt: now,
            })),
          });

          // 20 approved BM1 club applications
          const bm1ReceivedAt = new Date('2026-06-15T08:00:00.000Z');
          const clubApps = clubs.map((club, idx) => ({
            caseId: randomUUID(),
            versionId: randomUUID(),
            clubId: club.id,
            club,
            stadium: stadiums[idx],
            homeStadiumId: stadiums[idx].id,
            clubPlayers: players.filter((p) => p.clubIdx === idx),
          }));
          await tx.clubApplication.createMany({
            data: clubApps.map((a) => ({
              id: a.caseId,
              seasonId,
              clubId: a.clubId,
              revision: 2n,
              createdAt: bm1ReceivedAt,
              updatedAt: bm1ReceivedAt,
            })),
          });
          await tx.clubApplicationVersion.createMany({
            data: clubApps.map((a, idx) => ({
              id: a.versionId,
              seasonId,
              caseId: a.caseId,
              versionNumber: 1,
              versionKind: 'INITIAL',
              preparedBy: preparerId,
              state: 'DRAFT',
              homeStadiumId: a.homeStadiumId,
              coachName: `Huấn luyện viên ${String(idx + 1).padStart(2, '0')}`,
              representativeName: `Đại diện CLB ${String(idx + 1).padStart(2, '0')}`,
              representativePhone: '0901234567',
              contactAddress: `Số ${idx + 1} Đường Ngoại Hạng`,
              createdAt: bm1ReceivedAt,
            })),
          });
          await tx.proposedPlayerItem.createMany({
            data: clubApps.flatMap((a) =>
              a.clubPlayers.map((player, orderIndex) => ({
                id: randomUUID(),
                applicationVersionId: a.versionId,
                playerId: player.id,
                positionOrder: orderIndex + 1,
                shirtNumber: player.slot + 1,
              })),
            ),
          });
          for (const [idx, a] of clubApps.entries()) {
            const coachName = `Huấn luyện viên ${String(idx + 1).padStart(2, '0')}`;
            await tx.clubApplicationVersion.update({
              where: { id: a.versionId },
              data: {
                state: 'APPROVED',
                receivedAt: bm1ReceivedAt,
                submittedAt: bm1ReceivedAt,
                decidedAt: now,
                decidedBy: approverId,
                decisionReason: 'Phê duyệt hồ sơ tham dự D090.',
                receiptRegulationVersionId: regVersionId,
                receiptTimingStatus: 'ON_TIME',
                receiptWindowId: clubWindowId,
                approvalRegulationVersionId: regVersionId,
                officialSnapshot: {
                  club: { code: a.club.code, name: a.club.name },
                  homeStadium: { code: a.stadium.code, name: a.stadium.name },
                  coachName,
                  proposedPlayerCount: PLAYERS_PER_CLUB,
                },
              },
            });
            await tx.clubApplication.update({
              where: { id: a.caseId },
              data: { currentAcceptedVersionId: a.versionId },
            });
          }

          // 600 valid seasonal player registrations (D090 prerequisite), verified by production evaluator.
          const regulationBasis = {
            id: regVersionId,
            seasonId,
            squadLimit: 25,
            nonHomegrownLimit: 17,
            homegrownSeasons: 3,
            homegrownMonths: 36,
            homegrownAgeStart: 15,
            homegrownAgeEnd: 21,
            u21CutoffIso: '2005-01-01',
          };
          const appByClubId = new Map(clubApps.map((a) => [a.clubId, a]));
          const intervalsByClubId = new Map(clubs.map((c) => [c.id, []]));
          const registrations = players.map((p) => {
            const clubId = clubs[p.clubIdx].id;
            const app = appByClubId.get(clubId);
            const caseId = randomUUID();
            const versionId = randomUUID();
            const shirtNumber = p.slot + 1;
            const nonHomegrownOptIn = !p.isHomegrown && !p.isU21;
            const homegrownEvidence = p.isHomegrown
              ? {
                  evidenceBranch: 'SEASONS',
                  qualifyingValue: 3,
                  evidenceSummary:
                    'Đào tạo đủ 3 mùa giải trong độ tuổi 15–21 tại CLB trực thuộc hiệp hội (D090 tổng hợp).',
                  evidenceReference: `D090-HG-${p.code}`,
                  verifiedBy: approverId,
                  verifiedAt: now,
                  verifiedRegulationVersionId: regVersionId,
                  affiliatedAssociationBasis: true,
                }
              : null;
            const clubIntervals = intervalsByClubId.get(clubId);
            const assessment = assessRegistrationEligibility({
              mode: 'CONFIRMATION',
              seasonId,
              clubId,
              playerId: p.id,
              regulation: regulationBasis,
              clubParticipation: {
                clubExists: true,
                hasApprovedApplication: true,
                acceptedApplicationVersionId: app.versionId,
                clubDiscontinued: false,
              },
              receipt: {
                receivedAt: now,
                receiptTimingStatus: 'ON_TIME',
                receiptRegulationVersionId: regVersionId,
                receiptWindowId: playerWindow1Id,
                approvedExceptionVersionId: null,
              },
              player: {
                id: p.id,
                birthDateIso: p.birthDate.toISOString().slice(0, 10),
              },
              candidate: {
                registrationId: caseId,
                shirtNumber,
                playingStart: now,
                playingEnd: null,
                nonHomegrownOptIn,
                homegrownEvidence,
              },
              existingPlayerIntervals: [],
              existingClubSeasonIntervals: clubIntervals,
            });
            if (
              !assessment.eligibleForConfirmation ||
              assessment.u21Finding !== p.isU21 ||
              (p.isHomegrown && assessment.homegrownFinding !== true) ||
              (nonHomegrownOptIn && assessment.homegrownFinding !== false)
            ) {
              throw new Error(`D090 registration eligibility verification failed for ${p.code}.`);
            }
            clubIntervals.push({
              registrationId: caseId,
              playerId: p.id,
              clubId,
              seasonId,
              shirtNumber,
              playingStart: now,
              playingEnd: null,
              u21Finding: assessment.u21Finding,
              homegrownFinding: assessment.homegrownFinding,
              nonHomegrownOptIn,
              playingDisposition: 'ACTIVE',
            });
            return {
              caseId,
              versionId,
              clubId,
              playerId: p.id,
              shirtNumber,
              u21Finding: assessment.u21Finding,
              homegrownFinding: assessment.homegrownFinding,
              nonHomegrownOptIn,
              homegrownEvidence,
            };
          });
          await tx.playerRegistration.createMany({
            data: registrations.map((r) => ({
              id: r.caseId,
              seasonId,
              clubId: r.clubId,
              playerId: r.playerId,
              revision: 2n,
              createdAt: now,
              updatedAt: now,
            })),
          });
          await tx.registrationVersion.createMany({
            data: registrations.map((r) => ({
              id: r.versionId,
              seasonId,
              caseId: r.caseId,
              versionNumber: 1,
              preparedBy: preparerId,
              state: 'VALID',
              receivedAt: now,
              decidedAt: now,
              decidedBy: preparerId,
              decisionReason: 'Xác nhận đăng ký D090.',
              shirtNumber: r.shirtNumber,
              playingStart: now,
              playingEnd: null,
              u21Finding: r.u21Finding,
              homegrownFinding: r.homegrownFinding,
              nonHomegrownOptIn: r.nonHomegrownOptIn,
              evidenceBranch: r.homegrownEvidence?.evidenceBranch ?? null,
              qualifyingValue: r.homegrownEvidence?.qualifyingValue ?? null,
              evidenceSummary: r.homegrownEvidence?.evidenceSummary ?? null,
              evidenceReference: r.homegrownEvidence?.evidenceReference ?? null,
              affiliatedAssociationBasis: r.homegrownEvidence?.affiliatedAssociationBasis ?? null,
              verifiedBy: r.homegrownEvidence?.verifiedBy ?? null,
              verifiedAt: r.homegrownEvidence?.verifiedAt ?? null,
              receiptRegulationVersionId: regVersionId,
              receiptTimingStatus: 'ON_TIME',
              receiptWindowId: playerWindow1Id,
              decisionRegulationVersionId: regVersionId,
              playingDisposition: 'ACTIVE',
              createdAt: now,
            })),
          });
          for (const r of registrations) {
            await tx.playerRegistration.update({
              where: { id: r.caseId },
              data: { currentValidatedVersionId: r.versionId },
            });
          }

          // Approved initial ScheduleCase, ScheduleVersion, ParticipationBasis, 38 Rounds, 380 DraftItems
          await tx.scheduleCase.create({
            data: { id: scheduleCaseId, seasonId, revision: 2n, createdAt: now, updatedAt: now },
          });
          await tx.scheduleVersion.create({
            data: {
              id: scheduleVersionId,
              seasonId,
              caseId: scheduleCaseId,
              versionNumber: 1,
              preparedBy: preparerId,
              revision: 1n,
              state: 'DRAFT',
              regulationVersionId: regVersionId,
              algorithmVersion: 'CIRCLE_V1',
              inputOrderSnapshot: generated.inputOrder,
              createdAt: now,
            },
          });
          await tx.scheduleVersionParticipationBasis.createMany({
            data: clubApps.map((a) => ({
              seasonId,
              scheduleVersionId,
              clubId: a.clubId,
              clubApplicationId: a.caseId,
              approvedApplicationVersionId: a.versionId,
              homeStadiumId: a.homeStadiumId,
              createdAt: now,
            })),
          });
          await tx.scheduleDraftItem.createMany({ data: draftItems });
          await tx.scheduleVersion.update({
            where: { id: scheduleVersionId },
            data: {
              state: 'APPROVED',
              revision: 2n,
              submittedAt: now,
              decidedAt: now,
              decidedBy: approverId,
              decisionReason: 'Phê duyệt lịch thi đấu chính thức D090.',
              officialSnapshot: {
                schemaVersion: 1,
                source: { scheduleVersionId, regulationVersionId: regVersionId },
                participationBasis: clubApps.map((a) => ({
                  club: {
                    id: a.club.id,
                    name: a.club.name,
                    abbreviation: a.club.abbreviation,
                  },
                  clubApplicationId: a.caseId,
                  approvedApplicationVersionId: a.versionId,
                  homeStadiumId: a.homeStadiumId,
                })),
                stadiums: stadiums.map((s) => ({
                  id: s.id,
                  code: s.code,
                  name: s.name,
                })),
              },
            },
          });
          await tx.scheduleCase.update({
            where: { id: scheduleCaseId },
            data: { currentApprovedVersionId: scheduleVersionId },
          });

          await tx.round.createMany({ data: rounds });
          await tx.match.createMany({
            data: matches.map((m) => ({
              id: m.id,
              seasonId: m.seasonId,
              roundId: m.roundId,
              homeClubId: m.homeClubId,
              awayClubId: m.awayClubId,
              approvedDraftItemId: m.approvedDraftItemId,
              initialVersionId: m.initialVersionId,
              state: m.state,
              currentScheduleRevisionId: null,
              revision: m.revision,
              createdAt: m.createdAt,
              updatedAt: m.updatedAt,
            })),
          });
          await tx.matchScheduleRevision.createMany({ data: matchRevisions });
          for (const m of matches) {
            await tx.match.update({
              where: { id: m.id },
              data: { currentScheduleRevisionId: m._initialRevId },
            });
          }

          // 25 ScheduleChangeCases + Versions + Items + revision 2 for approved case[0]
          await tx.scheduleChangeCase.createMany({
            data: changeCases.map((c) => ({
              id: c.id,
              seasonId: c.seasonId,
              revision: c.revision,
              createdAt: c.createdAt,
              updatedAt: c.updatedAt,
            })),
          });
          await tx.scheduleChangeVersion.createMany({
            data: changeVersions.map((v) => ({
              id: v.id,
              seasonId: v.seasonId,
              caseId: v.caseId,
              versionNumber: v.versionNumber,
              preparedBy: v.preparedBy,
              revision: 1n,
              state: 'DRAFT',
              action: v.action,
              reason: v.reason,
              supportingBasis: v.supportingBasis,
              createdAt: v.createdAt,
            })),
          });
          await tx.scheduleChangeItem.createMany({ data: changeItems });
          for (const v of changeVersions) {
            await tx.scheduleChangeVersion.update({
              where: { id: v.id },
              data: {
                state: v.state,
                revision: v.revision,
                submittedAt: v.submittedAt,
                decidedAt: v.decidedAt,
                decidedBy: v.decidedBy,
                decisionReason: v.decisionReason,
              },
            });
          }
          await tx.matchScheduleRevision.createMany({ data: extraRevisions });

          for (const c of changeCases) {
            await tx.scheduleChangeCase.update({
              where: { id: c.id },
              data: c._isApproved
                ? { currentAcceptedVersionId: c._versionId }
                : { currentDraftVersionId: c._versionId },
            });
          }
          await tx.match.update({
            where: { id: matches[0].id },
            data: { currentScheduleRevisionId: matches[0]._currentRevId, revision: 2n },
          });

          await tx.auditRecord.createMany({
            data: [
              {
                actorId: approverId,
                actorKind: 'ACCOUNT',
                occurredAt: now,
                actionCode: 'SCHEDULE_INITIAL_APPROVED',
                objectKind: 'ScheduleVersion',
                objectId: scheduleVersionId,
                seasonId,
                outcome: 'SUCCESS',
                reason: 'Phê duyệt lịch thi đấu chính thức D090.',
              },
              {
                actorId: approverId,
                actorKind: 'ACCOUNT',
                occurredAt: changeCases[0].createdAt,
                actionCode: 'SCHEDULE_CHANGE_APPROVED',
                objectKind: 'ScheduleChangeCase',
                objectId: changeCases[0].id,
                seasonId,
                outcome: 'SUCCESS',
                reason: 'Phê duyệt điều chỉnh kiểm thử tải T037.',
                afterData: {
                  versionId: changeCases[0]._versionId,
                  state: 'APPROVED',
                  revision: '2',
                },
              },
            ],
          });

          // Query exact server-ordered page IDs before commit so manifest is durable before COMMIT.
          const orderedMatches = await tx.match.findMany({
            where: { seasonId },
            select: { id: true },
            orderBy: [
              { round: { number: 'asc' } },
              { approvedDraftItem: { homeBasis: { club: { code: 'asc' } } } },
              { id: 'asc' },
            ],
            take: 40,
          });
          const orderedDraftItems = await tx.scheduleDraftItem.findMany({
            where: { scheduleVersionId },
            select: { id: true },
            orderBy: [
              { roundNumber: 'asc' },
              { homeBasis: { club: { code: 'asc' } } },
              { id: 'asc' },
            ],
            take: 40,
          });

          const extra = decorate
            ? await decorate(tx, { seasonId, regVersionId, accounts, clubs, matches, password })
            : {};
          writeFileSync(
            reservation,
            JSON.stringify({
              evidenceKind: 'ISOLATED_TEST_FIXTURE',
              seasonId,
              seasonCode,
              scheduleVersionId,
              targetClubId: clubs[0].id,
              targetChangeCaseId: changeCases[0].id,
              targetChangeVersionId: changeCases[0]._versionId,
              targetAdjustedMatchId: matches[0].id,
              targetBeforeRevisionId: matches[0]._initialRevId,
              targetAfterRevisionId: matches[0]._currentRevId,
              accounts: accounts.map(({ username }) => ({ username, password })),
              totals: {
                clubs: TOTAL_CLUBS,
                players: TOTAL_PLAYERS,
                registrations: TOTAL_PLAYERS,
                rounds: TOTAL_ROUNDS,
                fixtures: TOTAL_FIXTURES,
                matches: TOTAL_FIXTURES,
                changeRequests: TOTAL_CHANGE_REQUESTS,
                logos: logoAssets.length,
              },
              matchSampleIds: orderedMatches.map((m) => m.id),
              draftItemSampleIds: orderedDraftItems.map((d) => d.id),
              ...extra,
            }),
          );
          fsyncSync(reservation);
          const descriptor = reservation;
          reservation = undefined;
          closeSync(descriptor);
          if (process.platform !== 'win32') {
            const dirFd = openSync(dirname(destination), 'r');
            try {
              fsyncSync(dirFd);
            } finally {
              closeSync(dirFd);
            }
          }
          manifestPrepared = true;
        },
        { timeout: profile === 'results' ? 180_000 : 60_000 },
      );
    } catch (txError) {
      if (manifestPrepared) {
        // Once the transaction callback completed and reached COMMIT, an absent season lookup
        // cannot prove rollback; retain manifest and media for safe operator inspection/reset.
        retainArtifacts = true;
        let persisted = false;
        try {
          persisted = Boolean(
            await db.client.season.findUnique({ where: { id: seasonId }, select: { id: true } }),
          );
        } catch {
          persisted = false;
        }
        const recoveryError = new Error(
          persisted
            ? 'Database commit persisted despite error; the manifest and media are retained. Reset the isolated target database and remove retained artifacts before re-running.'
            : 'Database commit outcome is uncertain; the manifest and media are retained to prevent orphaned rows. Inspect or reset the isolated target database and remove retained artifacts before re-running.',
        );
        recoveryError.code = persisted ? 'PHASE4_COMMIT_PERSISTED' : 'PHASE4_COMMIT_UNCERTAIN';
        throw recoveryError;
      }
      throw txError;
    }
    complete = true;
    databaseCloseAttempted = true;
    try {
      await db.close();
    } catch {
      throw new Error(
        'Database shutdown failed; the complete Phase 4 scheduling manifest is retained.',
      );
    }
    process.stdout.write(
      `Prepared 20 synthetic users, 1 season (${seasonCode}), ${TOTAL_CLUBS} clubs + ${logoAssets.length} logos, ${TOTAL_PLAYERS} players/registrations, ${TOTAL_FIXTURES} published matches and ${TOTAL_CHANGE_REQUESTS} adjustment requests.\n`,
    );
  } finally {
    try {
      if (reservation !== undefined) closeSync(reservation);
    } finally {
      try {
        if (owned && !complete && !retainArtifacts) {
          try {
            unlinkSync(destination);
          } catch (unlinkErr) {
            if (unlinkErr?.code !== 'ENOENT') {
              process.stderr.write(
                `Cleanup warning: unable to remove manifest ${destination}: ${unlinkErr?.message ?? unlinkErr}\n`,
              );
            }
          }
        }
        if (!complete && !retainArtifacts) {
          for (const key of createdFiles) {
            try {
              unlinkSync(join(mediaRoot, key));
            } catch (unlinkErr) {
              if (unlinkErr?.code !== 'ENOENT') {
                process.stderr.write(
                  `Cleanup warning: unable to remove media file ${key}: ${unlinkErr?.message ?? unlinkErr}\n`,
                );
              }
            }
          }
        }
      } finally {
        if (!databaseCloseAttempted) await db.close();
      }
    }
  }
}

module.exports = { prepare };
if (require.main === module)
  prepare().catch((error) => {
    const shutdownMessage =
      'Database shutdown failed; the complete Phase 4 scheduling manifest is retained.';
    const retained =
      error instanceof Error &&
      (error.message === shutdownMessage ||
        error.code === 'PHASE4_COMMIT_PERSISTED' ||
        error.code === 'PHASE4_COMMIT_UNCERTAIN');
    process.stderr.write(
      'Phase 4 scheduling fixture preparation failed. ' +
        (retained
          ? `${error.message} `
          : 'Incomplete output and media created by this run are removed; existing output is preserved. ') +
        'Check protected configuration, empty target database and isolated MEDIA_ROOT.\n',
    );
    process.exitCode = 1;
  });
