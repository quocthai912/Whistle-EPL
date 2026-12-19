import { firstValueFrom, of } from 'rxjs';
import type { ExecutionContext } from '@nestjs/common';
import type { Response } from 'express';
import {
  parsePublicList,
  publicId,
  publicText,
  publicDate,
  publicCategory,
  parsePublicDetail,
  publicNameMatches,
} from '../../src/public-queries/public-query.dto';
import {
  ResponseEnvelopeInterceptor,
  withPublicMeta,
  withPaginationMeta,
  markValidatedFileResponse,
} from '../../src/platform/response-envelope.interceptor';

const id = 'aaaaaaaa-1111-4111-8111-111111111111';
const token = 'v1.' + 'a'.repeat(64);
const meta = { asOf: '2026-12-19T00:00:00Z', loadedAt: '2026-12-19T00:00:01Z' };
const list = { ...meta, page: 1, pageSize: 20, total: 1, readBasis: token };
const invalid = expect.objectContaining({ status: 400, code: 'INVALID_INPUT' });
it('normalizes scalar values and matches literal NFC accents and punctuation', () => {
  expect(parsePublicList('players', { clubId: id.toUpperCase(), q: '  Nguyễn   %_  ' })).toEqual({
    clubId: id,
    q: 'nguyễn %_',
    page: 1,
    pageSize: 20,
    sort: 'nameAsc',
  });
  expect(parsePublicList('clubs', { q: '   ' })).not.toHaveProperty('q');
  const q = parsePublicList('clubs', { q: "%_\\'; DROP TABLE club; <script>alert(1)</script>" }).q!;
  expect(q).toBe("%_\\'; drop table club; <script>alert(1)</script>");
  expect(publicNameMatches('A ' + q, q)).toBe(true);
  expect(publicNameMatches('Nguyen abc', 'nguyễn')).toBe(false);
  expect(publicNameMatches('Nguyễn abc', '%_')).toBe(false);
  expect(parsePublicDetail('match', { seasonId: id.toUpperCase() })).toEqual({ seasonId: id });
  expect(() => parsePublicDetail('club', { seasonId: id })).toThrow(invalid);
  expect(parsePublicList('player-statistics', {})).toMatchObject({
    kind: 'scorers',
    sort: 'totalDesc',
  });
});
it.each([
  { page: '0' },
  { page: '20000001' },
  { page: '2' },
  { page: '1e1' },
  { pageSize: '101' },
  { pageSize: 20 },
  { sort: 'rankAsc' },
  { q: ['a'] },
  { q: null },
  { q: '😀'.repeat(201) },
  { readBasis: token.toUpperCase() },
  { unknown: 'x' },
  { clubId: 'bad' },
])('rejects %j', (params) => {
  expect(() => parsePublicList('players', params)).toThrow(invalid);
});
it.each(['bad', id.replace('4111', '7111'), '00000000-0000-0000-0000-000000000000'])(
  'invalid id %s',
  (value) => expect(() => publicId(value)).toThrow(invalid),
);
it('accepts bounds and strict UTC ranges', () => {
  expect(
    parsePublicList('players', {
      page: '20000000',
      pageSize: '100',
      readBasis: token,
      q: '😀'.repeat(200),
    }),
  ).toMatchObject({ page: 20000000, pageSize: 100 });
  expect(
    parsePublicList('matches', { roundNumber: '2147483647', scheduledFrom: meta.asOf }),
  ).toMatchObject({ roundNumber: 2147483647 });
  for (const params of [
    { roundNumber: '2147483648' },
    { scheduledFrom: '2025-02-29T00:00:00Z' },
    { scheduledBefore: '2024-01-01' },
    { scheduledFrom: meta.asOf, scheduledBefore: meta.asOf },
  ])
    expect(() => parsePublicList('schedule', params)).toThrow(invalid);
  expect(publicDate('2024-02-29')).toBe('2024-02-29');
  expect(() => publicDate('2023-02-29')).toThrow();
});
it('rejects corrupt source strings and projects only confirmed category', () => {
  for (const [kind, max] of [
    ['name', 200],
    ['abbreviation', 20],
  ] as const) {
    for (const value of ['a', '😀'.repeat(max)]) expect(publicText(value, kind)).toBe(value);
    for (const value of ['', ' ', 'a'.repeat(max + 1)])
      expect(() => publicText(value, kind)).toThrow(
        expect.objectContaining({ code: 'DEPENDENCY_UNAVAILABLE' }),
      );
  }
  expect(publicCategory({ u21: false, homegrownFinding: false })).toEqual({ u21: false });
  expect(publicCategory({ u21: true, homegrownFinding: null })).toEqual({ u21: true });
  expect(() => publicCategory({ u21: null })).toThrow();
});

function envelope(
  value: unknown,
  response = { locals: {}, statusCode: 200, setHeader: jest.fn() },
  path = '/api/v1/public/seasons',
) {
  const context = {
    switchToHttp: () => ({ getRequest: () => ({ path }), getResponse: () => response }),
  } as unknown as ExecutionContext;
  return firstValueFrom(
    new ResponseEnvelopeInterceptor().intercept(context, { handle: () => of(value) }),
  );
}
it('keeps public metadata at the top and rejects malformed or private metadata', async () => {
  for (const m of [meta, { ...list, defaultSeasonId: id, nextChangeAt: meta.loadedAt }]) {
    const data = 'page' in m ? [{ id }] : { id };
    expect(await envelope(withPublicMeta(data, m))).toEqual({
      data,
      meta: m,
      requestId: expect.any(String),
    });
  }
  for (const m of [
    { ...meta, private: true },
    { ...meta, page: 1 },
    { ...list, total: -1 },
    { ...list, readBasis: 'bad' },
    { ...meta, asOf: 'bad' },
    { ...list, defaultSeasonId: id.toUpperCase() },
  ])
    expect(() => withPublicMeta([], m)).toThrow();
});
it('preserves protected pagination, ordinary objects and validated files', async () => {
  const r = { locals: {}, statusCode: 200, setHeader: jest.fn() };
  const send = (value: unknown) => envelope(value, r, '/api/v1/internal');
  const pagination = { page: 1, pageSize: 1, total: 0 };
  expect(await send(withPaginationMeta([], pagination))).toMatchObject({
    data: [],
    meta: pagination,
  });
  expect(await send({ data: 1, meta })).toMatchObject({ data: { data: 1, meta } });
  const file = markValidatedFileResponse(
    r as unknown as Response,
    Buffer.from('image'),
    'image/png',
  );
  expect(await send(file)).toBe(file);
});
