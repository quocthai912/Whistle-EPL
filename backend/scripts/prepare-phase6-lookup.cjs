'use strict';
// Use the workspace compiler for the same decorators and CommonJS imports as Jest.
const ts = require('typescript');
const fs = require('node:fs');
const path = require('node:path');
const configFile = require.resolve('../tsconfig.json');
const config = ts.readConfigFile(configFile, ts.sys.readFile);
const { options } = ts.convertCompilerOptionsFromJson(
  config.config.compilerOptions,
  path.dirname(configFile),
);
require.extensions['.ts'] = (mod, file) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: options,
    fileName: file,
  });
  mod._compile(outputText, file);
};
async function main() {
  const { prepareCampaign } = require('../tests/fixtures/phase-6-preparation.ts');
  const run = await prepareCampaign(process.argv.slice(2), process.env);
  console.log(
    JSON.stringify({ profile: run.profile, counts: run.counts, factsDigest: run.factsDigest }),
  );
}
main().catch(() => {
  console.error(
    'PHASE 6 preparation failed. Check isolated targets, ownership, migrations and reset acknowledgement.',
  );
  process.exitCode = 1;
});
