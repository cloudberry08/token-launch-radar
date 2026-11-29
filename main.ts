// Token Launch Radar v4 — entry point. Node 22, standard library only.
// Reads the sealed snapshot (input/snapshot.json), writes board.json, data.js,
// a static dashboard/, screenshots/ (copied from the repo's own screenshots/)
// and dossier.json into MAKEFUN_OUTPUT_DIR (default ./out).
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync, copyFileSync, statSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { buildDossier } from './vendor/makefun-board.ts';
import {
  parseSnapshot, buildBoard, boardIssue, dataScript, valueComps, groupProtocols, computeAccounting,
} from './lib/model.ts';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ? resolve(process.env.MAKEFUN_OUTPUT_DIR) : resolve(process.cwd(), 'out');
const args = process.argv.slice(2);
let inputArg = '';
for (let i = 0; i < args.length; i++) if (args[i] === '--input') inputArg = args[i + 1] ?? '';
if (!inputArg) { console.error('usage: node main.ts --input <snapshot.json|directory>'); process.exit(1); }
const inputPath = resolve(inputArg);
const isDir = existsSync(inputPath) && statSync(inputPath).isDirectory();
const snapPath = isDir ? join(inputPath, 'snapshot.json') : inputPath;
const snap = parseSnapshot(JSON.parse(readFileSync(snapPath, 'utf8')));

const t0 = Date.now();
const { rows, accounting, value, odds, evidence, oddsEvidence, liveRows, setAside } = buildBoard(snap);
const issue = boardIssue(rows);
if (issue) { console.error('board issue: ' + issue); process.exit(1); }
const missing = snap.watchlist.filter(w => !rows.some(r => r.slug === w));
if (missing.length) { console.error('watchlist not fully covered: ' + missing.join(', ')); process.exit(1); }

mkdirSync(outDir, { recursive: true });
const boardJson = JSON.stringify({ model: 'radar-4-band-odds', as_of: snap.as_of, generated: '2026-11-29', board_size: rows.length, rows }, null, 0);
writeFileSync(join(outDir, 'board.json'), boardJson, 'utf8');
const comps = valueComps(snap).map(p => ({ slug: p.slug, name: p.name, tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd as number, category: p.category }));
writeFileSync(join(outDir, 'data.js'), dataScript({ rows, accounting, value, odds, evidence, oddsEvidence, liveRows, setAside, as_of: snap.as_of, floorUsd: snap.floor_usd ?? 5e7, watchlist: snap.watchlist, comps }), 'utf8');

// dashboard
const dashSrc = join(here, 'dashboard');
const dashOut = join(outDir, 'dashboard');
mkdirSync(dashOut, { recursive: true });
for (const f of readdirSync(dashSrc)) copyFileSync(join(dashSrc, f), join(dashOut, f));

// screenshots: copied from the repo's own screenshots/ (taken by the builder)
const shotsSrc = join(here, 'screenshots');
const shotsOut = join(outDir, 'screenshots');
mkdirSync(shotsOut, { recursive: true });
const shots = readdirSync(shotsSrc).filter(f => /\.(png|jpe?g)$/i.test(f)).sort();
if (shots.length < 3 || shots.length > 4) { console.error('need 3-4 screenshots, found ' + shots.length); process.exit(1); }
for (const f of shots) copyFileSync(join(shotsSrc, f), join(shotsOut, f));

// dossier
const dossier = buildDossier(outDir, { text_max_bytes: 65536, screenshots: { max: 4, max_bytes: 524288 }, dashboard: { max_files: 400, max_bytes: 4194304 } });
writeFileSync(join(outDir, 'dossier.json'), dossier, 'utf8');

const farm = rows.filter(r => r.econ.verdict === 'FARM').length;
const marg = rows.filter(r => r.econ.verdict === 'MARGINAL').length;
const skip = rows.filter(r => r.econ.verdict === 'SKIP').length;
const totalImplied = rows.reduce((a, r) => a + r.implied_value_usd, 0);
const checksum = createHash('sha256').update(boardJson).digest('hex').slice(0, 16);
console.log('token radar v4: ' + accounting.total + ' protocols, ' + accounting.rankedWatchlist + ' on the watchlist, ' + rows.length + ' rows scored (' + farm + ' FARM / ' + marg + ' MARGINAL / ' + skip + ' SKIP)');
console.log('token radar v4: ledger ' + accounting.ranked + ' ranked + ' + accounting.tokenTrades + ' token trades + ' + accounting.tokenNoCap + ' token no cap + ' + accounting.bridge + ' bridge + ' + accounting.exchange + ' exchange + ' + accounting.staked + ' staked + ' + accounting.versioned + ' versioned + ' + accounting.wrapped + ' wrapped + ' + accounting.kin + ' kin = ' + accounting.total);
console.log('token radar v4: value fit on ' + value.n + ' band comps — flat LOO x' + evidence.flat.loo.toFixed(2) + ', kept LOO x' + evidence.kept.loo.toFixed(2) + ', kept walk-forward split x' + evidence.kept.wfSplit.toFixed(2) + ', rolling x' + evidence.kept.wfRoll.toFixed(2) + ', newest-10 x' + evidence.kept.wfNew10.toFixed(2) + '; odds kept Brier ' + oddsEvidence.kept.cv.toFixed(3) + ' / ' + oddsEvidence.kept.wf.toFixed(3) + ' vs base ' + oddsEvidence.base.cv.toFixed(3) + ' / ' + oddsEvidence.base.wf.toFixed(3));
console.log('token radar v4: top implied $' + rows[0].implied_value_usd.toLocaleString('en-US') + ' (' + rows[0].name + '), bottom $' + rows[rows.length - 1].implied_value_usd.toLocaleString('en-US') + ', total $' + totalImplied.toLocaleString('en-US') + ', checksum ' + checksum);
console.log('token radar v4: wrote ' + join(outDir, 'board.json') + ', ' + join(outDir, 'data.js') + ', ' + join(outDir, 'dashboard') + ', ' + join(outDir, 'screenshots') + ' (' + shots.length + ' images) and ' + join(outDir, 'dossier.json') + ' in ' + (Date.now() - t0) + ' ms');
