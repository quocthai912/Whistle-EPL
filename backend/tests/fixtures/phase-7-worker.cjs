// Jest transforms the application in-process. A real worker needs its own TS loader.
const { registerHooks } = require('node:module');
const { readFileSync } = require('node:fs');
const { fileURLToPath } = require('node:url');
const ts = require('typescript');
registerHooks({
  resolve(specifier, context, next) {
    return next(specifier === './report-workbook.service' ? specifier + '.ts' : specifier, context);
  },
  load(url, context, next) {
    if (!url.endsWith('.ts')) return next(url, context);
    const source = ts.transpileModule(readFileSync(fileURLToPath(url), 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    return { format: 'commonjs', source, shortCircuit: true };
  },
});
if (require.main === module) require('../../src/statistics-reporting/report-workbook.worker.ts');
