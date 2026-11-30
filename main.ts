// Token Launch Radar v5 — entrypoint. Node 22, stdlib only.
// Reads the sealed snapshot (MAKEFUN_INPUT_DIR or /input by default), writes the
// ranked board, dashboard data, dashboard, screenshots and dossier to
// MAKEFUN_OUTPUT_DIR (or /output). Deterministic: same input bytes, same output bytes.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-board.ts';
import {
  MODEL, parseSnapshot, groupProtocols, applyWatchlist, computeAccounting,
  valueComps, fitValue, valueValidation, rangeBands, oddsPeers, fitOdds, predictOdds,
  ODDS_EVIDENCE, ODDS_BASE_RATE, buildBoard, boardIssue, dataScript, sha16, nearestPeers, ageYrs, hasToken,
} from './lib/model.ts';

const ROOT = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const flag = (n: string) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const inArg = flag('--input') ?? process.env.MAKEFUN_INPUT_DIR ?? '/input';
const outDir = flag('--output') ?? process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const inPath = statSync(inArg).isDirectory() ? join(inArg, 'snapshot.json') : inArg;
const snap = parseSnapshot(readFileSync(inPath, 'utf8'));
const asOfMs = Date.parse(snap.asOf + 'T00:00:00Z');

// --- fit ---
const value = fitValue(snap.protocols, asOfMs);
const peers = oddsPeers(snap.protocols);
const odds = fitOdds(peers);
const validation = valueValidation(snap.protocols, asOfMs);
const ranges = rangeBands(snap.protocols, asOfMs);

// --- board ---
const { rows, liveRows, setAside } = buildBoard(snap.protocols, snap.watchlist, asOfMs, value, odds, ranges.bands, value.rows);
const { groups } = groupProtocols(snap.protocols);
applyWatchlist(groups, snap.watchlist);
const accounting = computeAccounting(groups, snap.watchlist);

// record by age (stand-alone peers)
const ageBuckets: { label: string; n: number; k: number }[] = [];
for (const [lo, hi, label] of [[0, 1, '0–1y'], [1, 2, '1–2y'], [2, 3, '2–3y'], [3, 99, '3y+']] as const) {
  const g = peers.filter(p => { const a = ageYrs(p, asOfMs); return a !== null && a >= lo && a < hi; });
  ageBuckets.push({ label, n: g.length, k: g.filter(hasToken).length });
}

// nearest priced peers per row (blind-model miss included)
const comps = value.rows;
const peerMap: Record<string, unknown> = {};
for (const r of rows) {
  const p = snap.protocols.find(q => q.slug === r.slug)!;
  peerMap[r.slug] = nearestPeers(p, comps, value.pred);
}

// --- write outputs ---
mkdirSync(outDir, { recursive: true });
mkdirSync(join(outDir, 'dashboard'), { recursive: true });
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
const board = boardIssue(rows);
writeFileSync(join(outDir, 'board.json'), JSON.stringify({ rows: board, model: MODEL }, null, 1) + '\n');
const verdicts = { FARM: 0, MARGINAL: 0, SKIP: 0 };
for (const r of rows) verdicts[r.econ.verdict as keyof typeof verdicts]++;
const bundle = {
  model: MODEL, asOf: snap.asOf, floorUsd: snap.floorUsd, watchlist: snap.watchlist,
  rows, liveRows, setAside, accounting, verdicts,
  value: {
    intercept: value.intercept, slope: value.slope, slopeSe: value.slopeSe,
    multipleAt100M: value.multipleAt100M, effects: value.effects,
    validation: validation.rows, nBand: validation.nBand, nAll: validation.nAll,
  },
  odds: { coef: odds.w, baseRate: ODDS_BASE_RATE, evidence: ODDS_EVIDENCE, byAge: ageBuckets },
  honesty: ranges.honesty, bands: ranges.bands,
  peers: peerMap,
  comps: comps.map(p => ({ slug: p.slug, name: p.name, category: p.category, tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd })),
  totalImplied: rows.reduce((a, r) => a + r.implied_value_usd, 0),
};
writeFileSync(join(outDir, 'data.js'), dataScript(bundle));
for (const f of readdirSync(join(ROOT, 'dashboard'))) {
  copyFileSync(join(ROOT, 'dashboard', f), join(outDir, 'dashboard', f));
}
for (const f of readdirSync(join(ROOT, 'screenshots'))) {
  copyFileSync(join(ROOT, 'screenshots', f), join(outDir, 'screenshots', f));
}
const dossier = buildDossier(outDir, { text_max_bytes: 65536, screenshots: { max: 4, max_bytes: 524288 }, dashboard: { max_files: 400, max_bytes: 4194304 } });
writeFileSync(join(outDir, 'dossier.json'), dossier);

// --- report ---
const top = rows[0];
const fmt = (n: number) => '$' + Math.round(n).toLocaleString('en-US');
console.log(`token radar v5 (${MODEL}): ${rows.length} rows, top ${top.name} ${fmt(top.implied_value_usd)}, bottom ${fmt(rows.at(-1)!.implied_value_usd)}, total ${fmt(bundle.totalImplied)}, checksum ${sha16(board)}`);
console.log(`value: intercept ${value.intercept.toFixed(3)}, slope ${value.slope.toFixed(3)} ± ${value.slopeSe.toFixed(2)} (200 bootstrap), multiple at $100M TVL x${value.multipleAt100M.toFixed(3)}, comps ${validation.nBand} band / ${validation.nAll} all`);
console.log(`odds coef [1, age, catShare, size, growth]: ${odds.w.map(v => v.toFixed(3)).join(', ')} (Brier 0.201 / 0.216)`);
console.log(`ledger: ${accounting.ranked} ranked + ${accounting.livePriced} priced + ${accounting.liveNoCap} no-cap + ${accounting.bridge} bridge + ${accounting.exchange} exchange + ${accounting.staked} staked + ${accounting.versioned} versioned + ${accounting.wrapped} wrapped + ${accounting.kin} kin = ${accounting.total}`);
console.log(`verdicts: ${verdicts.FARM} FARM / ${verdicts.MARGINAL} MARGINAL / ${verdicts.SKIP} SKIP; ranges P25 ${ranges.bands.p25.toFixed(2)} P75 ${ranges.bands.p75.toFixed(2)} P10 ${ranges.bands.p10.toFixed(2)} P90 ${ranges.bands.p90.toFixed(2)}`);
console.log(`token radar v5: wrote ${outDir}/board.json, ${outDir}/data.js, ${outDir}/dashboard, ${outDir}/screenshots (${readdirSync(join(outDir, 'screenshots')).length} images) and ${outDir}/dossier.json (${dossier.length} bytes)`);
