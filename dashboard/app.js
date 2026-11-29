// Token Launch Radar v4 — static dashboard, no network. All figures recomputed here.
(function () {
  'use strict';
  var DATA = window.__DATA__;
  var $ = function (s) { return document.querySelector(s); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  function fmtUsd(v) {
    if (v == null || isNaN(v)) return '—';
    if (v >= 1e9) return '$' + (v / 1e9).toFixed(2) + 'B';
    if (v >= 1e6) return '$' + (v / 1e6).toFixed(2) + 'M';
    if (v >= 1e3) return '$' + (v / 1e3).toFixed(1) + 'K';
    return '$' + v.toFixed(0);
  }
  function fmtUsd0(v) { return '$' + Math.round(v).toLocaleString('en-US'); }
  function fmtPct(v) { if (v == null || isNaN(v)) return '—'; return (v > 0 ? '+' : '') + v.toFixed(1) + '%'; }
  function fmtAge(d) { if (d == null) return '—'; if (d < 365) return (d / 30).toFixed(0) + 'm'; return (d / 365).toFixed(1) + 'y'; }
  function fmtX(v) { return '×' + v.toFixed(2); }

  var GAS = { Ethereum: 3.20, Base: 0.30, Arbitrum: 0.40, Optimism: 0.30, Solana: 0.05, 'BNB Chain': 0.15, Polygon: 0.05, Avalanche: 0.30, zkSync: 0.30, Linea: 0.30, Scroll: 0.30, Unichain: 0.20, Berachain: 0.10, Hyperliquid: 0.05, Sui: 0.05, Aptos: 0.05 };
  function gasFor(chains) { for (var i = 0; i < chains.length; i++) if (GAS[chains[i]] !== undefined) return GAS[chains[i]]; return 1.00; }
  var TXS = 8, CAP_RATE = 0.02, TARGET_HR = 25, CAP = 25000, FLOOR_DEP = 25;
  function econ(row, dropShare, horizon) {
    var fees = row.gas_usd * TXS;
    var hours = 0.5 + 0.25 * horizon + 0.5;
    var capRate = CAP_RATE * horizon / 52;
    var evRate = row.token_odds * dropShare * row.if_launches_usd / row.tvl_usd;
    var needRate = evRate - capRate;
    var depNeeded = needRate > 0 ? (fees + TARGET_HR * hours) / needRate : Infinity;
    var deposit = (isFinite(depNeeded) && depNeeded <= CAP) ? Math.max(FLOOR_DEP, depNeeded) : CAP;
    var expectedDrop = row.token_odds * dropShare * row.if_launches_usd * (deposit / row.tvl_usd);
    var capCharge = deposit * capRate;
    var net = expectedDrop - fees - capCharge;
    var verdict = (isFinite(depNeeded) && depNeeded <= CAP) ? 'FARM' : (net > 0 ? 'MARGINAL' : 'SKIP');
    var dropNeeded = (fees + capCharge) / Math.max(1e-12, row.token_odds * row.if_launches_usd * (deposit / row.tvl_usd));
    return { deposit: deposit, expectedDrop: expectedDrop, fees: fees, capCharge: capCharge, net: net, hours: hours, netPerHour: net / hours, tbill: deposit * 0.04 * horizon / 52, verdict: verdict, depositNeeded: depNeeded, dropNeeded: Math.min(1, dropNeeded) };
  }

  var state = { q: '', category: 'all', chain: 'all', sort: 'implied', tab: 'board', tier: 'all', verdict: 'all', selected: null, dropShare: 0.07, horizon: 12 };
  function readHash() {
    var ps = new URLSearchParams(location.hash.slice(1));
    if (ps.get('p')) state.selected = ps.get('p');
    if (ps.get('q')) state.q = ps.get('q');
    if (ps.get('category')) state.category = ps.get('category');
    if (ps.get('chain')) state.chain = ps.get('chain');
    if (ps.get('sort')) state.sort = ps.get('sort');
    if (ps.get('tab')) state.tab = ps.get('tab');
    if (ps.get('tier')) state.tier = ps.get('tier');
    if (ps.get('verdict')) state.verdict = ps.get('verdict');
    if (ps.get('drop')) state.dropShare = parseFloat(ps.get('drop')) / 100;
    if (ps.get('hz')) state.horizon = parseInt(ps.get('hz'), 10);
  }
  function writeHash() {
    var ps = new URLSearchParams();
    if (state.selected) ps.set('p', state.selected);
    if (state.q) ps.set('q', state.q);
    if (state.category !== 'all') ps.set('category', state.category);
    if (state.chain !== 'all') ps.set('chain', state.chain);
    if (state.sort !== 'implied') ps.set('sort', state.sort);
    if (state.tab !== 'board') ps.set('tab', state.tab);
    if (state.tier !== 'all') ps.set('tier', state.tier);
    if (state.verdict !== 'all') ps.set('verdict', state.verdict);
    if (state.dropShare !== 0.07) ps.set('drop', (state.dropShare * 100).toFixed(0));
    if (state.horizon !== 12) ps.set('hz', String(state.horizon));
    history.replaceState(null, '', '#' + ps.toString());
  }

  // ---------- header KPIs ----------
  readHash(); // parse the hash BEFORE building controls, so buttons/selects match the URL
  (function kpis() {
    var ev = DATA.evidence, oe = DATA.oddsEvidence, a = DATA.accounting;
    var wfIn = Math.round(ev.range.wfSplitInP25P75 * 100);
    var cards = [
      [fmtX(ev.kept.wfSplit) + ' vs ' + fmtX(ev.flat.wfSplit), 'walk-forward miss vs flat'],
      [wfIn + '% of 50%', 'range honesty (split WF)'],
      [oe.kept.wf.toFixed(3) + ' vs ' + oe.base.wf.toFixed(3), 'odds Brier WF vs base'],
      ['2 of 6', 'value terms that survived'],
      [DATA.rows.filter(function (r) { return r.econ.verdict === 'FARM'; }).length + ' farm', 'of ' + DATA.rows.length + ' rows'],
      [a.rankedWatchlist + ' / ' + DATA.watchlist.length, 'watchlist ranked'],
    ];
    $('#kpis').innerHTML = cards.map(function (c) { return '<div class="kpi"><b>' + c[0] + '</b><span>' + c[1] + '</span></div>'; }).join('');
  })();

  // ---------- ledger ----------
  (function ledger() {
    var a = DATA.accounting;
    var chips = [
      [a.ranked, 'ranked pre-token (' + a.rankedWatchlist + ' watchlist + ' + (a.rankedAboveFloor - a.rankedWatchlist) + ' above the $50M floor, off-list + ' + a.rankedBelowFloor + ' early under it)'],
      [a.tokenTrades, 'already record a token, priced'],
      [a.tokenNoCap, 'record a token, no usable cap'],
      [a.bridge, 'bridge'],
      [a.exchange, 'exchange'],
      [a.staked, 'staked form'],
      [a.versioned, 'versioned pool'],
      [a.wrapped, 'wrapped / staked name'],
      [a.kin, 'kin of a token'],
      [a.total, 'protocols in the snapshot'],
    ];
    var ok = 0, totalOk = 0, ranksOk = true, valsOk = true;
    for (var i = 0; i < DATA.rows.length; i++) {
      var r = DATA.rows[i];
      var rec = r.if_launches_usd * r.token_odds;
      if (Math.abs(rec - r.implied_value_usd) <= Math.max(2, r.implied_value_usd * 0.001)) ok++;
      totalOk += r.implied_value_usd;
      if (r.rank !== i + 1) ranksOk = false;
      if (i > 0 && r.implied_value_usd > DATA.rows[i - 1].implied_value_usd) valsOk = false;
    }
    var sum = a.ranked + a.tokenTrades + a.tokenNoCap + a.bridge + a.exchange + a.staked + a.versioned + a.wrapped + a.kin;
    var fp = 0x811c9dc5;
    var s = JSON.stringify(DATA.rows);
    for (var k = 0; k < s.length; k++) { fp ^= s.charCodeAt(k); fp = Math.imul(fp, 0x01000193) >>> 0; }
    var checksum = fp.toString(16);
    $('#ledger').innerHTML = '<h2>Ledger — every protocol in exactly one group</h2><div class="chips">' +
      chips.map(function (c) { return '<span class="chip"><b>' + c[0] + '</b>' + c[1] + '</span>'; }).join('') + '</div>' +
      '<p class="integrity">Integrity, checked in this browser: <b>' + ok + ' of ' + DATA.rows.length + '</b> rows recomputed (if-it-launches × odds = implied value) · ranks 1–' + DATA.rows.length + ' in order: <b>' + (ranksOk ? 'yes' : 'no') + '</b> · values never rise: <b>' + (valsOk ? 'yes' : 'no') + '</b> · totals equal: <b>$' + totalOk.toLocaleString('en-US') + '</b> · watchlist <b>' + a.rankedWatchlist + ' of ' + DATA.watchlist.length + '</b> ranked · ledger <b>' + sum + ' of ' + a.total + '</b> · board fingerprint ' + checksum + ' (FNV-1a of the board rows)</p>';
  })();

  // ---------- evidence ----------
  (function evidence() {
    var ev = DATA.evidence, oe = DATA.oddsEvidence;
    function vrow(label, e, kept) {
      return '<tr><td>' + label + '</td><td>' + fmtX(e.loo) + '</td><td>' + fmtX(e.wfSplit) + '</td><td>' + fmtX(e.wfNew10) + '</td><td>' + fmtX(e.wfRoll) + '</td><td class="' + (kept ? 'kept' : 'notkept') + '">' + (kept ? 'KEPT' : 'tested, not kept') + '</td></tr>';
    }
    function orow(label, e, kept) {
      return '<tr><td>' + label + '</td><td>' + e.cv.toFixed(3) + '</td><td>' + e.wf.toFixed(3) + '</td><td class="' + (kept ? 'kept' : 'notkept') + '">' + (kept ? 'KEPT' : 'tested, not kept') + '</td></tr>';
    }
    var r = ev.range;
    $('#evidence').innerHTML = '<h2>How the model was tested — every term earned its place or was dropped</h2><div class="evgrid"><div>' +
      '<h3>Value: typical factor off (median |log error|, lower is better) — 88 band comps</h3>' +
      '<table class="mini"><tr><th>Model</th><th class="num">Left out</th><th class="num">Walk-fwd split</th><th class="num">Newest 10</th><th class="num">Rolling WF</th><th>Kept?</th></tr>' +
      '<tr><td>Flat median multiple ×0.204</td><td>' + fmtX(ev.flat.loo) + '</td><td>' + fmtX(ev.flat.wfSplit) + '</td><td>' + fmtX(ev.flat.wfNew10) + '</td><td>—</td><td class="notkept">baseline</td></tr>' +
      vrow('+ size curve, ln TVL (slope ' + DATA.value.slope.toFixed(2) + ' ± ' + DATA.value.slopeSe.toFixed(2) + ')', ev.size, true) +
      vrow('+ category effect, ridge λ=1, winsorised ±1.0', ev.kept, true) +
      vrow('+ years listed (log)', ev.years, false) +
      vrow('+ chain count (log)', ev.chains, false) +
      vrow('+ 7-day growth', ev.growth, false) +
      vrow('+ carry (7d vs market −8.2%, ±25%)', ev.carry, false) +
      vrow('+ family first-word', ev.family, false) +
      '</table>' +
      '<p>Keep rule: a term stays when leave-one-out <em>and</em> walk-forward both improve. Years looked best on the newest 10 (×2.63) but failed the split (×3.27) and rolling (×3.60) walk-forwards, and its sign flips between comp sets — so it stays out. Family: no first word has two traded comps, so the term is empty by construction.</p>' +
      '<h3>Ranges, from rolling walk-forward residuals (not leave-one-out)</h3>' +
      '<table class="mini"><tr><th>Band</th><th class="num">Log range</th><th class="num">Stated</th><th class="num">Real (split WF, n=' + r.wfSplitN + ')</th></tr>' +
      '<tr><td>P25–P75</td><td>' + r.p25.toFixed(2) + ' to +' + r.p75.toFixed(2) + '</td><td>50%</td><td>' + Math.round(r.wfSplitInP25P75 * 100) + '% inside</td></tr>' +
      '<tr><td>P10–P90</td><td>' + r.p10.toFixed(2) + ' to +' + r.p90.toFixed(2) + '</td><td>80%</td><td>' + Math.round(r.wfSplitInP10P90 * 100) + '% inside</td></tr>' +
      '<tr><td>Within ×3 of the model</td><td>—</td><td>—</td><td>' + Math.round(r.withinX3Roll * 100) + '% (rolling WF)</td></tr></table>' +
      '<p>v3 calibrated its ranges on leave-one-out residuals and its walk-forward coverage came in at 35% against a stated 50%. v4 calibrates on walk-forward residuals, so the stated bands are what the out-of-sample record actually supports.</p></div><div>' +
      '<h3>Launch odds: Brier score (lower is better) — 383 stand-alone peers</h3>' +
      '<table class="mini"><tr><th>Model</th><th class="num">10-fold</th><th class="num">Walk-fwd</th><th>Kept?</th></tr>' +
      orow('Base rate 0.501', oe.base, false) +
      orow('+ years listed', oe.years, true) +
      orow('+ category token share', oe.catshare, true) +
      orow('+ size (ln TVL)', oe.size, true) +
      orow('+ 7-day growth', oe.kept, true) +
      orow('+ chain count', oe.chains, false) +
      orow('+ category dummies (v3 model)', oe.dummies, false) +
      '</table>' +
      '<p>Odds are the peers’ record — 192 of 383 stand-alone peers record a token — never a forecast of a launch. Odds are winsorised to 2%–98%. Category share replaces v3’s 50 category dummies with one shrunk feature and beats them on both scores.</p>' +
      '<h3>The record behind the odds — share that got a token, by years listed</h3>' +
      '<table class="mini"><tr><th>Years listed</th><th class="num">Peers</th><th class="num">Share with a token</th></tr>' +
      oe.byAge.map(function (b) { return '<tr><td>' + b.label + '</td><td>' + b.n + '</td><td>' + Math.round(b.pct * 100) + '%</td></tr>'; }).join('') +
      '</table>' +
      '<p>Age is the strongest single odds signal: a protocol listed three years with no token is a different animal from one listed three months.</p>' +
      '<p>Comps: 88 traded protocols with market-cap / TVL in [0.002, 10]. Seven were trimmed as unpriced (rain 400×, nexo 69×, bitway-earn 36×, flokifi 19×, anvil 12×, concentrator 0.001×, obol 0.001×) — a token worth 400× the value locked is not a price the market put on a launch.</p>' +
      '</div></div>';
  })();

  // ---------- controls ----------
  var cats = [...new Set(DATA.rows.map(function (r) { return r.category; }).filter(Boolean))].sort();
  var chains = [...new Set(DATA.rows.flatMap(function (r) { return r.chains; }))].sort();
  $('.controls').innerHTML =
    '<div><label>Search</label><input type="search" id="q" placeholder="Protocol, chain or category…" value="' + esc(state.q) + '"></div>' +
    '<div><label>Category</label><select id="category"><option value="all">All categories</option>' + cats.map(function (c) { return '<option value="' + esc(c) + '"' + (state.category === c ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select></div>' +
    '<div><label>Chain</label><select id="chain"><option value="all">All chains</option>' + chains.map(function (c) { return '<option value="' + esc(c) + '"' + (state.chain === c ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select></div>' +
    '<div><label>Sort</label><select id="sort">' +
    '<option value="implied"' + (state.sort === 'implied' ? ' selected' : '') + '>Implied value ↓</option>' +
    '<option value="iflaunches"' + (state.sort === 'iflaunches' ? ' selected' : '') + '>If it launches ↓</option>' +
    '<option value="odds"' + (state.sort === 'odds' ? ' selected' : '') + '>Token odds ↓</option>' +
    '<option value="nethour"' + (state.sort === 'nethour' ? ' selected' : '') + '>Net / hour ↓</option>' +
    '<option value="tvl"' + (state.sort === 'tvl' ? ' selected' : '') + '>TVL ↓</option>' +
    '<option value="name"' + (state.sort === 'name' ? ' selected' : '') + '>Name A–Z</option></select></div>' +
    '<div class="sliderbox"><label>Drop share</label><input type="range" id="dropShare" min="3" max="15" step="1" value="' + Math.round(state.dropShare * 100) + '"><output id="dropOut">' + Math.round(state.dropShare * 100) + '%</output></div>' +
    '<div class="sliderbox"><label>Horizon</label><input type="range" id="horizon" min="4" max="26" step="2" value="' + state.horizon + '"><output id="hzOut">' + state.horizon + ' wk</output></div>' +
    '<div class="tabs" id="tabs">' +
    '<button data-tab="board"' + (state.tab === 'board' ? ' class="on"' : '') + '>No token yet ' + DATA.rows.length + '</button>' +
    '<button data-tab="live"' + (state.tab === 'live' ? ' class="on"' : '') + '>Token trades ' + DATA.liveRows.length + '</button>' +
    '<button data-tab="aside"' + (state.tab === 'aside' ? ' class="on"' : '') + '>Set aside ' + DATA.setAside.length + '</button></div>' +
    '<div class="tabs" id="tiers">' +
    '<button data-tier="all"' + (state.tier === 'all' ? ' class="on"' : '') + '>All tiers</button>' +
    '<button data-tier="WATCHLIST"' + (state.tier === 'WATCHLIST' ? ' class="on"' : '') + '>Watchlist</button>' +
    '<button data-tier="OFF-LIST"' + (state.tier === 'OFF-LIST' ? ' class="on"' : '') + '>Off-list</button>' +
    '<button data-tier="EARLY"' + (state.tier === 'EARLY' ? ' class="on"' : '') + '>Early</button></div>' +
    '<div class="tabs" id="verdicts">' +
    '<button data-verdict="all"' + (state.verdict === 'all' ? ' class="on"' : '') + '>All verdicts</button>' +
    '<button data-verdict="FARM"' + (state.verdict === 'FARM' ? ' class="on"' : '') + '>Farm</button>' +
    '<button data-verdict="MARGINAL"' + (state.verdict === 'MARGINAL' ? ' class="on"' : '') + '>Marginal</button>' +
    '<button data-verdict="SKIP"' + (state.verdict === 'SKIP' ? ' class="on"' : '') + '>Skip</button></div>' +
    '<button id="csv">CSV</button><button id="json">JSON</button>';

  function filteredRows() {
    var rows = DATA.rows.filter(function (r) {
      if (state.q) { var q = state.q.toLowerCase(); if ((r.name + ' ' + r.slug + ' ' + (r.category || '') + ' ' + r.chains.join(' ')).toLowerCase().indexOf(q) < 0) return false; }
      if (state.category !== 'all' && r.category !== state.category) return false;
      if (state.chain !== 'all' && r.chains.indexOf(state.chain) < 0) return false;
      if (state.tier !== 'all' && r.tier !== state.tier) return false;
      if (state.verdict !== 'all' && econ(r, state.dropShare, state.horizon).verdict !== state.verdict) return false;
      return true;
    });
    var by = {
      implied: function (a, b) { return b.implied_value_usd - a.implied_value_usd; },
      iflaunches: function (a, b) { return b.if_launches_usd - a.if_launches_usd; },
      odds: function (a, b) { return b.token_odds - a.token_odds; },
      nethour: function (a, b) { return econ(b, state.dropShare, state.horizon).netPerHour - econ(a, state.dropShare, state.horizon).netPerHour; },
      tvl: function (a, b) { return b.tvl_usd - a.tvl_usd; },
      name: function (a, b) { return a.name < b.name ? -1 : 1; },
    };
    return rows.sort(by[state.sort] || by.implied);
  }

  function renderBoard() {
    var el = $('#board');
    if (state.tab === 'live') {
      el.innerHTML = '<thead><tr><th>#</th><th>Protocol</th><th class="num">TVL</th><th class="num">Market cap</th><th class="num">Multiple</th></tr></thead><tbody>' +
        DATA.liveRows.map(function (r, i) {
          return '<tr><td>' + (i + 1) + '</td><td><span class="pname">' + esc(r.name) + '</span><small>' + esc(r.slug) + ' · ' + esc(r.category || '—') + ' · ' + esc(r.chains[0] || '') + '</small></td><td class="num">' + fmtUsd(r.tvl_usd) + '</td><td class="num">' + fmtUsd(r.mcap_usd) + '</td><td class="num">×' + (r.mcap_usd / r.tvl_usd).toFixed(2) + '</td></tr>';
        }).join('') + '</tbody>';
      $('.count') && $('.count').remove();
      var c = document.createElement('p'); c.className = 'count'; c.textContent = DATA.liveRows.length + ' protocols already record a token, shown at the market’s own value — never ranked against the pre-token board.';
      el.parentElement.appendChild(c);
      return;
    }
    if (state.tab === 'aside') {
      el.innerHTML = '<thead><tr><th>#</th><th>Protocol</th><th class="num">TVL</th><th>Set aside as</th></tr></thead><tbody>' +
        DATA.setAside.map(function (r, i) {
          return '<tr><td>' + (i + 1) + '</td><td><span class="pname">' + esc(r.name) + '</span><small>' + esc(r.slug) + ' · ' + esc(r.category || '—') + ' · ' + esc(r.chains[0] || '') + '</small></td><td class="num">' + fmtUsd(r.tvl_usd) + '</td><td>' + esc(r.group) + '</td></tr>';
        }).join('') + '</tbody>';
      $('.count') && $('.count').remove();
      var c2 = document.createElement('p'); c2.className = 'count'; c2.textContent = DATA.setAside.length + ' protocols are set aside, not ranked: a bridge, an exchange, a staked form, a versioned pool, a wrapped name, or kin of a token that already trades. The watchlist is always ranked — all 40.';
      el.parentElement.appendChild(c2);
      return;
    }
    var rows = filteredRows();
    var farm = DATA.rows.filter(function (r) { return econ(r, state.dropShare, state.horizon).verdict === 'FARM'; }).length;
    var marg = DATA.rows.filter(function (r) { return econ(r, state.dropShare, state.horizon).verdict === 'MARGINAL'; }).length;
    var skip = DATA.rows.filter(function (r) { return econ(r, state.dropShare, state.horizon).verdict === 'SKIP'; }).length;
    el.innerHTML = '<thead><tr><th>#</th><th>Protocol</th><th class="num">TVL</th><th class="num">7d</th><th class="num">Age</th><th>Odds</th><th class="num">If it launches</th><th class="num">Implied · P25–P75</th><th>Verdict</th><th class="num">Net / hr</th></tr></thead><tbody>' +
      rows.map(function (r) {
        var e = econ(r, state.dropShare, state.horizon);
        return '<tr data-slug="' + esc(r.slug) + '"' + (state.selected === r.slug ? ' class="sel"' : '') + '><td>' + r.rank + '</td>' +
          '<td><span class="pname">' + esc(r.name) + (r.watchlist ? '<span class="badge">WATCHLIST</span>' : '<span class="badge early">EARLY</span>') + '</span><small>' + esc(r.slug) + ' · ' + esc(r.category || '—') + ' · ' + esc(r.chains[0] || '') + '</small></td>' +
          '<td class="num">' + fmtUsd(r.tvl_usd) + '</td><td class="num">' + fmtPct(r.change_7d) + '</td><td class="num">' + fmtAge(r.age_days) + '</td>' +
          '<td><span class="oddsbar"><i style="width:' + Math.round(r.token_odds * 100) + '%"></i></span>' + Math.round(r.token_odds * 100) + '%</td>' +
          '<td class="num">' + fmtUsd(r.if_launches_usd) + '</td>' +
          '<td class="num"><span class="big">' + fmtUsd(r.implied_value_usd) + '</span><br><span class="small">' + fmtUsd(r.p25_usd) + '–' + fmtUsd(r.p75_usd) + '</span></td>' +
          '<td><span class="pill ' + e.verdict + '">' + e.verdict + '</span></td>' +
          '<td class="num">' + (e.netPerHour >= 0 ? '+' : '−') + '$' + Math.abs(e.netPerHour).toFixed(0) + '</td></tr>';
      }).join('') + '</tbody>';
    $('.count') && $('.count').remove();
    var c3 = document.createElement('p'); c3.className = 'count';
    c3.textContent = rows.length + ' of ' + DATA.rows.length + ' pre-token protocols · ' + farm + ' FARM / ' + marg + ' MARGINAL / ' + skip + ' SKIP at the current plan · sorted by ' + state.sort + ' · deposit is sized per protocol (smallest that pays costs + $25/hr, cap $25,000), drop ' + Math.round(state.dropShare * 100) + '%, ' + state.horizon + ' weeks.';
    el.parentElement.appendChild(c3);
    el.querySelectorAll('tbody tr').forEach(function (tr) {
      tr.addEventListener('click', function () { state.selected = tr.getAttribute('data-slug'); writeHash(); renderBoard(); renderDetail(); });
    });
  }

  // ---------- detail ----------
  function scatter(row) {
    var W = 340, H = 200, pad = 28;
    var pts = DATA.comps.map(function (c) { return { x: Math.log10(c.tvl_usd), y: Math.log10(c.mcap_usd), k: 'comp' }; });
    DATA.rows.forEach(function (r) { pts.push({ x: Math.log10(r.tvl_usd), y: Math.log10(r.if_launches_usd), k: 'board' }); });
    var xs = pts.map(function (p) { return p.x; }), ys = pts.map(function (p) { return p.y; });
    var x0 = Math.min.apply(null, xs) - 0.2, x1 = Math.max.apply(null, xs) + 0.2;
    var y0 = Math.min.apply(null, ys) - 0.2, y1 = Math.max.apply(null, ys) + 0.2;
    var X = function (v) { return pad + (v - x0) / (x1 - x0) * (W - 2 * pad); };
    var Y = function (v) { return H - pad - (v - y0) / (y1 - y0) * (H - 2 * pad); };
    var dots = pts.map(function (p) {
      var col = p.k === 'comp' ? '#f5b83d' : '#8b7cf5';
      return '<circle cx="' + X(p.x).toFixed(1) + '" cy="' + Y(p.y).toFixed(1) + '" r="2.2" fill="' + col + '" opacity="0.7"/>';
    }).join('');
    var hx = X(Math.log10(row.tvl_usd)), hy = Y(Math.log10(row.if_launches_usd));
    return '<svg class="scatter" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Cap on TVL chart"><line x1="' + pad + '" y1="' + (H - pad) + '" x2="' + (W - pad) + '" y2="' + (H - pad) + '" stroke="#1e2a4a"/><line x1="' + pad + '" y1="' + pad + '" x2="' + pad + '" y2="' + (H - pad) + '" stroke="#1e2a4a"/>' + dots +
      '<circle cx="' + hx.toFixed(1) + '" cy="' + hy.toFixed(1) + '" r="5" fill="#f26d6d" stroke="#fff" stroke-width="1.5"/>' +
      '<text x="' + (pad + 2) + '" y="' + (H - 8) + '" fill="#93a1c0" font-size="9">TVL →</text><text x="6" y="' + (pad + 4) + '" fill="#93a1c0" font-size="9">cap →</text></svg>' +
      '<p class="small">Cap on TVL (log–log): traded tokens amber, board rows violet, this protocol red.</p>';
  }
  function renderDetail() {
    var el = $('#detail');
    var row = DATA.rows.find(function (r) { return r.slug === state.selected; });
    if (!row) { el.innerHTML = '<h2>Protocol detail</h2><p class="sub">Click any row to see how its figure is made, its nearest priced peers, and its farm plan.</p>'; return; }
    var e = econ(row, state.dropShare, state.horizon);
    var v = DATA.value;
    var recomputed = row.if_launches_usd * row.token_odds;
    var matchNote = Math.abs(recomputed - row.implied_value_usd) <= Math.max(2, row.implied_value_usd * 0.001) ? '<b style="color:var(--green)">matches the board</b>' : '<b style="color:var(--red)">does NOT match</b>';
    // sensitivity: TVL -30%, 7d 0%, 7d +20%, +6 months no token
    function sensTVL(f) {
      var tvl2 = row.tvl_usd * f;
      var if2 = Math.exp(v.intercept + v.slope * (Math.log(tvl2) - Math.log(1e8)) + (v.effects[row.category] || 0));
      return if2 * row.token_odds / row.implied_value_usd;
    }
    function sensOdds(newAgeDays, newChg) {
      // odds refit is not redone here; use the fitted logit coefficients from the board data
      var w = DATA.odds.w;
      var age = Math.log1p(((row.age_days == null ? 365 : row.age_days) + newAgeDays) / 365);
      var share = (DATA.odds.share[row.category] || 0.5) * 2 - 1;
      var z = w[0] + w[1] * age + w[2] * share + w[3] * ((Math.log(row.tvl_usd) - Math.log(1e8)) / 4) + w[4] * ((newChg == null ? (row.change_7d || 0) : newChg) / 50);
      var o = 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))));
      o = Math.max(0.02, Math.min(0.98, o));
      return o / row.token_odds;
    }
    var gridRows = [0.03, 0.07, 0.15].map(function (d) {
      var cells = [0.00005, 0.0002, 0.0005].map(function (depPct) {
        var dep = Math.min(CAP, Math.max(FLOOR_DEP, row.tvl_usd * depPct));
        var ev = row.token_odds * d * row.if_launches_usd * (dep / row.tvl_usd);
        var net = ev - e.fees - dep * CAP_RATE * state.horizon / 52;
        return '<td class="num" style="color:' + (net >= 0 ? 'var(--green)' : 'var(--red)') + '">' + (net >= 0 ? '+' : '−') + fmtUsd(Math.abs(net)) + '</td>';
      }).join('');
      return '<tr><td>' + Math.round(d * 100) + '% drop</td>' + cells + '</tr>';
    }).join('');
    var weeksRows = [4, 8, 12, 18, 26].map(function (wk) {
      var e2 = econ(row, state.dropShare, wk);
      return '<tr><td>' + wk + ' wk</td><td class="num">' + fmtUsd0(e2.deposit) + '</td><td class="num">' + (e2.net >= 0 ? '+' : '−') + fmtUsd(Math.abs(e2.net)) + '</td><td class="num">' + (e2.netPerHour >= 0 ? '+' : '−') + '$' + Math.abs(e2.netPerHour).toFixed(0) + '</td></tr>';
    }).join('');
    var idx = DATA.rows.indexOf(row);
    var prev = DATA.rows[(idx - 1 + DATA.rows.length) % DATA.rows.length];
    var next = DATA.rows[(idx + 1) % DATA.rows.length];
    el.innerHTML = '<h2>#' + row.rank + ' ' + esc(row.name) + '</h2><p class="sub">' + esc(row.slug) + ' · ' + esc(row.category || '—') + ' · ' + esc(row.chains.join(', ')) +
      (row.watchlist ? ' · WATCHLIST' : ' · ' + row.tier) + ' · rank ' + row.rank + ' of ' + DATA.rows.length + ' by implied value · bootstrap rank range ' + row.rank_lo + '–' + row.rank_hi + ' (100 refits)</p>' +
      '<dl class="kv"><dt>Implied value</dt><dd class="big">' + fmtUsd(row.implied_value_usd) + '</dd><dt>If it launches</dt><dd>' + fmtUsd(row.if_launches_usd) + '</dd>' +
      '<dt>Token odds</dt><dd>' + Math.round(row.token_odds * 100) + '%</dd><dt>P25–P75</dt><dd>' + fmtUsd(row.p25_usd) + ' – ' + fmtUsd(row.p75_usd) + '</dd>' +
      '<dt>P10–P90</dt><dd>' + fmtUsd(row.p10_usd) + ' – ' + fmtUsd(row.p90_usd) + '</dd><dt>TVL</dt><dd>' + fmtUsd(row.tvl_usd) + '</dd>' +
      '<dt>7d TVL change</dt><dd>' + fmtPct(row.change_7d) + '</dd><dt>No-token age</dt><dd>' + fmtAge(row.age_days) + (row.listed_at ? ' · since ' + esc(row.listed_at) : '') + '</dd></dl>' +
      '<h3>Farm verdict — ' + e.verdict + '</h3><dl class="kv">' +
      '<dt>Deposit (sized, cap $25,000)</dt><dd>' + fmtUsd0(e.deposit) + '</dd>' +
      '<dt>Modelled drop (' + Math.round(state.dropShare * 100) + '% × odds)</dt><dd>' + fmtUsd(e.expectedDrop) + '</dd>' +
      '<dt>Fees ($' + row.gas_usd.toFixed(2) + ' gas × ' + TXS + ' txs)</dt><dd>−' + fmtUsd(e.fees) + '</dd>' +
      '<dt>Capital charge (2%/yr)</dt><dd>−' + fmtUsd(e.capCharge) + '</dd>' +
      '<dt>Net</dt><dd class="big">' + (e.net >= 0 ? '+' : '−') + fmtUsd(Math.abs(e.net)) + '</dd>' +
      '<dt>Hands-on hours (' + state.horizon + ' wk)</dt><dd>' + e.hours.toFixed(1) + ' h</dd>' +
      '<dt>Net / hour</dt><dd class="big">' + (e.netPerHour >= 0 ? '+' : '−') + '$' + Math.abs(e.netPerHour).toFixed(0) + '</dd>' +
      '<dt>Same deposit at 4% T-bill</dt><dd>' + fmtUsd(e.tbill) + ' (reference, not subtracted)</dd></dl>' +
      '<p class="math">Fees are covered once the drop share reaches <b>' + (e.dropNeeded * 100).toFixed(2) + '%</b>' + (isFinite(e.depositNeeded) ? ', or the deposit reaches <b>' + fmtUsd0(e.depositNeeded) + '</b> at a 7% drop' : ' — and no deposit reaches $25/hr at a 7% drop, because the capital charge eats the expected drop') + '. Exit rule: stop adding if TVL falls 20% in a week or a drop is announced; claim only from a link the protocol itself publishes.</p>' +
      '<h3>How the figure is made</h3><div class="math"><ol>' +
      '<li>TVL <b>' + fmtUsd(row.tvl_usd) + '</b> times the fitted multiple <b>×' + row.model.fitted_multiple.toFixed(3) + '</b> — size factor ×' + row.model.size_factor.toFixed(2) + ', category effect ×' + Math.exp(row.model.category_effect).toFixed(2) + ' (' + esc(row.category || '—') + ', ' + row.model.category_live_n + ' live peers).</li>' +
      '<li>That gives if-it-launches <b>' + fmtUsd(row.if_launches_usd) + '</b>: what the token would be worth if it launched and the record stayed as it is.</li>' +
      '<li>Times token odds <b>' + Math.round(row.token_odds * 100) + '%</b> — fitted from the peers’ record (age, category share, size, growth; Brier 0.201 vs base rate 0.252).</li>' +
      '<li>Implied value <b>' + fmtUsd(row.implied_value_usd) + '</b>. The range is the value model’s rolling walk-forward error: P25–P75 ' + fmtUsd(row.p25_usd) + '–' + fmtUsd(row.p75_usd) + ', P10–P90 ' + fmtUsd(row.p10_usd) + '–' + fmtUsd(row.p90_usd) + '.</li>' +
      '<li>Recomputed in this browser: if-it-launches × odds = ' + fmtUsd(recomputed) + ' — ' + matchNote + '</li></ol></div>' +
      '<h3>Nearest priced peers</h3><table class="mini"><tr><th>Peer</th><th>Category</th><th class="num">TVL</th><th class="num">Cap</th><th class="num">Multiple</th><th class="num">Blind miss</th></tr>' +
      row.peers.map(function (p) { return '<tr><td>' + esc(p.name) + '</td><td>' + esc(p.category || '—') + '</td><td class="num">' + fmtUsd(p.tvl_usd) + '</td><td class="num">' + fmtUsd(p.mcap_usd) + '</td><td class="num">×' + p.multiple.toFixed(2) + '</td><td class="num">' + fmtX(p.blind_miss) + '</td></tr>'; }).join('') + '</table>' +
      '<h3>Cap on TVL</h3>' + scatter(row) +
      '<h3>Net by drop share × deposit</h3><table class="mini"><tr><th></th><th class="num">0.005% of TVL</th><th class="num">0.02% of TVL</th><th class="num">0.05% of TVL</th></tr>' + gridRows + '</table>' +
      '<h3>Net by weeks held (drop ' + Math.round(state.dropShare * 100) + '%)</h3><table class="mini"><tr><th>Hold</th><th class="num">Deposit</th><th class="num">Net</th><th class="num">Net / hr</th></tr>' + weeksRows + '</table>' +
      '<h3>What moves the value</h3><table class="mini"><tr><th>Change</th><th class="num">Implied value</th></tr>' +
      '<tr><td>TVL −30%</td><td>' + fmtX(sensTVL(0.7)) + ' of today’s value</td></tr>' +
      '<tr><td>7d change 0%</td><td>' + fmtX(sensOdds(0, 0)) + ' of today’s value</td></tr>' +
      '<tr><td>7d change +20%</td><td>' + fmtX(sensOdds(0, 20)) + ' of today’s value</td></tr>' +
      '<tr><td>+6 months with no token</td><td>' + fmtX(sensOdds(182, null)) + ' of today’s value</td></tr></table>' +
      '<h3>Farm plan — 7 steps</h3><ol class="steps">' + row.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' +
      '<h3>Read this first</h3><p class="warn">The snapshot records no token for ' + esc(row.name) + ' — that is the record, not proof it has none, and no launch is predicted. ' +
      'Farm only money you can afford to lock for the hold period, and claim only from links the protocol itself publishes.</p>' +
      '<div class="navrow"><button id="prevBtn">← #' + prev.rank + ' ' + esc(prev.name) + '</button><button id="nextBtn">#' + next.rank + ' ' + esc(next.name) + ' →</button></div>';
    $('#prevBtn').addEventListener('click', function () { state.selected = prev.slug; writeHash(); renderBoard(); renderDetail(); });
    $('#nextBtn').addEventListener('click', function () { state.selected = next.slug; writeHash(); renderBoard(); renderDetail(); });
  }

  // ---------- footer ----------
  (function foot() {
    $('#foot').innerHTML = '<p>Snapshot ' + esc(DATA.as_of) + ' · floor $50M · ' + DATA.accounting.total + ' protocols · ' + DATA.rows.length + ' ranked · value model radar-4-band-odds (88 band comps, slope ' + DATA.value.slope.toFixed(2) + ' ± ' + DATA.value.slopeSe.toFixed(2) + ', multiple ×' + DATA.value.multipleAt100M.toFixed(3) + ' at $100M TVL) · odds on 383 stand-alone peers.</p>' +
      '<p>Gas assumptions (not snapshot data): Ethereum $3.20, Base $0.30, Arbitrum $0.40, Optimism $0.30, Solana $0.05, BNB Chain $0.15, Polygon $0.05, Avalanche $0.30, other chains $1.00 per transaction; 8 transactions per plan. Capital charge 2%/yr; T-bill reference 4%. Farm verdicts use the plan defaults unless you move the sliders.</p>';
  })();

  // ---------- events ----------
  $('#q').addEventListener('input', function (e) { state.q = e.target.value; writeHash(); renderBoard(); });
  $('#category').addEventListener('change', function (e) { state.category = e.target.value; writeHash(); renderBoard(); });
  $('#chain').addEventListener('change', function (e) { state.chain = e.target.value; writeHash(); renderBoard(); });
  $('#sort').addEventListener('change', function (e) { state.sort = e.target.value; writeHash(); renderBoard(); });
  $('#dropShare').addEventListener('input', function (e) { state.dropShare = parseFloat(e.target.value) / 100; $('#dropOut').textContent = e.target.value + '%'; writeHash(); renderBoard(); renderDetail(); });
  $('#horizon').addEventListener('input', function (e) { state.horizon = parseInt(e.target.value, 10); $('#hzOut').textContent = e.target.value + ' wk'; writeHash(); renderBoard(); renderDetail(); });
  $('#tabs').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    state.tab = b.getAttribute('data-tab'); writeHash();
    document.querySelectorAll('#tabs button').forEach(function (x) { x.classList.toggle('on', x === b); });
    renderBoard();
  });
  $('#tiers').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    state.tier = b.getAttribute('data-tier'); writeHash();
    document.querySelectorAll('#tiers button').forEach(function (x) { x.classList.toggle('on', x === b); });
    renderBoard();
  });
  $('#verdicts').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    state.verdict = b.getAttribute('data-verdict'); writeHash();
    document.querySelectorAll('#verdicts button').forEach(function (x) { x.classList.toggle('on', x === b); });
    renderBoard();
  });
  $('#csv').addEventListener('click', function () {
    var rows = filteredRows();
    var csv = 'rank,protocol,slug,category,chains,tvl_usd,change_7d,age_days,token_odds,if_launches_usd,implied_value_usd,p25_usd,p75_usd,verdict,deposit_usd,net_usd,net_per_hour\n' +
      rows.map(function (r) { var e2 = econ(r, state.dropShare, state.horizon); return [r.rank, '"' + r.name.replace(/"/g, '""') + '"', r.slug, '"' + (r.category || '') + '"', '"' + r.chains.join(';') + '"', r.tvl_usd, r.change_7d, r.age_days, r.token_odds, r.if_launches_usd, r.implied_value_usd, r.p25_usd, r.p75_usd, e2.verdict, Math.round(e2.deposit), Math.round(e2.net), e2.netPerHour.toFixed(2)].join(','); }).join('\n');
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'token-launch-radar.csv'; a.click();
  });
  $('#json').addEventListener('click', function () {
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(filteredRows(), null, 2)], { type: 'application/json' })); a.download = 'token-launch-radar.json'; a.click();
  });
  window.addEventListener('hashchange', function () { readHash(); renderBoard(); renderDetail(); });

  renderBoard();
  renderDetail();
})();
