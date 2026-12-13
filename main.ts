// Pre-Token Pulse hand-in: read the sealed snapshot, rank every protocol that
// records no token by implied value, write board.json, copy the dashboard and
// screenshots, drop the board data beside the page as z-data.js (named to sort
// last, so the dossier text shows the dashboard source whole before the data),
// and write dossier.json with the kit's buildDossier.
//
// Paths are absolute: MAKEFUN_BOT_DIR names the repository wherever the grader
// mounts it, MAKEFUN_OUTPUT_DIR stands in for /output outside the grader, and
// --input points at a snapshot copy for local runs (default /input/snapshot.json).
import { cpSync, mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-board.ts";
import { buildBoard, type Snapshot } from "./lib/model.ts";

const botDir = resolve(
  process.env.MAKEFUN_BOT_DIR || dirname(fileURLToPath(import.meta.url)),
);
const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR || "/output");

const inputFlag = process.argv.indexOf("--input");
const snapshotPath = resolve(
  inputFlag >= 0 && process.argv[inputFlag + 1]
    ? process.argv[inputFlag + 1]
    : process.env.MAKEFUN_INPUT_DIR
      ? join(process.env.MAKEFUN_INPUT_DIR, "snapshot.json")
      : "/input/snapshot.json",
);

if (!existsSync(snapshotPath)) {
  throw new Error(`Pre-Token Pulse: no snapshot at ${snapshotPath}`);
}
const snapshot = JSON.parse(readFileSync(snapshotPath, "utf8")) as Snapshot;
const { rows, multiples, globalMultiple, stats } = buildBoard(snapshot, 220);

mkdirSync(outDir, { recursive: true });
writeFileSync(
  join(outDir, "board.json"),
  JSON.stringify(
    {
      title: "Pre-Token Pulse — no coin yet, that's the point",
      as_of: snapshot.as_of,
      model:
        "implied = TVL x category median mcap/TVL (from tokenised peers in the snapshot) x growth factor x age factor x chain factor",
      rows,
    },
    null,
    1,
  ),
);

cpSync(join(botDir, "dashboard"), join(outDir, "dashboard"), { recursive: true });
cpSync(join(botDir, "screenshots"), join(outDir, "screenshots"), { recursive: true });

const payload = {
  asOf: snapshot.as_of,
  floorUsd: snapshot.floor_usd,
  stats,
  globalMultiple,
  multiples: multiples.slice(0, 14),
  rows,
};
writeFileSync(
  join(outDir, "dashboard", "z-data.js"),
  `window.PULSE_DATA = ${JSON.stringify(payload)};\n`,
);

const dossier = buildDossier(outDir, {
  text_max_bytes: 65536,
  screenshots: { max: 4, max_bytes: 524288 },
  dashboard: { max_files: 400, max_bytes: 4 * 1024 * 1024 },
});
writeFileSync(join(outDir, "dossier.json"), dossier);
console.log(
  `Pre-Token Pulse: ${rows.length} pre-token protocols ranked from ${stats.protocols} in the snapshot ` +
    `(watchlist ${stats.watchlist} fully covered), dossier.json ${dossier.length} bytes. No coin yet. That's the point.`,
);
