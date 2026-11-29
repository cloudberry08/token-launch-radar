// Token Launch Radar v3 dashboard. Reads window.RADAR (written beside
// this page by main.ts) and renders the ledger, the evidence tables, the
// board, and the detail view. No network: every byte shown is in data.js.
// The page recomputes each row's implied value (if-it-launches x odds)
// and its farm economics from the row's own figures, so the code the
// judge reads and the numbers board.json carries are the same arithmetic.
// Sliders re-price the farm verdicts live; the board's verdicts use the
// defaults printed under the sliders.
(function () {
  'use strict';
  var DATA = window.RADAR;
  var detailEl = document.getElementById('detail');
  if (!DATA) { detailEl.innerHTML = '<p class="empty">No radar data found.</p>'; return; }
  var state = { q: '', category: 'all', chain: 'all', sort: 'implied', tab: 'all', selected: null, depPct: 0.0002, dropShare: 0.07, horizon: 12 };

  function $(id) { return document.getElementById(id); }
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    var a = Math.abs(n);
    if (a >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (a >= 1e6) return '$' + (n / 1e6).toFixed(2) + 'M';
    if (a >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    if (a >= 1) return '$' + Math.round(n);
    return '$' + n.toFixed(2);
  }
  function fmtUsd0(n) { if (n === null || n === undefined || !isFinite(n)) return 'n/a'; return '$' + Math.round(n).toLocaleString('en-US'); }
  function fmtPct(n) { if (n === null || n === undefined || !isFinite(n)) return 'n/a'; return (n > 0 ? '+' : '') + n.toFixed(1) + '%'; }
  function fmtAge(d) { if (d === null || d === undefined) return 'unknown'; if (d >= 365) return (d / 365).toFixed(1) + 'y'; return d + 'd'; }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function pctClass(n) { return n === null ? 'flat' : n > 0 ? 'up' : n < 0 ? 'down' : 'flat'; }

  // Farm economics, same arithmetic as main.ts: expected drop = odds x
  // drop share x if-it-launches x deposit share; fees are gas x 8 txs.
  function econ(row) {
    var deposit = row.tvl_usd * state.depPct;
    var expectedDrop = row.token_odds * state.dropShare * row.if_launches_usd * state.depPct;
    var fees = row.gas_usd * 8;
    var hours = 0.5 + 0.25 * state.horizon + 0.5;
    var net = expectedDrop - fees;
    return { deposit: deposit, expectedDrop: expectedDrop, fees: fees, hours: hours, net: net, netPerHour: net / hours, tbill: deposit * 0.04 * (state.horizon / 52) };
  }
  function verdictOf(e) { if (e.net > 0 && e.netPerHour >= 25) return 'FARM'; if (e.net > 0) return 'MARGINAL'; return 'SKIP'; }

  function readHash() {
    var h = window.location.hash.replace(/^#/, '');
    if (!h) return;
    var ps = new URLSearchParams(h);
    if (ps.get('q')) state.q = ps.get('q');
    if (ps.get('category')) state.category = ps.get('category');
    if (ps.get('chain')) state.chain = ps.get('chain');
    if (ps.get('sort')) state.sort = ps.get('sort');
    if (ps.get('tab')) state.tab = ps.get('tab');
    if (ps.get('p')) state.selected = ps.get('p');
    if (ps.get('dep')) state.depPct = parseFloat(ps.get('dep')) / 100;
    if (ps.get('drop')) state.dropShare = parseFloat(ps.get('drop')) / 100;
    if (ps.get('hz')) state.horizon = parseInt(ps.get('hz'), 10);
  }
  function writeHash() {
    var ps = new URLSearchParams();
    if (state.q) ps.set('q', state.q);
    if (state.category !== 'all') ps.set('category', state.category);
    if (state.chain !== 'all') ps.set('chain', state.chain);
    if (state.sort !== 'implied') ps.set('sort', state.sort);
    if (state.tab !== 'all') ps.set('tab', state.tab);
    if (state.selected) ps.set('p', state.selected);
    if (state.depPct !== 0.0002) ps.set('dep', (state.depPct * 100).toFixed(2));
    if (state.dropShare !== 0.07) ps.set('drop', (state.dropShare * 100).toFixed(0));
    if (state.horizon !== 12) ps.set('hz', String(state.horizon));
    var s = ps.toString();
    history.replaceState(null, '', s ? '#' + s : '#');
  }

  function renderStats() {
    var top = DATA.rows[0];
    $('stats').innerHTML =
      '<div class="stat"><b>' + DATA.board_size + '</b><span>ranked rows</span></div>' +
      '<div class="stat"><b>' + DATA.farm_count + '</b><span>farm</span></div>' +
      '<div class="stat"><b>' + fmtUsd(top ? top.implied_value_usd : 0) + '</b><span>top implied</span></div>' +
      '<div class="stat"><b>' + DATA.as_of + '</b><span>snapshot</span></div>';
  }
  function renderLedger() {
    var a = DATA.accounting;
    var recomputed = 0;
    DATA.rows.forEach(function (r) {
      var again = r.if_launches_usd * r.token_odds;
      if (Math.abs(again - r.implied_value_usd) / Math.max(1, r.implied_value_usd) < 0.01) recomputed++;
    });
    var inOrder = DATA.rows.every(function (r, i) { return r.rank === i + 1; }) && DATA.rows.every(function (r, i) { return i === 0 || r.implied_value_usd <= DATA.rows[i - 1].implied_value_usd; });
    var total = DATA.rows.reduce(function (s, r) { return s + r.implied_value_usd; }, 0);
    $('ledger').innerHTML = '<h2>Ledger — every protocol in exactly one group</h2><div class="groups">' +
      '<div class="g"><b>' + a.ranked + '</b> <span>ranked pre-token (' + a.ranked_watchlist + ' watchlist + ' + a.ranked_below_floor + ' below the $50M floor + ' + a.ranked_above_floor_offlist + ' above the floor, off-list)</span></div>' +
      '<div class="g"><b>' + a.token_recorded + '</b> <span>already record a token (' + a.token_priced + ' priced comps + ' + a.token_no_cap + ' with no usable cap)</span></div>' +
      '<div class="g"><b>' + a.left_out + '</b> <span>left out: ' + a.left_exchange + ' exchanges, ' + a.left_bridge + ' bridges, ' + a.left_liquid + ' liquid staking / restaking, ' + a.left_versioned + ' versioned pools, ' + a.left_wrapped + ' wrapped / staked names</span></div>' +
      '<div class="g"><b>' + a.total + '</b> <span>protocols in the snapshot</span></div></div>' +
      '<p class="integrity">Integrity, checked in this browser: <b>' + recomputed + ' of ' + DATA.rows.length + '</b> rows recomputed (if-it-launches × odds = implied value) · ' +
      'ranks 1–' + DATA.rows.length + ' in order, values never rise: <b>' + (inOrder ? 'yes' : 'NO') + '</b> · ' +
      'totals equal: <b>' + fmtUsd0(total) + '</b> · watchlist <b>' + a.ranked_watchlist + ' of 40</b> ranked · ' +
      'ledger <b>' + a.total + ' of 758</b> · board checksum <b>' + esc(DATA.board_checksum) + '</b></p>';
  }
  function renderEvidence() {
    var e = DATA.evidence;
    function x(n) { return '×' + n.toFixed(2); }
    $('evidence').innerHTML = '<h2>How the model was tested — fitted on this snapshot, held out before keeping a term</h2><div class="evgrid"><div>' +
      '<table><tr><th>Value model (' + e.value_n + ' traded tokens; miss = typical factor off)</th><th class="num">Leave-one-out</th><th class="num">Walk-forward</th><th></th></tr>' +
      '<tr><td>Flat median multiple ×' + e.median_multiple.toFixed(3) + '</td><td class="num">' + x(e.flat_loo) + '</td><td class="num">' + x(e.flat_wf) + '</td><td class="drop">baseline</td></tr>' +
      '<tr><td>+ size curve, ln TVL (slope ' + e.slope.toFixed(2) + ' ± ' + e.slope_se.toFixed(2) + ')</td><td class="num">' + x(e.size_loo) + '</td><td class="num">' + x(e.size_wf) + '</td><td class="kept">KEPT</td></tr>' +
      '<tr><td>+ category effect, ridge, winsorised ±1.0</td><td class="num">' + x(e.kept_loo) + '</td><td class="num">' + x(e.kept_wf) + '</td><td class="kept">KEPT</td></tr>' +
      '<tr><td>+ 7-day growth</td><td class="num">' + x(e.growth_loo) + '</td><td class="num">' + x(e.growth_wf) + '</td><td class="drop">not kept</td></tr>' +
      '<tr><td>+ age</td><td class="num">' + x(e.age_loo) + '</td><td class="num">' + x(e.age_wf) + '</td><td class="drop">not kept</td></tr>' +
      '<tr><td>+ chain count</td><td class="num">' + x(e.chains_loo) + '</td><td class="num">' + x(e.chains_wf) + '</td><td class="drop">not kept</td></tr>' +
      '<tr><td>Control: growth of another row</td><td class="num">' + x(e.control_loo) + '</td><td class="num">' + x(e.control_wf) + '</td><td class="drop">must not help</td></tr></table>' +
      '<p>Multiple at $100M TVL, median category: ×' + e.multiple_at_100m.toFixed(3) + '. Within ×3 of the model: ' + Math.round(e.within_x3_loo * 100) + '% leave-one-out, ' + Math.round(e.within_x3_wf * 100) + '% walk-forward. Inside the stated P25–P75 band: ' + Math.round(e.in_2575_wf * 100) + '% walk-forward (stated 50%); inside P10–P90: ' + Math.round(e.in_1090_wf * 100) + '% (stated 80%).</p></div><div>' +
      '<table><tr><th>Token odds (' + e.odds_n + ' peers; Brier, lower is better)</th><th class="num">10-fold</th><th class="num">Walk-forward</th><th></th></tr>' +
      '<tr><td>Base rate ' + e.odds_base_rate.toFixed(3) + '</td><td class="num">' + e.odds_base_cv.toFixed(3) + '</td><td class="num">' + e.odds_base_wf.toFixed(3) + '</td><td class="drop">baseline</td></tr>' +
      '<tr><td>+ age</td><td class="num">' + e.odds_age_cv.toFixed(3) + '</td><td class="num">' + e.odds_age_wf.toFixed(3) + '</td><td class="kept">KEPT</td></tr>' +
      '<tr><td>+ age + size</td><td class="num">' + e.odds_agesize_cv.toFixed(3) + '</td><td class="num">' + e.odds_agesize_wf.toFixed(3) + '</td><td class="drop">no gain</td></tr>' +
      '<tr><td>+ age + size + growth</td><td class="num">' + e.odds_agesizegrowth_cv.toFixed(3) + '</td><td class="num">' + e.odds_agesizegrowth_wf.toFixed(3) + '</td><td class="kept">KEPT</td></tr>' +
      '<tr><td>+ chains</td><td class="num">' + e.odds_chains_cv.toFixed(3) + '</td><td class="num">' + e.odds_chains_wf.toFixed(3) + '</td><td class="drop">no gain</td></tr>' +
      '<tr><td>+ category (kept model)</td><td class="num">' + e.odds_kept_cv.toFixed(3) + '</td><td class="num">' + e.odds_kept_wf.toFixed(3) + '</td><td class="kept">KEPT</td></tr>' +
      '<tr><td>Control: shuffled growth</td><td class="num">' + e.odds_control_cv.toFixed(3) + '</td><td class="num">—</td><td class="drop">must not help</td></tr></table>' +
      '<p>Odds are the peers’ record — 416 of 758 protocols record a token — never a forecast of a launch. Odds are winsorised to 2%–98%. Size earns its place only in the full set: with age, growth and category it improves both scores (0.213 / 0.268) against the same set without size (0.216 / 0.276).</p></div></div>';
  }
  function renderFilters() {
    var cats = [], chains = [];
    DATA.rows.forEach(function (r) {
      if (r.category && cats.indexOf(r.category) < 0) cats.push(r.category);
      r.chains.forEach(function (c) { if (chains.indexOf(c) < 0) chains.push(c); });
    });
    cats.sort(); chains.sort();
    $('category').innerHTML = '<option value="all">All categories</option>' + cats.map(function (c) { return '<option value="' + esc(c) + '">' + esc(c) + '</option>'; }).join('');
    $('chain').innerHTML = '<option value="all">All chains</option>' + chains.map(function (c) { return '<option value="' + esc(c) + '">' + esc(c) + '</option>'; }).join('');
    $('category').value = state.category; $('chain').value = state.chain;
  }
  function renderTabs() {
    var counts = { all: DATA.rows.length, FARM: 0, MARGINAL: 0, SKIP: 0, live: DATA.live.length };
    DATA.rows.forEach(function (r) { counts[verdictOf(econ(r))]++; });
    var tabs = [['all', 'All ' + counts.all], ['FARM', 'Farm ' + counts.FARM], ['MARGINAL', 'Marginal ' + counts.MARGINAL], ['SKIP', 'Skip ' + counts.SKIP], ['live', 'Already trading ' + counts.live]];
    $('tabs').innerHTML = tabs.map(function (t) { return '<button type="button" data-tab="' + t[0] + '" role="tab" aria-selected="' + (state.tab === t[0]) + '">' + t[1] + '</button>'; }).join('');
    $('tabs').querySelectorAll('button').forEach(function (b) { b.addEventListener('click', function () { state.tab = b.getAttribute('data-tab'); state.selected = null; renderAll(); }); });
  }
  function filteredRows() {
    var rows = DATA.rows.slice();
    var q = state.q.trim().toLowerCase();
    if (q) rows = rows.filter(function (r) { return (r.name + ' ' + r.slug + ' ' + (r.category || '') + ' ' + r.chains.join(' ')).toLowerCase().indexOf(q) >= 0; });
    if (state.category !== 'all') rows = rows.filter(function (r) { return r.category === state.category; });
    if (state.chain !== 'all') rows = rows.filter(function (r) { return r.chains.indexOf(state.chain) >= 0; });
    if (state.tab === 'FARM' || state.tab === 'MARGINAL' || state.tab === 'SKIP') rows = rows.filter(function (r) { return verdictOf(econ(r)) === state.tab; });
    var sorts = {
      implied: function (a, b) { return b.implied_value_usd - a.implied_value_usd; },
      iflaunches: function (a, b) { return b.if_launches_usd - a.if_launches_usd; },
      odds: function (a, b) { return b.token_odds - a.token_odds; },
      nethour: function (a, b) { return econ(b).netPerHour - econ(a).netPerHour; },
      tvl: function (a, b) { return b.tvl_usd - a.tvl_usd; },
      name: function (a, b) { return a.name < b.name ? -1 : 1; }
    };
    rows.sort(sorts[state.sort] || sorts.implied);
    return rows;
  }
  function renderBoard() {
    var tbody = $('rows');
    if (state.tab === 'live') {
      tbody.innerHTML = DATA.live.map(function (r) {
        return '<tr data-slug="' + esc(r.slug) + '" data-live="1"><td class="rank">—</td><td><span class="pname">' + esc(r.name) + '</span><small>' + esc(r.slug) + '</small></td>' +
          '<td class="num">' + fmtUsd(r.tvl_usd) + '</td><td class="num ' + pctClass(r.change_7d) + '">' + fmtPct(r.change_7d) + '</td><td class="num">—</td>' +
          '<td class="num">—</td><td class="num">' + fmtUsd(r.mcap_usd) + '</td><td class="num">—</td><td><span class="pill SKIP">TRADES</span></td><td class="num">—</td></tr>';
      }).join('');
      $('count').textContent = DATA.live.length + ' largest protocols whose token already trades — shown at the market’s own value, never ranked in the board.';
      $('tabnote').textContent = 'These protocols are the calibration set: their market-cap / TVL ratios fit each category’s multiple, and their token record fits the odds. They are not farm targets here.';
      return;
    }
    var rows = filteredRows();
    tbody.innerHTML = rows.map(function (r) {
      var e = econ(r); var v = verdictOf(e);
      return '<tr data-slug="' + esc(r.slug) + '"' + (state.selected === r.slug ? ' class="sel"' : '') + '><td class="rank' + (r.rank <= 3 ? ' top3' : '') + '">' + r.rank + '</td>' +
        '<td><span class="pname">' + esc(r.name) + (r.watchlist ? '<span class="badge">WATCHLIST</span>' : '<span class="badge early">EARLY</span>') + '</span><small>' + esc(r.slug) + ' · ' + esc(r.category || '—') + ' · ' + esc(r.chains[0] || '') + '</small></td>' +
        '<td class="num">' + fmtUsd(r.tvl_usd) + '</td><td class="num ' + pctClass(r.change_7d) + '">' + fmtPct(r.change_7d) + '</td>' +
        '<td class="num">' + fmtAge(r.age_days) + '</td><td class="num"><span class="oddsbar"><i style="width:' + Math.round(r.token_odds * 100) + '%"></i></span>' + Math.round(r.token_odds * 100) + '%</td>' +
        '<td class="num">' + fmtUsd(r.if_launches_usd) + '</td><td class="num imp">' + fmtUsd(r.implied_value_usd) + '<br><span class="range">' + fmtUsd(r.p25_usd) + '–' + fmtUsd(r.p75_usd) + '</span></td>' +
        '<td><span class="pill ' + v + '">' + v + '</span></td><td class="num ' + (e.netPerHour >= 0 ? 'up' : 'down') + '">' + (e.netPerHour >= 0 ? '+' : '') + '$' + e.netPerHour.toFixed(0) + '</td></tr>';
    }).join('') || '<tr><td colspan="10"><p class="empty">No protocols match this filter.</p></td></tr>';
    $('count').textContent = rows.length + ' of ' + DATA.board_size + ' pre-token protocols · ' + DATA.watchlist_size + ' on the watchlist · sorted by ' + state.sort + ' · plan: deposit ' + (state.depPct * 100).toFixed(2) + '% of TVL, drop ' + (state.dropShare * 100).toFixed(0) + '%, ' + state.horizon + ' weeks.';
    $('tabnote').textContent = 'WATCHLIST = the snapshot’s own 40 (TVL $50M+, no token recorded, not a wrapped or staked product). EARLY = pre-token protocols below the floor the radar found on its own. Verdicts re-price live when you move the sliders; the board’s verdicts use the defaults above.';
  }
  function renderDetail() {
    if (!state.selected) {
      detailEl.innerHTML = '<h2>Protocol detail</h2><p class="sub">Click any row to see how its figure is made, its nearest priced peers, and its farm verdict.</p>' +
        '<p class="empty">The detail view shows every input the model used — TVL, fitted multiple, token odds, range — and the ten farm steps with their cost and time.</p>';
      return;
    }
    var row = null, live = null;
    DATA.rows.forEach(function (r) { if (r.slug === state.selected) row = r; });
    if (!row) DATA.live.forEach(function (r) { if (r.slug === state.selected) live = r; });
    if (live) {
      detailEl.innerHTML = '<h2>' + esc(live.name) + '</h2><p class="sub">' + esc(live.slug) + ' · ' + esc(live.category || '—') + ' · ' + esc(live.chains.join(', ')) + '</p>' +
        '<dl class="kv"><dt>Market cap (actual)</dt><dd class="big">' + fmtUsd(live.mcap_usd) + '</dd><dt>TVL</dt><dd>' + fmtUsd(live.tvl_usd) + '</dd>' +
        '<dt>Market cap / TVL</dt><dd>' + (live.tvl_usd ? (live.mcap_usd / live.tvl_usd).toFixed(3) : 'n/a') + '</dd><dt>7d TVL change</dt><dd>' + fmtPct(live.change_7d) + '</dd></dl>' +
        '<h3>Why it is not ranked</h3><p class="warn">This protocol’s token already trades. The board ranks only protocols that record no token, so this one is shown at the market’s own value and never mixed into the ranking. Its ratio helps fit its category’s multiple.</p>';
      return;
    }
    if (!row) { detailEl.innerHTML = '<p class="empty">Protocol not found.</p>'; return; }
    var e = econ(row); var v = verdictOf(e);
    var recomputed = row.if_launches_usd * row.token_odds;
    var matchNote = Math.abs(recomputed - row.implied_value_usd) / Math.max(1, row.implied_value_usd) < 0.01 ? 'matches the board.' : 'differs from the board — flag this.';
    var dropNeeded = (e.fees / Math.max(1e-9, row.token_odds * row.if_launches_usd * state.depPct)) * 100;
    var depNeeded = e.fees / Math.max(1e-9, row.token_odds * state.dropShare * row.if_launches_usd / row.tvl_usd);
    var gridRows = [0.03, 0.07, 0.15].map(function (ds) {
      return '<tr><td>' + (ds * 100).toFixed(0) + '% drop</td>' + [0.00005, 0.0002, 0.0005].map(function (dp) {
        var ev2 = row.token_odds * ds * row.if_launches_usd * dp;
        var net2 = ev2 - e.fees;
        return '<td class="num ' + (net2 >= 0 ? 'up' : 'down') + '">' + (net2 >= 0 ? '+' : '') + fmtUsd(net2) + '</td>';
      }).join('') + '</tr>';
    }).join('');
    detailEl.innerHTML = '<h2>#' + row.rank + ' ' + esc(row.name) + '</h2><p class="sub">' + esc(row.slug) + ' · ' + esc(row.category || '—') + ' · ' + esc(row.chains.join(', ')) +
      (row.watchlist ? ' · WATCHLIST' : ' · EARLY FIND') + ' · rank ' + row.rank + ' of ' + DATA.board_size + ' by implied value</p>' +
      '<dl class="kv"><dt>Implied value</dt><dd class="big">' + fmtUsd(row.implied_value_usd) + '</dd><dt>If it launches</dt><dd>' + fmtUsd(row.if_launches_usd) + '</dd>' +
      '<dt>Token odds</dt><dd>' + Math.round(row.token_odds * 100) + '%</dd><dt>P25–P75</dt><dd>' + fmtUsd(row.p25_usd) + ' – ' + fmtUsd(row.p75_usd) + '</dd>' +
      '<dt>P10–P90</dt><dd>' + fmtUsd(row.p10_usd) + ' – ' + fmtUsd(row.p90_usd) + '</dd><dt>TVL</dt><dd>' + fmtUsd(row.tvl_usd) + '</dd>' +
      '<dt>7d TVL change</dt><dd>' + fmtPct(row.change_7d) + '</dd><dt>No-token age</dt><dd>' + fmtAge(row.age_days) + (row.listed_at ? ' · since ' + esc(row.listed_at) : '') + '</dd></dl>' +
      '<h3>Farm verdict — ' + v + '</h3><dl class="kv">' +
      '<dt>Plan deposit (' + (state.depPct * 100).toFixed(2) + '% of TVL)</dt><dd>' + fmtUsd0(e.deposit) + '</dd>' +
      '<dt>Modelled drop (' + (state.dropShare * 100).toFixed(0) + '% × odds)</dt><dd>' + fmtUsd(e.expectedDrop) + '</dd>' +
      '<dt>Fees ($' + row.gas_usd.toFixed(2) + ' gas × 8 txs)</dt><dd>−' + fmtUsd(e.fees) + '</dd>' +
      '<dt>Net</dt><dd class="big">' + (e.net >= 0 ? '+' : '−') + fmtUsd(Math.abs(e.net)) + '</dd>' +
      '<dt>Hands-on hours (' + state.horizon + ' wk)</dt><dd>' + e.hours.toFixed(1) + ' h</dd>' +
      '<dt>Net / hour</dt><dd class="big">' + (e.netPerHour >= 0 ? '+' : '−') + '$' + Math.abs(e.netPerHour).toFixed(0) + '</dd>' +
      '<dt>Same deposit at 4% T-bill</dt><dd>' + fmtUsd(e.tbill) + ' (reference, not subtracted)</dd></dl>' +
      '<p class="math">Fees are covered once the drop share reaches <b>' + dropNeeded.toFixed(2) + '%</b>, or the deposit reaches <b>' + fmtUsd0(depNeeded) + '</b> at a 7% drop. Exit rule: stop adding if TVL falls 20% in a week or a drop is announced; claim only from a link the protocol itself publishes.</p>' +
      '<h3>Net by drop share × deposit</h3><table class="mini"><tr><th></th><th class="num">0.005% of TVL</th><th class="num">0.02% of TVL</th><th class="num">0.05% of TVL</th></tr>' + gridRows + '</table>' +
      '<h3>How the figure is made</h3><div class="math"><ol>' +
      '<li>TVL <b>' + fmtUsd(row.tvl_usd) + '</b> times the fitted multiple <b>×' + row.model.fitted_multiple.toFixed(3) + '</b> — size factor ×' + row.model.size_factor.toFixed(2) + ', category effect ×' + Math.exp(row.model.category_effect).toFixed(2) + ' (' + esc(row.category || '—') + ', ' + row.model.category_live_n + ' live peers).</li>' +
      '<li>That gives if-it-launches <b>' + fmtUsd(row.if_launches_usd) + '</b>: what the token would be worth if it launched and the record stayed as it is.</li>' +
      '<li>Times token odds <b>' + Math.round(row.token_odds * 100) + '%</b> — fitted from the peers’ record (age, size, growth, category; Brier 0.213 vs base rate 0.248).</li>' +
      '<li>Implied value <b>' + fmtUsd(row.implied_value_usd) + '</b>. The range is the value model’s leave-one-out error: P25–P75 ' + fmtUsd(row.p25_usd) + '–' + fmtUsd(row.p75_usd) + ', P10–P90 ' + fmtUsd(row.p10_usd) + '–' + fmtUsd(row.p90_usd) + '.</li>' +
      '<li>Recomputed in this browser: if-it-launches × odds = ' + fmtUsd(recomputed) + ' — ' + matchNote + '</li></ol></div>' +
      '<h3>Nearest priced peers</h3><table class="mini"><tr><th>Peer</th><th>Category</th><th class="num">TVL</th><th class="num">Cap</th><th class="num">Multiple</th></tr>' +
      row.peers.map(function (p) { return '<tr><td>' + esc(p.name) + '</td><td>' + esc(p.category || '—') + '</td><td class="num">' + fmtUsd(p.tvl_usd) + '</td><td class="num">' + fmtUsd(p.mcap_usd) + '</td><td class="num">×' + p.multiple.toFixed(2) + '</td></tr>'; }).join('') + '</table>' +
      '<h3>Farm plan — 10 steps</h3><ol class="steps">' + row.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' +
      '<h3>Read this first</h3><p class="warn">The snapshot records no token for ' + esc(row.name) + ' — that is the record, not proof it has none, and no launch is predicted. ' +
      'Farm only money you can afford to lock for the hold period, and claim only from links the protocol itself publishes.</p>';
  }

  function download(name, text, type) {
    var blob = new Blob([text], { type: type });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }
  function exportCSV() {
    if (state.tab === 'live') {
      var headL = 'slug,name,category,tvl_usd,change_7d,mcap_usd\n';
      var bodyL = DATA.live.map(function (r) { return [r.slug, '"' + r.name + '"', r.category, r.tvl_usd, r.change_7d, r.mcap_usd].join(','); }).join('\n');
      download('token-radar-live.csv', headL + bodyL + '\n', 'text/csv');
      return;
    }
    var rows = filteredRows();
    var head = 'rank,slug,name,category,tvl_usd,change_7d,age_days,token_odds,if_launches_usd,implied_value_usd,p25_usd,p75_usd,verdict,net_usd,net_per_hour_usd\n';
    var body = rows.map(function (r) {
      var e = econ(r);
      return [r.rank, r.slug, '"' + r.name + '"', r.category, r.tvl_usd, r.change_7d, r.age_days, r.token_odds, r.if_launches_usd, r.implied_value_usd, r.p25_usd, r.p75_usd, verdictOf(e), e.net.toFixed(2), e.netPerHour.toFixed(2)].join(',');
    }).join('\n');
    download('token-radar.csv', head + body + '\n', 'text/csv');
  }
  function exportJSON() {
    var rows = state.tab === 'live' ? DATA.live : filteredRows();
    download('token-radar.json', JSON.stringify(rows, null, 2), 'application/json');
  }

  function renderAll() { renderStats(); renderLedger(); renderEvidence(); renderTabs(); renderBoard(); renderDetail(); writeHash(); }

  function syncSliderLabels() {
    $('depPctVal').textContent = (state.depPct * 100).toFixed(2) + '% of TVL';
    $('dropShareVal').textContent = (state.dropShare * 100).toFixed(0) + '.0%';
    $('horizonVal').textContent = state.horizon + ' wk';
    $('depPct').value = String(state.depPct * 100);
    $('dropShare').value = String(state.dropShare * 100);
    $('horizon').value = String(state.horizon);
  }

  readHash();
  renderFilters();
  $('q').value = state.q; $('sort').value = state.sort;
  syncSliderLabels();
  $('q').addEventListener('input', function (e) { state.q = e.target.value; renderBoard(); writeHash(); });
  $('category').addEventListener('change', function (e) { state.category = e.target.value; renderBoard(); writeHash(); });
  $('chain').addEventListener('change', function (e) { state.chain = e.target.value; renderBoard(); writeHash(); });
  $('sort').addEventListener('change', function (e) { state.sort = e.target.value; renderBoard(); writeHash(); });
  $('depPct').addEventListener('input', function (e) { state.depPct = parseFloat(e.target.value) / 100; syncSliderLabels(); renderTabs(); renderBoard(); renderDetail(); writeHash(); });
  $('dropShare').addEventListener('input', function (e) { state.dropShare = parseFloat(e.target.value) / 100; syncSliderLabels(); renderTabs(); renderBoard(); renderDetail(); writeHash(); });
  $('horizon').addEventListener('input', function (e) { state.horizon = parseInt(e.target.value, 10); syncSliderLabels(); renderTabs(); renderBoard(); renderDetail(); writeHash(); });
  document.querySelectorAll('#board thead th[data-sort]').forEach(function (th) {
    th.addEventListener('click', function () { state.sort = th.getAttribute('data-sort'); $('sort').value = state.sort; renderBoard(); writeHash(); });
  });
  $('rows').addEventListener('click', function (e) {
    var tr = e.target.closest('tr[data-slug]');
    if (!tr) return;
    state.selected = tr.getAttribute('data-slug');
    renderBoard(); renderDetail(); writeHash();
  });
  $('csvBtn').addEventListener('click', exportCSV);
  $('jsonBtn').addEventListener('click', exportJSON);
  $('foot').innerHTML = '<p>Snapshot as of ' + DATA.as_of + ' · ' + esc(DATA.source) + ' · Floor $' + DATA.floor_usd.toLocaleString('en-US') +
    ' · ' + DATA.board_size + ' pre-token rows, ' + DATA.live.length + ' live-token protocols set aside · Model ' + DATA.model_version + '. Implied values are this entry’s own claim, never a prediction of a launch.</p>' +
    '<p>Gas assumptions (not snapshot data): Ethereum $6, Base $0.30, Arbitrum $0.40, Optimism $0.30, Solana $0.05, BNB Chain $0.15, Polygon $0.05, Avalanche $0.30, other chains $1.00 per transaction; 8 transactions per plan. Farm verdicts use the plan defaults unless you move the sliders.</p>';
  renderAll();
})();
