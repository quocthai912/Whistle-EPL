// Owning Results checks for the matched PHASE 5 release; no projection writes.
const assert = require('node:assert/strict');
const path = require('node:path');
const app = process.env.OPS_APP_DIR;
const { DatabaseService } = require(path.join(app, 'backend/dist/platform/database.service'));
const { createSeasonDependenciesService } = require(path.join(app, 'backend/dist/app.module'));
const { SeasonStatistics } = require(
  path.join(app, 'backend/dist/statistics-reporting/season-statistics.service'),
);
const { TransactionContext } = require(path.join(app, 'backend/dist/platform/transaction-context'));
const { ClockService } = require(path.join(app, 'backend/dist/platform/clock.service'));

let verificationStage = 'startup';
async function main() {
  assert(
    process.argv.length <= 3 && (!process.argv[2] || process.argv[2] === '--structure-only'),
    'Unsupported Results verification mode.',
  );
  const structureOnly = process.argv[2] === '--structure-only';
  const database = new DatabaseService(process.env.DATABASE_URL);
  try {
    // Startup verifies all introduced Results columns/types and enabled owning guards.
    await createSeasonDependenciesService(database);
    verificationStage = 'Pending indexes';
    const pending = await database.client.$queryRawUnsafe(`
      SELECT index_class.relname AS name,table_class.relname AS table,i.indnkeyatts AS keys,
        pg_get_indexdef(i.indexrelid,1,true) AS key,pg_get_expr(i.indpred,i.indrelid) AS predicate
      FROM pg_index i JOIN pg_class index_class ON index_class.oid=i.indexrelid
      JOIN pg_class table_class ON table_class.oid=i.indrelid
      WHERE i.indisunique AND i.indisvalid AND i.indisready
      AND i.indexrelid IN (to_regclass('public.match_report_pending'),to_regclass('public.progression_pending'),to_regclass('public.eligibility_pending'))`);
    for (const [name, table] of [
      ['match_report_pending', 'match_report_version'],
      ['progression_pending', 'match_progression_correction_version'],
      ['eligibility_pending', 'result_eligibility_review_version'],
    ])
      assert(
        pending.some(
          (row) =>
            row.name === name &&
            row.table === table &&
            row.keys === 1 &&
            row.key === 'case_id' &&
            row.predicate === "(state = 'PENDING'::text)",
        ),
        'Results Pending uniqueness is incomplete.',
      );
    verificationStage = 'foreign keys';
    const keys = await database.client.$queryRawUnsafe(`
      SELECT c.conrelid::regclass::text AS source,c.confrelid::regclass::text AS target,c.confupdtype::text AS update,c.confdeltype::text AS delete,
        (SELECT string_agg(a.attname,',' ORDER BY k.ord) FROM unnest(c.conkey) WITH ORDINALITY k(num,ord) JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=k.num) AS columns,
        (SELECT string_agg(a.attname,',' ORDER BY k.ord) FROM unnest(c.confkey) WITH ORDINALITY k(num,ord) JOIN pg_attribute a ON a.attrelid=c.confrelid AND a.attnum=k.num) AS references
      FROM pg_constraint c WHERE c.contype='f' AND c.connamespace='public'::regnamespace AND c.convalidated`);
    for (const descriptor of require('./results-scoped-keys.json')) {
      const [source, columns, target, references, onUpdate, onDelete] = descriptor;
      assert(
        keys.some(
          (row) =>
            row.source === source &&
            row.columns === columns &&
            row.target === target &&
            row.references === references &&
            row.update === onUpdate &&
            row.delete === onDelete,
        ),
        `Results foreign-key protection is incomplete: ${source}(${columns}).`,
      );
    }
    if (structureOnly) return;
    verificationStage = 'projection source identity';
    const statistics = new SeasonStatistics();
    for (const season of await database.client.season.findMany({ select: { id: true } })) {
      // Operator read under ordered Season locks works while maintenance closes business writes.
      // No application write admission is bypassed or reopened.
      const facts = await database.client.$transaction(
        async (db) => {
          const context = new TransactionContext(db, new ClockService(), async () => {}, {
            kind: 'OPERATOR',
            identity: 'matched-backup-verification',
          });
          await context.acquire([{ kind: 'season', key: season.id, mode: 'shared' }]);
          return statistics.inspect(context, season.id);
        },
        { maxWait: 10000, timeout: 60000 },
      );
      assert(
        facts.complete,
        'Results projections differ from current official sources; controlled rebuild required.',
      );
    }
  } finally {
    await database.close();
  }
}
main().catch((error) => {
  console.error(`Results verification stage: ${verificationStage}.`);
  if (error instanceof assert.AssertionError) console.error(error.message);
  else console.error(`Failure type: ${error.name}; code: ${error.code ?? 'unclassified'}.`);
  console.error(
    'Results schema or projection verification failed; maintenance must remain closed.',
  );
  process.exitCode = 1;
});
