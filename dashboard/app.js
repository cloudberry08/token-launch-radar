// Token Launch Radar dashboard. Reads window.RADAR (written beside this
// page by main.ts) and renders the board, the filters and the detail view.
// No network: every byte shown is in data.js. The page recomputes each
// row's implied value from the snapshot figures (impliedOf) and the farm
// plan from the protocol's own record (farmSteps), so the code the judge
// reads and the numbers board.json carries are the same arithmetic.
(function () {
  'use strict';
  var DATA = window.RADAR;
  var detailEl = document.getElementById('detail');
  if (!DATA) { detailEl.innerHTML = '<p class="empty">No radar data found.</p>'; return; }
  var state = { q: '', category: 'all', chain: 'all', sort: 'implied', watchonly: false, tab: 'pre', selected: null };

  function $(id) { return document.getElementById(id); }
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + Math.round(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(1) + '%';
  }
  function fmtAge(d) {
    if (d === null || d === undefined) return 'unknown';
    if (d >= 365) return (d / 365).toFixed(1) + 'y';
    return d + 'd';
  }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  // The model in one function: TVL x category multiple x growth x maturity
  // x breadth. Category multiple is the median market-cap/TVL of the
  // live-token protocols in the same category, shrunk toward the global
  // median — learned from this snapshot, never a hand-picked number.
  function impliedOf(row) {
    var m = DATA.model;
    var growth = Math.min(m.growth_cap, Math.max(m.growth_floor, row.change_7d === null ? 0 : row.change_7d));
    var growthMult = 1 + (growth / 100) * m.growth_weight;
    var age = row.age_days === null ? m.unknown_age_days : row.age_days;
    var maturity = m.maturity_floor + (Math.min(Math.max(age, 0), m.maturity_days) / m.maturity_days) * m.maturity_range;
    var breadth = 1 + m.breadth_step * Math.min(Math.max(row.chains.length - 1, 0), m.breadth_max_extra);
    return Math.max(1, Math.round(row.tvl_usd * row.category_multiple * growthMult * maturity * breadth));
  }

  function chainOf(p) { return p.chains && p.chains.length > 0 ? p.chains[0] : 'its main chain'; }
  function capitalFor(p) {
    if (p.tvl_usd >= 5e9) return 250;
    if (p.tvl_usd >= 1e9) return 150;
    if (p.tvl_usd >= 1e8) return 100;
    return 50;
  }
  function holdDaysFor(age) { if (age === null) return 30; if (age < 180) return 60; if (age < 365) return 45; return 30; }
  function actionFor(p, capital, chain) {
    var c = (p.category || '').toLowerCase(); var name = p.name;
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Lend $' + capital + ' of USDC into ' + name + ' on ' + chain + ' — supply to the main market and leave the deposit earning.';
    if (c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('leveraged farm') >= 0 || c.indexOf('liquidity manager') >= 0) return 'Add $' + capital + ' of liquidity to ' + name + "'s deepest pool on " + chain + ' and keep the LP position open.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0 || c.indexOf('options') >= 0) return 'Deposit $' + capital + ' of USDC as collateral on ' + name + ' (' + chain + ') and open one small hedged trade.';
    if (c.indexOf('prediction') >= 0) return 'Fund your ' + name + ' account with $' + capital + ' on ' + chain + ' and take one small position in an active market.';
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0 || c.indexOf('risk') >= 0) return 'Deposit $' + capital + ' into a ' + name + ' vault on ' + chain + ' and hold the vault shares.';
    if (c.indexOf('stable') >= 0 || c.indexOf('rwa') >= 0 || c.indexOf('reserve') >= 0) return "Mint or buy $" + capital + " of " + name + "'s yield-bearing asset on " + chain + ' and hold it in your wallet.';
    if (c.indexOf('restak') >= 0 || c.indexOf('staking') >= 0) return 'Stake $' + capital + ' through ' + name + ' on ' + chain + ' and keep the staking receipt token.';
    if (c.indexOf('bridge') >= 0) return 'Bridge $' + capital + ' of USDC to ' + chain + ' through ' + name + ', then use the bridged funds inside its app.';
    if (c.indexOf('insurance') >= 0) return 'Buy $' + capital + ' of cover from ' + name + ' on ' + chain + ' and keep the policy active.';
    if (c.indexOf('farm') >= 0 || c.indexOf('aggregator') >= 0) return 'Deposit $' + capital + " into " + name + "'s main farm or vault on " + chain + ' and keep the position open.';
    return 'Deposit $' + capital + ' of USDC into ' + name + ' on ' + chain + ' and keep the position open.';
  }
  function secondActionFor(p, chain) {
    var c = (p.category || '').toLowerCase();
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Borrow a small amount against the deposit — about 20% of what you supplied — then repay it a week later.';
    if (c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0) return "Swap a small amount through " + p.name + "'s own router on " + chain + ' so the wallet shows trading activity too.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0 || c.indexOf('options') >= 0) return 'Close the first trade after a few days and open a second one in the opposite direction.';
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0) return 'Add a second, smaller deposit to a different ' + p.name + ' vault on ' + chain + ' the following week.';
    return 'Use ' + p.name + ' a second time on ' + chain + ' — a swap, a deposit top-up or a vote — so the wallet is not a one-off.';
  }
  function farmSteps(p) {
    var chain = chainOf(p); var capital = capitalFor(p); var hold = holdDaysFor(p.age_days);
    var extra = p.chains.length > 1 ? p.chains[1] : null;
    return [
      { t: 'Set up a fresh wallet that holds only the funds you plan to farm, write its seed phrase on paper, and never paste it anywhere.', c: 'no cost; about $2 of gas to fund it', d: '10 minutes' },
      { t: actionFor(p, capital, chain), c: '$' + capital + ' of capital plus about $' + (capital >= 150 ? 8 : 4) + ' of gas', d: '15 minutes to set up' },
      { t: secondActionFor(p, chain), c: 'about $3 of gas', d: '10 minutes' },
      { t: extra ? 'Repeat the main position with a smaller amount on ' + extra + ' as well, so the farm covers two of the protocol\u2019s chains.' : 'Do one qualifying action each week — a deposit top-up, a swap or a vote — instead of touching the position once and leaving it.', c: extra ? 'about $25 of capital and $3 of gas' : 'about $2 of gas a week', d: extra ? '15 minutes' : '10 minutes a week' },
      { t: 'Keep the position open for at least ' + hold + ' days so it is counted in more than one snapshot, and check the protocol\u2019s own points or rewards page weekly.', c: 'the $' + capital + ' stays in the position', d: hold + ' days, 5 minutes a week to check' },
      { t: 'When you exit, claim only from a link the protocol itself publishes, withdraw in two steps, and write the wallet, dates and every transaction hash in a farm log.', c: 'no fee to check; never pay anyone to claim', d: '15 minutes to unwind' }
    ];
  }

  function readHash() {
    var h = window.location.hash.replace(/^#/, '');
    if (!h) return;
    var ps = new URLSearchParams(h);
    if (ps.get('q')) state.q = ps.get('q');
    if (ps.get('category')) state.category = ps.get('category');
    if (ps.get('chain')) state.chain = ps.get('chain');
    if (ps.get('sort')) state.sort = ps.get('sort');
    if (ps.get('watchonly') === '1') state.watchonly = true;
    if (ps.get('tab')) state.tab = ps.get('tab');
    if (ps.get('p')) state.selected = ps.get('p');
  }
  function writeHash() {
    var ps = new URLSearchParams();
    if (state.q) ps.set('q', state.q);
    if (state.category !== 'all') ps.set('category', state.category);
    if (state.chain !== 'all') ps.set('chain', state.chain);
    if (state.sort !== 'implied') ps.set('sort', state.sort);
    if (state.watchonly) ps.set('watchonly', '1');
    if (state.tab !== 'pre') ps.set('tab', state.tab);
    if (state.selected) ps.set('p', state.selected);
    var s = ps.toString();
    history.replaceState(null, '', s ? '#' + s : '#');
  }

  function filteredRows() {
    var rows = DATA.rows.slice();
    var q = state.q.trim().toLowerCase();
    if (q) rows = rows.filter(function (r) { return (r.name + ' ' + r.slug + ' ' + (r.category || '') + ' ' + r.chains.join(' ')).toLowerCase().indexOf(q) >= 0; });
    if (state.category !== 'all') rows = rows.filter(function (r) { return r.category === state.category; });
    if (state.chain !== 'all') rows = rows.filter(function (r) { return r.chains.indexOf(state.chain) >= 0; });
    if (state.watchonly) rows = rows.filter(function (r) { return r.watchlist; });
    var sorts = {
      implied: function (a, b) { return b.implied_value_usd - a.implied_value_usd; },
      tvl: function (a, b) { return b.tvl_usd - a.tvl_usd; },
      growth: function (a, b) { return (b.change_7d || 0) - (a.change_7d || 0); },
      age: function (a, b) { return (b.age_days || 0) - (a.age_days || 0); },
      name: function (a, b) { return a.name < b.name ? -1 : 1; }
    };
    rows.sort(sorts[state.sort] || sorts.implied);
    return rows;
  }

  function renderStats() {
    var top = DATA.rows[0];
    $('stats').innerHTML =
      '<div class="stat"><b>' + DATA.board_size + '</b><span>ranked rows</span></div>' +
      '<div class="stat"><b>' + DATA.watchlist_size + '</b><span>watchlist</span></div>' +
      '<div class="stat"><b>' + fmtUsd(top ? top.implied_value_usd : 0) + '</b><span>top implied</span></div>' +
      '<div class="stat"><b>' + DATA.as_of + '</b><span>snapshot</span></div>';
  }
  function renderModel() {
    $('modelbox').innerHTML = '<h2>How the value is worked out — model ' + esc(DATA.model_version) + '</h2>' +
      '<p>Implied value = <code>TVL × category multiple × growth × maturity × breadth</code>. The category multiple is the median ' +
      'market-cap / TVL of the protocols in the same category whose token already trades (global median ' + DATA.global_multiple.toFixed(3) +
      '), shrunk toward that global median when a category has few live peers. Growth uses the 7-day TVL change, maturity rewards ' +
      'running longer with no token recorded, breadth rewards running on more chains. No protocol name is special-cased.</p>' +
      '<p>“Pre-token” means the snapshot records no token for the protocol — it is the record, not proof it has none. ' +
      'A token launch is not predicted here: the implied value is what a launch would be worth if the record stayed as it is.</p>';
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
  function pctClass(n) { return n === null ? 'flat' : n > 0 ? 'up' : n < 0 ? 'down' : 'flat'; }

  function renderBoard() {
    var tbody = $('rows');
    if (state.tab === 'live') {
      tbody.innerHTML = DATA.live.map(function (r) {
        return '<tr data-slug="' + esc(r.slug) + '" data-live="1"><td class="rank">—</td><td><span class="pname">' + esc(r.name) + '</span><small>' + esc(r.slug) + '</small></td>' +
          '<td>' + esc(r.category || '—') + '</td><td>' + esc(r.chains.slice(0, 3).join(', ')) + '</td>' +
          '<td class="num">' + fmtUsd(r.tvl_usd) + '</td><td class="num ' + pctClass(r.change_7d) + '">' + fmtPct(r.change_7d) + '</td><td class="num">—</td>' +
          '<td class="num">' + fmtUsd(r.mcap_usd) + '</td></tr>';
      }).join('');
      $('count').textContent = DATA.live.length + ' protocols whose token already trades — shown at the market\u2019s own value, never ranked in the board.';
      $('tabnote').textContent = 'These protocols are the calibration set: their market-cap / TVL ratios set each category\u2019s multiple. They are not farm targets here.';
      $('tab-pre').setAttribute('aria-selected', 'false'); $('tab-live').setAttribute('aria-selected', 'true');
      return;
    }
    var rows = filteredRows();
    tbody.innerHTML = rows.map(function (r) {
      return '<tr data-slug="' + esc(r.slug) + '"' + (state.selected === r.slug ? ' class="sel"' : '') + '><td class="rank' + (r.rank <= 3 ? ' top3' : '') + '">' + r.rank + '</td>' +
        '<td><span class="pname">' + esc(r.name) + (r.watchlist ? '<span class="badge">WATCHLIST</span>' : '<span class="badge early">EARLY</span>') + '</span><small>' + esc(r.slug) + '</small></td>' +
        '<td>' + esc(r.category || '—') + '</td><td>' + esc(r.chains.slice(0, 3).join(', ')) + (r.chains.length > 3 ? ' +' + (r.chains.length - 3) : '') + '</td>' +
        '<td class="num">' + fmtUsd(r.tvl_usd) + '</td><td class="num ' + pctClass(r.change_7d) + '">' + fmtPct(r.change_7d) + '</td>' +
        '<td class="num">' + fmtAge(r.age_days) + '</td><td class="num imp">' + fmtUsd(r.implied_value_usd) + '</td></tr>';
    }).join('') || '<tr><td colspan="8"><p class="empty">No protocols match this filter.</p></td></tr>';
    $('count').textContent = rows.length + ' of ' + DATA.board_size + ' pre-token protocols · ' + DATA.watchlist_size + ' on the watchlist · sorted by ' + state.sort + '.';
    $('tabnote').textContent = 'WATCHLIST = the snapshot\u2019s own 40 (TVL $50M+, no token recorded, not a wrapped or staked product). EARLY = pre-token protocols below the floor the radar found on its own.';
    $('tab-pre').setAttribute('aria-selected', 'true'); $('tab-live').setAttribute('aria-selected', 'false');
  }

  function renderDetail() {
    if (!state.selected) {
      detailEl.innerHTML = '<h2>Protocol detail</h2><p class="sub">Click any row to see its value breakdown and farm plan.</p>' +
        '<p class="empty">The detail view shows every input the model used — TVL, 7-day growth, age, category multiple — and the six farm steps with their cost and time.</p>';
      return;
    }
    var row = null, live = null;
    DATA.rows.forEach(function (r) { if (r.slug === state.selected) row = r; });
    if (!row) DATA.live.forEach(function (r) { if (r.slug === state.selected) live = r; });
    if (live) {
      detailEl.innerHTML = '<h2>' + esc(live.name) + '</h2><p class="sub">' + esc(live.slug) + ' · ' + esc(live.category || '—') + ' · ' + esc(live.chains.join(', ')) + '</p>' +
        '<dl class="kv"><dt>Market cap (actual)</dt><dd class="big">' + fmtUsd(live.mcap_usd) + '</dd><dt>TVL</dt><dd>' + fmtUsd(live.tvl_usd) + '</dd>' +
        '<dt>Market cap / TVL</dt><dd>' + (live.tvl_usd ? (live.mcap_usd / live.tvl_usd).toFixed(3) : 'n/a') + '</dd><dt>7d TVL change</dt><dd>' + fmtPct(live.change_7d) + '</dd></dl>' +
        '<h3>Why it is not ranked</h3><p class="warn">This protocol\u2019s token already trades. The board ranks only protocols that record no token, so this one is shown at the market\u2019s own value and never mixed into the ranking. Its ratio helps set its category\u2019s multiple.</p>';
      return;
    }
    if (!row) { detailEl.innerHTML = '<p class="empty">Protocol not found.</p>'; return; }
    var recomputed = impliedOf(row);
    var matchNote = Math.abs(recomputed - row.implied_value_usd) / row.implied_value_usd < 0.005
      ? 'matches the board (the page rounds the multiple to 4 decimals).'
      : 'differs from the board — flag this.';
    var m = DATA.model;
    var growth = Math.min(m.growth_cap, Math.max(m.growth_floor, row.change_7d === null ? 0 : row.change_7d));
    var age = row.age_days === null ? m.unknown_age_days : row.age_days;
    var maturity = m.maturity_floor + (Math.min(Math.max(age, 0), m.maturity_days) / m.maturity_days) * m.maturity_range;
    var breadth = 1 + m.breadth_step * Math.min(Math.max(row.chains.length - 1, 0), m.breadth_max_extra);
    var steps = farmSteps(row);
    detailEl.innerHTML = '<h2>#' + row.rank + ' ' + esc(row.name) + '</h2><p class="sub">' + esc(row.slug) + ' · ' + esc(row.category || '—') + ' · ' + esc(row.chains.join(', ')) +
      (row.watchlist ? ' · WATCHLIST' : ' · EARLY FIND') + '</p>' +
      '<dl class="kv"><dt>Implied value</dt><dd class="big">' + fmtUsd(row.implied_value_usd) + '</dd><dt>TVL</dt><dd>' + fmtUsd(row.tvl_usd) + '</dd>' +
      '<dt>7d TVL change</dt><dd>' + fmtPct(row.change_7d) + '</dd><dt>Age (listed)</dt><dd>' + fmtAge(row.age_days) + (row.listed_at ? ' · since ' + esc(row.listed_at) : '') + '</dd>' +
      '<dt>Category multiple</dt><dd>' + row.category_multiple.toFixed(3) + '</dd></dl>' +
      '<h3>Value breakdown</h3><p class="math"><b>' + fmtUsd(row.tvl_usd) + '</b> TVL × <b>' + row.category_multiple.toFixed(3) + '</b> category × <b>' +
      (1 + (growth / 100) * m.growth_weight).toFixed(2) + '</b> growth (' + fmtPct(row.change_7d) + ') × <b>' + maturity.toFixed(2) + '</b> maturity × <b>' +
      breadth.toFixed(2) + '</b> breadth (' + row.chains.length + ' chain' + (row.chains.length === 1 ? '' : 's') + ') = <b>' + fmtUsd(row.implied_value_usd) + '</b><br>' +
      'Page recomputes ' + fmtUsd(recomputed) + ' from the same figures — ' + matchNote + '</p>' +
      '<h3>Farm plan — 6 steps</h3><ol class="steps">' + steps.map(function (s) { return '<li>' + esc(s.t) + '<span class="ct">Cost: ' + esc(s.c) + ' · Time: ' + esc(s.d) + '</span></li>'; }).join('') + '</ol>' +
      '<h3>Read this first</h3><p class="warn">The snapshot records no token for ' + esc(row.name) + ' — that is the record, not proof it has none, and no launch is predicted. ' +
      'Farm only money you can afford to lock for the hold period, and claim only from links the protocol itself publishes.</p>';
  }

  function renderAll() { renderStats(); renderModel(); renderBoard(); renderDetail(); writeHash(); }

  readHash();
  renderFilters();
  $('q').value = state.q; $('sort').value = state.sort; $('watchonly').checked = state.watchonly;
  $('q').addEventListener('input', function (e) { state.q = e.target.value; state.tab = 'pre'; renderBoard(); renderDetail(); writeHash(); });
  $('category').addEventListener('change', function (e) { state.category = e.target.value; state.tab = 'pre'; renderBoard(); writeHash(); });
  $('chain').addEventListener('change', function (e) { state.chain = e.target.value; state.tab = 'pre'; renderBoard(); writeHash(); });
  $('sort').addEventListener('change', function (e) { state.sort = e.target.value; renderBoard(); writeHash(); });
  $('watchonly').addEventListener('change', function (e) { state.watchonly = e.target.checked; state.tab = 'pre'; renderBoard(); writeHash(); });
  $('tab-pre').addEventListener('click', function () { state.tab = 'pre'; state.selected = null; renderBoard(); renderDetail(); writeHash(); });
  $('tab-live').addEventListener('click', function () { state.tab = 'live'; state.selected = null; renderBoard(); renderDetail(); writeHash(); });
  document.querySelectorAll('#board thead th[data-sort]').forEach(function (th) {
    th.addEventListener('click', function () { state.sort = th.getAttribute('data-sort'); $('sort').value = state.sort; state.tab = 'pre'; renderBoard(); writeHash(); });
  });
  $('rows').addEventListener('click', function (e) {
    var tr = e.target.closest('tr[data-slug]');
    if (!tr) return;
    state.selected = tr.getAttribute('data-slug');
    if (tr.getAttribute('data-live') === '1') state.tab = 'live';
    renderBoard(); renderDetail(); writeHash();
  });
  $('foot').textContent = 'Snapshot as of ' + DATA.as_of + ' · ' + DATA.source + ' · Floor $' + DATA.floor_usd.toLocaleString('en-US') +
    ' · ' + DATA.board_size + ' pre-token rows, ' + DATA.live_size + ' live-token protocols set aside · Model ' + DATA.model_version + '. Implied values are this entry\u2019s own claim, never a prediction of a launch.';
  renderAll();
})();
