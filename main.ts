// FARM BEFORE LAUNCH hand-in: read the sealed snapshot, price every protocol
// that records no token, write board.json + data.js, copy dashboard/ and
// screenshots/, then write dossier.json last with the vendored library.
// Locally: MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-board.ts';
import { buildBoard, type Snapshot } from './lib/model.ts';

const here = dirname(fileURLToPath(import.meta.url));
const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const inputArg = arg('input', '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) {
  process.stderr.write(`farm-before-launch: no snapshot at ${inputFile}\n`);
  process.exit(1);
}
const snap = JSON.parse(readFileSync(inputFile, 'utf8')) as Snapshot;
const { rows, backtest } = buildBoard(snap, 240);
const out = arg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');
mkdirSync(out, { recursive: true });
const board = {
  title: 'Farm Before Launch — token launch radar',
  as_of: snap.as_of,
  method: 'Implied value = TVL x category peer mcap/TVL multiple (shrunk to global median), adjusted for 7d growth, age and chain spread, with a scale haircut. Identical formula backtested below on tokenised protocols.',
  backtest,
  rows,
};
writeFileSync(join(out, 'board.json'), `${JSON.stringify(board)}\n`);
writeFileSync(join(out, 'data.js'),
  `window.RADAR = ${JSON.stringify({ as_of: snap.as_of, backtest, rows })};\n`);
cpSync(join(here, 'dashboard'), join(out, 'dashboard'), { recursive: true });
cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
writeFileSync(join(out, 'dossier.json'), buildDossier(out, {
  text_max_bytes: 65536,
  screenshots: { max: 4, max_bytes: 524288 },
  dashboard: { max_files: 400, max_bytes: 4194304 },
}));
process.stderr.write(
  `farm-before-launch: ${rows.length} rows, backtest n=${backtest.tested} ` +
  `within2x=${backtest.within_2x_pct}% spearman=${backtest.spearman}, wrote to ${out}\n`);
