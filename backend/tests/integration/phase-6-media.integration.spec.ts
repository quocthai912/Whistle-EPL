import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { publishLookupImage } from '../fixtures/phase-6-media';
import { join } from 'node:path';
import { rm, stat } from 'node:fs/promises';
import { MediaCleanupService } from '../../src/media/media-cleanup.service';
import { OrphanInventoryService } from '../../src/media/orphan-inventory.service';
import { AuditWriterService } from '../../src/audit/audit-writer.service';
import { SafeErrorFilter } from '../../src/platform/error.filter';
import { ResponseEnvelopeInterceptor } from '../../src/platform/response-envelope.interceptor';
import { LocalMediaStore } from '../../src/media/local-media.store';
import { Test } from '@nestjs/testing';
import { AppModule } from '../../src/app.module';
import { DatabaseService } from '../../src/platform/database.service';
import { lookupSuite, viewerCookie, useLookupFixture } from './phase-6-integration-fixture';
lookupSuite('public media on the dedicated PHASE 6 integration target', () => {
  const fixture = useLookupFixture();
  it('serves only qualified current bytes and rechecks the portrait after a competing removal', async () => {
    const run = await fixture.seed();
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DatabaseService)
      .useValue(fixture.db)
      .overrideProvider(LocalMediaStore)
      .useValue(new LocalMediaStore(run.root, 'local'))
      .compile();
    const app = module.createNestApplication();
    app.useGlobalFilters(new SafeErrorFilter());
    app.useGlobalInterceptors(new ResponseEnvelopeInterceptor());
    await app.init();
    const replacement = { id: randomUUID(), checksum: fixture.manifest.facts.media[1].checksum };
    const file = join(run.root, replacement.id + '.webp');
    try {
      const http = request(app.getHttpServer());
      const { media, seasons } = fixture.manifest.facts;
      const path = (id: string, season: string = run.bindings.season) =>
        '/api/v1/public/seasons/' + season + '/media/' + id;
      for (const { code, id } of media) {
        const status = ['logo', 'portrait'].includes(code)
          ? 200
          : ['badChecksum', 'badSize'].includes(code)
            ? 503
            : 404;
        const result = await http.get(path(id)).expect(status);
        if (status === 200) {
          expect(result.headers['cache-control']).toBe('no-store');
          expect(result.headers['content-type']).toMatch(/^image\/webp/);
          expect(result.body).toEqual(fixture.mediaBytes);
        } else expect(result.text).not.toMatch(/\.webp|objectKey|checksum|LOCAL|verification/i);
      }
      const id = media[1].id;
      await http.get(path(id, seasons[0].id)).expect(404);
      await http.get(path(id) + '?url=x').expect(400);
      await http.get('/api/v1/media/' + id).expect(404);
      const cookie = await viewerCookie(fixture, run.seasonId);
      const legacy = await http
        .get('/api/v1/media/' + id)
        .set('Cookie', cookie)
        .expect(200)
        .expect('Cache-Control', 'no-store');
      expect(legacy.body).toEqual(fixture.mediaBytes);
      await publishLookupImage(file, fixture.mediaBytes);
      async function waitForLock(
        tx: import('../../src/generated/prisma/client').Prisma.TransactionClient,
      ) {
        const deadline = Date.now() + 3000;
        while (Date.now() < deadline) {
          const [row] = await tx.$queryRaw<
            { waiting: boolean }[]
          >`SELECT EXISTS(SELECT FROM pg_locks WHERE NOT granted AND pg_backend_pid()=ANY(pg_blocking_pids(pid))) AS waiting`;
          if (row.waiting) return;
          await new Promise((resolve) => setTimeout(resolve, 20));
        }
        throw new Error('media reader never waited on owner');
      }
      async function compete(current: string, next: string | null) {
        let pending: Promise<request.Response> | undefined;
        await fixture.db.client.$transaction(async (tx) => {
          if (next)
            await tx.$executeRaw`INSERT INTO media_asset(id,player_id,object_key,mime_type,byte_size,width,height,checksum,stored_by)
          SELECT ${next}::uuid,player_id,${next + '.webp'},mime_type,byte_size,width,height,checksum,stored_by FROM media_asset WHERE id=${current}::uuid`;
          await tx.player.update({
            where: { id: run.bindings.players.P01 },
            data: { currentPortraitId: next },
          });
          await tx.mediaAsset.update({
            where: { id: current },
            data: { unreferencedAt: new Date('2026-12-01') },
          });
          pending = http.get(path(current)).then((res) => res);
          await waitForLock(tx);
        });
        await expect(pending).resolves.toMatchObject({ status: 404 });
      }
      await compete(id, replacement.id);
      const served = await http
        .get(path(replacement.id))
        .expect(200)
        .expect('Cache-Control', 'no-store');
      expect(served.body).toEqual(fixture.mediaBytes);
      await http.get('/api/v1/media/' + replacement.id).expect(404);
      await compete(replacement.id, null);
      const inventory = join(run.root, '..', 'orphans-' + run.seasonId + '.json');
      const cleanup = new MediaCleanupService(
        fixture.db,
        new LocalMediaStore(run.root, 'local'),
        new OrphanInventoryService(inventory),
        new AuditWriterService(),
      );
      const key = replacement.id + '.webp';
      try {
        let cleaning: Promise<number> | undefined;
        await fixture.db.client.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT id FROM media_asset WHERE id=${replacement.id}::uuid FOR SHARE`;
          cleaning = cleanup.execute(new Map([[key, replacement.checksum]]));
          await waitForLock(tx);
          expect((await stat(join(run.root, key))).size).toBe(fixture.mediaBytes.length);
        });
        await expect(cleaning).resolves.toBe(0);
        await expect(stat(join(run.root, key))).rejects.toMatchObject({ code: 'ENOENT' });
        await http.get(path(replacement.id)).expect(404);
        await http.get(path(media[0].id)).expect(200);
      } finally {
        await rm(inventory, { force: true });
      }
    } finally {
      await rm(file, { force: true });
      await app.close();
    }
  }, 60000);
});
