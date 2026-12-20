import request from 'supertest';
import { SafeErrorFilter } from '../../src/platform/error.filter';
import { ResponseEnvelopeInterceptor } from '../../src/platform/response-envelope.interceptor';
import { LocalMediaStore } from '../../src/media/local-media.store';
import { Test } from '@nestjs/testing';
import { AppModule } from '../../src/app.module';
import { DatabaseService } from '../../src/platform/database.service';
import { lookupSuite, useLookupFixture } from './phase-6-integration-fixture';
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
      let pending: Promise<request.Response> | undefined;
      await fixture.db.client.$transaction(async (tx) => {
        await tx.player.update({
          where: { id: run.bindings.players.P01 },
          data: { currentPortraitId: null },
        });
        pending = http.get(path(id)).then((res) => res);
        const deadline = Date.now() + 3000;
        while (Date.now() < deadline) {
          const [row] = await tx.$queryRaw<
            { waiting: boolean }[]
          >`SELECT EXISTS(SELECT FROM pg_locks WHERE NOT granted AND pg_backend_pid()=ANY(pg_blocking_pids(pid))) AS waiting`;
          if (row.waiting) return;
          await new Promise((resolve) => setTimeout(resolve, 20));
        }
        throw new Error('media reader never waited on owner');
      });
      await expect(pending).resolves.toMatchObject({ status: 404 });
    } finally {
      await app.close();
    }
  }, 60000);
});
