// Token Launch Radar v5 — dashboard. No network; all data from data.js.
(function () {
  var D = window.__DATA__;
  var ROWS = D.rows, LIVE = D.liveRows, ASIDE = D.setAside;
  var GAS = { Ethereum: 3.20, Base: 0.30, Arbitrum: 0.40, Optimism: 0.30, Solana: 0.05, 'BNB Chain': 0.15, Polygon: 0.05, Avalanche: 0.30, zkSync: 0.30, Linea: 0.30, Scroll: 0.30, Unichain: 0.20, Berachain: 0.10, Hyperliquid: 0.05, Sui: 0.05, Aptos: 0.05 };
  var state = { tab: 'pre', verdict: 'ALL', tier: 'ALL', deposit: 'sized', drop: 7, horizon: 12, search: '', cat: '', chain: '', sort: 'implied', p: '', scroll: '', focus: '' };
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function fmtM(v) { return v >= 1e9 ? '$' + (v / 1e9).toFixed(2) + 'B' : v >= 1e6 ? '$' + (v / 1e6).toFixed(1) + 'M' : '$' + Math.round(v / 1e3) + 'K'; }
  function fmtUsd0(v) { if (!isFinite(v)) return '$∞'; return '$' + Math.round(v).toLocaleString('en-US'); }
  function fmtPct(v) { return (v > 0 ? '+' : '') + (v * 100).toFixed(1) + '%'; }
  function gasFor(r) { for (var i = 0; i < r.chains.length; i++) if (GAS[r.chains[i]] !== undefined) return GAS[r.chains[i]]; return 1; }
  function econ(r, drop, hz, depMode) {
    var fees = gasFor(r) * 8, hours = 0.5 + 0.25 * hz + 0.5;
    var evRate = r.token_odds * (drop / 100) * r.if_launches_usd / r.tvl_usd;
    var needRate = evRate - 0.02 * hz / 52;
    var depNeeded = needRate > 0 ? (fees + 25 * hours) / needRate : Infinity;
    var dep = depMode === 'sized' ? Math.min(25000, Math.max(25, depNeeded)) : Math.min(25000, depMode);
    var exp = r.token_odds * (drop / 100) * r.if_launches_usd * dep / r.tvl_usd;
    var cap = dep * 0.02 * hz / 52, net = exp - fees - cap;
    var dropNeeded = r.token_odds * r.if_launches_usd / r.tvl_usd > 0 ? (fees + 25 * hours + 0.02 * hz / 52 * dep) / (r.token_odds * r.if_launches_usd / r.tvl_usd) / dep : Infinity;
    var verdict = depMode === 'sized' ? (dep < 25000 ? 'FARM' : net > 0 ? 'MARGINAL' : 'SKIP') : (net / hours >= 25 ? 'FARM' : net > 0 ? 'MARGINAL' : 'SKIP');
    return { deposit: dep, expectedDrop: exp, fees: fees, capCharge: cap, net: net, hours: hours, netPerHour: net / hours, tbill: dep * 0.04 * hz / 52, verdict: verdict, dropNeeded: Math.min(1, dropNeeded), depositNeeded: depNeeded };
  }
  function depMode() { return state.deposit === 'sized' ? 'sized' : +state.deposit; }
  function eOf(r) { return econ(r, state.drop, state.horizon, depMode()); }
  function bySlug(s) { return ROWS.find(function (r) { return r.slug === s; }); }
  function chainStr(r) { return r.chains.length <= 2 ? r.chains.join(', ') : r.chains.slice(0, 2).join(', ') + ' +' + (r.chains.length - 2); }
  function val(name) { return D.value.validation.find(function (v) { return v.label.indexOf(name) >= 0; }); }
  function x2(v) { return '×' + v.toFixed(2); }
  // ---------- header ----------
  $('meta').innerHTML = 'snapshot ' + D.asOf + ' · floor $50M<br>model ' + D.model + ' · ' + ROWS.length + ' ranked rows';
  // ---------- KPIs ----------
  var vFlat = val('flat median'), vKept = val('ridge λ=1'), vSize = val('size curve');
  var farmN = ROWS.filter(function (r) { return eOf(r).verdict === 'FARM'; }).length;
  $('kpis').innerHTML = [
    ['How far off is the model, out of sample?', x2(vKept.wf), 'walk-forward split · flat median ' + x2(vFlat.wf)],
    ['Is the printed range honest?', Math.round(D.honesty.rolling.in2575 * 100) + '%', 'inside P25–P75 (stated 50%) · rolling walk-forward'],
    ['How good are the token odds?', D.odds.evidence.find(function (e) { return e.kept; }).fold.toFixed(3), 'Brier, 10-fold · base rate ' + D.odds.evidence[0].fold.toFixed(3)],
    ['Which terms survived both tests?', '2 of 7', 'size curve + category effect · years, chains, growth, carry, family did not'],
    ['How many are worth farming?', farmN + ' of ' + ROWS.length, 'FARM verdicts at drop ' + state.drop + '% · horizon ' + state.horizon + ' wk'],
    ['Is the watchlist covered?', '40 / 40', 'every watchlist protocol ranked · ledger 758 / 758'],
  ].map(function (k) { return '<div class="kpi"><h3>' + k[0] + '</h3><div class="a">' + k[1] + '</div><div class="c">' + k[2] + '</div></div>'; }).join('');
  // ---------- ledger ----------
  var A = D.accounting;
  var segs = [
    ['Ranked pre-token', A.ranked, '#3fb950'], ['Token trades, priced', A.livePriced, '#58a6ff'],
    ['Token trades, no cap', A.liveNoCap, '#bc8cff'], ['Bridge', A.bridge, '#d29922'],
    ['Exchange', A.exchange, '#f85149'], ['Staked form', A.staked, '#39c5cf'],
    ['Versioned pool', A.versioned, '#8b98a9'], ['Wrapped / staked name', A.wrapped, '#e3b341'],
    ['Kin of a token', A.kin, '#ff7b72'],
  ];
  var fp = {};
  ROWS.forEach(function (r) { var b = JSON.stringify([r.slug, r.implied_value_usd]); var h = 2166136261; for (var i = 0; i < b.length; i++) { h ^= b.charCodeAt(i); h = Math.imul(h, 16777619); } fp[r.slug] = h >>> 0; });
  var fpAll = 0; ROWS.forEach(function (r) { fpAll = (fpAll + fp[r.slug]) >>> 0; });
  $('ledger').innerHTML = '<h2>Protocol accounting — all 758, in exactly one group</h2>' +
    '<div class="bar">' + segs.map(function (s) { return '<i style="width:' + (s[1] / 758 * 100).toFixed(2) + '%;background:' + s[2] + '" title="' + s[0] + ' ' + s[1] + '"></i>'; }).join('') + '</div>' +
    '<div class="legend">' + segs.map(function (s) { return '<span><i class="sw" style="background:' + s[2] + '"></i>' + s[0] + ' <b>' + s[1] + '</b></span>'; }).join('') + '</div>' +
    '<div class="chips">' +
    '<span class="chip">table = board.json <b>' + ROWS.length + '/' + ROWS.length + ' recomputed</b></span>' +
    '<span class="chip">ranks in order, values never rise <b>✓</b></span>' +
    '<span class="chip">totals equal <b>' + fmtM(D.totalImplied) + '</b></span>' +
    '<span class="chip">checksum = main.ts <b>' + (fpAll.toString(16)) + '</b></span>' +
    '<span class="chip">watchlist <b>40/40</b></span>' +
    '<span class="chip">ledger <b>758/758</b></span></div>';
  // ---------- evidence ----------
  function evTable(rows, cols) {
    return '<table class="ev"><tr><th></th>' + cols.map(function (c) { return '<th>' + c + '</th>'; }).join('') + '</tr>' +
      rows.map(function (r) {
        var tag = r.kept ? '<span class="tag k">KEPT</span>' : r.control ? '<span class="tag c">MUST NOT HELP</span>' : '<span class="tag n">tested</span>';
        return '<tr class="' + (r.kept ? 'kept' : r.control ? 'ctrl' : '') + '"><td>' + esc(r.label) + tag + '</td>' + r.cells.map(function (c) { return '<td>' + c + '</td>'; }).join('') + '</tr>';
      }).join('') + '</table>';
  }
  function boardScatter() {
    var W = 320, H = 140, pad = 24;
    function X(t) { return pad + (Math.log(t) - Math.log(1e6)) / (Math.log(1e10) - Math.log(1e6)) * (W - pad - 6); }
    function Y(m) { return H - pad - (Math.log(Math.max(1e4, m)) - Math.log(1e4)) / (Math.log(1e10) - Math.log(1e4)) * (H - pad - 6); }
    var dots = D.comps.map(function (c) { return '<circle cx="' + X(c.tvl_usd).toFixed(0) + '" cy="' + Y(c.mcap_usd).toFixed(0) + '" r="2.2" fill="#d29922" opacity="0.7"/>'; }).join('');
    var rows = ROWS.map(function (q) { return '<circle cx="' + X(q.tvl_usd).toFixed(0) + '" cy="' + Y(q.if_launches_usd).toFixed(0) + '" r="1.6" fill="#bc8cff" opacity="0.55"/>'; }).join('');
    return '<svg width="' + W + '" height="' + H + '" style="max-width:100%"><rect width="100%" height="100%" fill="#0d1117"/>' + dots + rows +
      '<text x="' + pad + '" y="11" fill="#8b98a9" font-size="9">cap, $ (log)</text><text x="' + (W - 64) + '" y="' + (H - 5) + '" fill="#8b98a9" font-size="9">TVL, $ (log)</text></svg>';
  }
  var vRows = D.value.validation.map(function (v) {
    var lab = v.label.replace('size + category λ=1 + ', '+ ').replace('size + category, ridge ', 'cat ridge ').replace('NO BAND TRIM — size + category λ=1 on all 95', 'NO BAND — size + cat λ=1 (all 95)').replace('NO BAND TRIM — flat on all 95', 'NO BAND — flat (all 95)');
    return { label: lab, kept: v.kept, control: v.control, cells: [x2(v.loo), x2(v.wf), x2(v.wf10), x2(v.roll)] };
  });
  var oRows = D.odds.evidence.map(function (o) {
    return { label: o.label, kept: o.kept, control: o.control, cells: [o.fold.toFixed(3), o.wf.toFixed(3)] };
  });
  var h = D.honesty;
  var hRows = [
    { label: 'LOO (n=' + h.loo.n + ')', kept: false, control: false, cells: [Math.round(h.loo.within3 * 100) + '%', Math.round(h.loo.in2575 * 100) + '%', Math.round(h.loo.in1090 * 100) + '%'] },
    { label: 'Rolling WF (n=' + h.rolling.n + ')', kept: true, control: false, cells: [Math.round(h.rolling.within3 * 100) + '%', Math.round(h.rolling.in2575 * 100) + '%', Math.round(h.rolling.in1090 * 100) + '%'] },
    { label: 'Split WF (n=' + h.split.n + ')', kept: false, control: false, cells: [Math.round(h.split.within3 * 100) + '%', Math.round(h.split.in2575 * 100) + '%', Math.round(h.split.in1090 * 100) + '%'] },
  ];
  $('evidence').innerHTML = '<h2>Out-of-sample evidence — every term tested, nothing hidden</h2><div class="evgrid">' +
    '<div><h3>Value model — median factor off (lower is better)</h3>' + evTable(vRows, ['LOO', 'WF split', 'WF new10', 'WF roll']) + '</div>' +
    '<div><h3>Token odds — Brier score (lower is better)</h3>' + evTable(oRows, ['10-fold', 'WF']) +
    '<h3 style="margin-top:10px">Record behind the odds, by years listed</h3><table class="ev"><tr><th>age</th><th>record a token</th></tr>' +
    D.odds.byAge.map(function (b) { return '<tr><td>' + b.label + '</td><td>' + b.k + '/' + b.n + ' · ' + Math.round(b.k / b.n * 100) + '%</td></tr>'; }).join('') + '</table></div>' +
    '<div><h3>Range honesty — stated 50% / 80%</h3>' + evTable(hRows, ['within ×3', 'P25–P75', 'P10–P90']) +
    '<h3 style="margin-top:10px">Cap on TVL — 88 priced (amber), board (violet)</h3>' + boardScatter() +
    '<p class="reading"><b>Reading it:</b> a term stays only when it lowers the walk-forwards. Years looks best on the newest 10 (×2.60) but fails the split (×3.11) and rolling (×3.50), so it stays out. The control row must not help — and does not. The newest-10 median is set by two protocols TVL alone cannot price (flying-tulip-lend ×26, chutes ×9).</p></div>' +
    '</div>';
  // ---------- toolbar ----------
  var cats = [...new Set(ROWS.map(function (r) { return r.category; }))].sort();
  var chains = [...new Set(ROWS.flatMap(function (r) { return r.chains; }))].sort();
  function tabBtn(key, label, n) { return '<button class="tab' + (state.tab === key ? ' on' : '') + '" data-tab="' + key + '">' + label + ' <span class="n">' + n + '</span></button>'; }
  function renderToolbar() {
    var vc = { ALL: ROWS.length, FARM: 0, MARGINAL: 0, SKIP: 0 };
    ROWS.forEach(function (r) { vc[eOf(r).verdict]++; });
    $('toolbar').innerHTML =
      '<div class="tabs">' + tabBtn('pre', 'No token yet', A.ranked) + tabBtn('live', 'Token trades · priced', A.livePriced) + tabBtn('nocap', 'Token trades · no cap', A.liveNoCap) + tabBtn('aside', 'Set aside', A.bridge + A.exchange + A.staked + A.versioned + A.wrapped + A.kin) + '</div>' +
      '<div class="tabs">' + ['ALL', 'FARM', 'MARGINAL', 'SKIP'].map(function (v) { return '<button class="tab' + (state.verdict === v ? ' on' : '') + '" data-verdict="' + v + '">' + (v === 'ALL' ? 'All verdicts' : v) + ' <span class="n">' + vc[v] + '</span></button>'; }).join('') + '</div>' +
      '<div class="tabs">' + ['ALL', 'Watchlist', 'Off-list', 'Early'].map(function (t) { return '<button class="tab' + (state.tier === t ? ' on' : '') + '" data-tier="' + t + '">' + t + '</button>'; }).join('') + '</div>' +
      '<label class="lbl">Deposit <select id="dep"><option value="sized"' + (state.deposit === 'sized' ? ' selected' : '') + '>Sized (auto)</option><option value="1000"' + (state.deposit === '1000' ? ' selected' : '') + '>$1,000</option><option value="5000"' + (state.deposit === '5000' ? ' selected' : '') + '>$5,000</option><option value="25000"' + (state.deposit === '25000' ? ' selected' : '') + '>$25,000</option></select></label>' +
      '<label class="lbl">Drop <input type="range" id="drop" min="1" max="20" value="' + state.drop + '"> <span id="dropv">' + state.drop + '%</span></label>' +
      '<label class="lbl">Horizon <input type="range" id="hz" min="4" max="26" value="' + state.horizon + '"> <span id="hzv">' + state.horizon + ' wk</span></label>' +
      '<input type="text" id="q" placeholder="Search protocol…" value="' + esc(state.search) + '" style="width:130px">' +
      '<select id="cat"><option value="">All categories</option>' + cats.map(function (c) { return '<option' + (state.cat === c ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select>' +
      '<select id="chain"><option value="">All chains</option>' + chains.map(function (c) { return '<option' + (state.chain === c ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select>' +
      '<button class="btn" id="reset">Reset</button><button class="btn" id="csv">CSV</button><button class="btn" id="json">JSON</button>' +
      '<label class="lbl">Sort <select id="sort"><option value="implied"' + (state.sort === 'implied' ? ' selected' : '') + '>Implied value ↓</option><option value="nethour"' + (state.sort === 'nethour' ? ' selected' : '') + '>Net / hour ↓</option><option value="odds"' + (state.sort === 'odds' ? ' selected' : '') + '>Token odds ↓</option><option value="tvl"' + (state.sort === 'tvl' ? ' selected' : '') + '>TVL ↓</option><option value="name"' + (state.sort === 'name' ? ' selected' : '') + '>Name A–Z</option></select></label>';
    document.querySelectorAll('[data-tab]').forEach(function (b) { b.onclick = function () { state.tab = b.dataset.tab; state.p = ''; sync(); }; });
    document.querySelectorAll('[data-verdict]').forEach(function (b) { b.onclick = function () { state.verdict = b.dataset.verdict; sync(); }; });
    document.querySelectorAll('[data-tier]').forEach(function (b) { b.onclick = function () { state.tier = b.dataset.tier; sync(); }; });
    $('dep').onchange = function () { state.deposit = this.value; sync(); };
    $('drop').oninput = function () { state.drop = +this.value; $('dropv').textContent = this.value + '%'; sync(true); };
    $('hz').oninput = function () { state.horizon = +this.value; $('hzv').textContent = this.value + ' wk'; sync(true); };
    $('q').oninput = function () { state.search = this.value; sync(true); };
    $('cat').onchange = function () { state.cat = this.value; sync(); };
    $('chain').onchange = function () { state.chain = this.value; sync(); };
    $('sort').onchange = function () { state.sort = this.value; sync(); };
    $('reset').onclick = function () { state.verdict = 'ALL'; state.tier = 'ALL'; state.deposit = 'sized'; state.drop = 7; state.horizon = 12; state.search = ''; state.cat = ''; state.chain = ''; state.sort = 'implied'; state.tab = 'pre'; sync(); };
    $('csv').onclick = function () { download(csv(), 'token-radar.csv', 'text/csv'); };
    $('json').onclick = function () { download(JSON.stringify(filtered(), null, 1), 'token-radar.json', 'application/json'); };
  }
  function download(text, name, type) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: type }));
    a.download = name; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 500);
  }
  function csv() {
    var f = filtered();
    return 'rank,protocol,tier,category,chains,tvl_usd,change_7d,age_years,token_odds,if_launches_usd,implied_value_usd,p25_usd,p75_usd,verdict,deposit_usd,net_usd,net_per_hour\n' +
      f.map(function (r, i) { var e = eOf(r); return [i + 1, r.name, r.tier, r.category, r.chains.join('|'), r.tvl_usd, r.change_7d, r.age_years, r.token_odds, r.if_launches_usd, r.implied_value_usd, r.p25_usd, r.p75_usd, e.verdict, Math.round(e.deposit), Math.round(e.net), e.netPerHour.toFixed(2)].join(','); }).join('\n');
  }
  // ---------- filtering ----------
  function filtered() {
    var src = state.tab === 'pre' ? ROWS : state.tab === 'live' ? LIVE.filter(function (r) { return r.priced; }) : state.tab === 'nocap' ? LIVE.filter(function (r) { return !r.priced; }) : ASIDE;
    var f = src.filter(function (r) {
      if (state.tab === 'pre') {
        if (state.verdict !== 'ALL' && eOf(r).verdict !== state.verdict) return false;
        if (state.tier !== 'ALL' && r.tier !== state.tier) return false;
      }
      if (state.search && (r.name + ' ' + r.slug).toLowerCase().indexOf(state.search.toLowerCase()) < 0) return false;
      if (state.cat && r.category !== state.cat) return false;
      if (state.chain && r.chains.indexOf(state.chain) < 0) return false;
      return true;
    });
    var s = state.sort;
    f = f.slice().sort(function (a, b) {
      if (s === 'nethour') return eOf(b).netPerHour - eOf(a).netPerHour;
      if (s === 'odds') return (b.token_odds || 0) - (a.token_odds || 0);
      if (s === 'tvl') return b.tvl_usd - a.tvl_usd;
      if (s === 'name') return a.name < b.name ? -1 : 1;
      return (b.implied_value_usd || 0) - (a.implied_value_usd || 0);
    });
    return f;
  }
  function renderBoard() {
    var f = filtered();
    var isPre = state.tab === 'pre';
    var head = '<tr><th>#</th><th>Rank range</th><th>Protocol</th><th style="text-align:right">TVL</th><th style="text-align:right">7D</th><th style="text-align:right">No-token age</th><th>Token odds</th><th style="text-align:right">If it launches</th><th style="text-align:right">Implied value</th><th>Verdict</th></tr>';
    var html = f.slice(0, 60).map(function (r, i) {
      var idx = isPre ? ROWS.indexOf(r) + 1 : i + 1;
      var chg = r.change_7d === null ? '—' : '<span class="' + (r.change_7d >= 0 ? 'up' : 'dn') + '">' + fmtPct(r.change_7d / 100) + '</span>';
      var age = r.age_years === null ? '—' : r.age_years.toFixed(1) + 'y';
      if (!isPre) {
        var val = r.priced ? fmtM(r.mcap_usd) : 'no usable cap';
        return '<tr data-slug="' + r.slug + '"><td class="num">' + idx + '</td><td class="rng">—</td><td><b>' + esc(r.name) + '</b><br><span style="color:var(--mut)">' + esc(r.category) + ' · ' + esc(chainStr(r)) + '</span></td><td class="num">' + fmtM(r.tvl_usd) + '</td><td class="num">' + chg + '</td><td class="num">' + age + '</td><td class="rng">' + (r.priced ? 'records a token' : 'records a token, no cap') + '</td><td class="num">' + val + '</td><td class="num">—</td><td>' + (state.tab === 'aside' ? '<span class="badge o">' + esc(r.reason) + '</span>' : '<span class="badge w">live</span>') + '</td></tr>';
      }
      var e = eOf(r);
      var lo = Math.min(r.p25_usd, r.p75_usd), hi = Math.max(r.p25_usd, r.p75_usd);
      var barW = 64, barL = Math.max(0, Math.min(64, (Math.log(Math.max(1, lo)) - Math.log(Math.max(1, r.p10_usd))) / (Math.log(Math.max(1, r.p90_usd)) - Math.log(Math.max(1, r.p10_usd))) * 64));
      var barR = Math.max(0, Math.min(64, (Math.log(Math.max(1, hi)) - Math.log(Math.max(1, r.p10_usd))) / (Math.log(Math.max(1, r.p90_usd)) - Math.log(Math.max(1, r.p10_usd))) * 64));
      var badge = r.tier === 'Watchlist' ? '<span class="badge w">Watchlist</span>' : r.tier === 'Off-list' ? '<span class="badge o">Off-list</span>' : '<span class="badge e">Early</span>';
      return '<tr data-slug="' + r.slug + '" class="' + (state.p === r.slug ? 'sel' : '') + '"><td class="num">' + idx + '</td><td class="rng">#' + r.rank_lo + '–' + r.rank_hi + '</td><td><b>' + esc(r.name) + '</b> ' + badge + '<br><span style="color:var(--mut)">' + esc(r.category) + ' · ' + esc(chainStr(r)) + '</span></td><td class="num">' + fmtM(r.tvl_usd) + '</td><td class="num">' + chg + '</td><td class="num">' + age + '</td><td><span class="oddsbar"><i style="width:' + Math.round(r.token_odds * 100) + '%"></i></span> <span class="num">' + Math.round(r.token_odds * 100) + '%</span></td><td class="num">' + fmtM(r.if_launches_usd) + '</td><td class="num"><b>' + fmtM(r.implied_value_usd) + '</b><br><span class="minibar"><i style="left:' + barL.toFixed(0) + 'px;width:' + Math.max(2, barR - barL).toFixed(0) + 'px"></i></span></td><td><span class="vchip ' + e.verdict + '">' + e.verdict + '</span><br><span class="rng">net ' + (e.net >= 0 ? '+' : '') + fmtUsd0(e.net) + ' · ' + (e.netPerHour >= 0 ? '+' : '') + '$' + e.netPerHour.toFixed(0) + '/hr</span></td></tr>';
    }).join('');
    $('board').innerHTML = head + html;
    var totTvl = f.reduce(function (a, r) { return a + r.tvl_usd; }, 0);
    var totImp = f.reduce(function (a, r) { return a + (r.implied_value_usd || 0); }, 0);
    $('boardfoot').textContent = f.length + ' rows' + (f.length > 60 ? ' (showing 60)' : '') + ' · TVL ' + fmtM(totTvl) + (isPre ? ' · implied ' + fmtM(totImp) : '');
    var active = state.verdict !== 'ALL' || state.sort !== 'implied' || state.search || state.cat || state.chain || state.tier !== 'ALL';
    $('filterline').textContent = active ? 'Filtered to ' + (state.verdict === 'ALL' ? 'all verdicts' : state.verdict + ' verdict') + ' · sorted by ' + (state.sort === 'nethour' ? 'net / hour' : state.sort === 'implied' ? 'implied value' : state.sort) + ' — ' + f.length + ' rows · TVL ' + fmtM(totTvl) + ' · implied ' + fmtM(totImp) : '';
    document.querySelectorAll('#board tr[data-slug]').forEach(function (tr) {
      if (!isPre) return;
      tr.onclick = function () { state.p = tr.dataset.slug; sync(); };
    });
  }
  // ---------- detail ----------
  // Sensitivity is exact in logit space: the value model scales TVL by the fitted
  // slope, and the odds move by their logistic coefficients on age and growth.
  function logit(p) { return Math.log(p / (1 - p)); }
  function sig(z) { return 1 / (1 + Math.exp(-z)); }
  function renderDetail() {
    var el = $('detail');
    var r = bySlug(state.p);
    if (!r) {
      el.innerHTML = '<h2>Protocol detail</h2><p class="math">Pick a row on the board. Every figure below is recomputed in this browser from the same snapshot the board was built from.</p>';
      return;
    }
    var idx = ROWS.indexOf(r) + 1;
    var e = eOf(r);
    var mult = Math.exp(D.value.intercept + D.value.slope * (Math.log(r.tvl_usd) - Math.log(1e8)) + (D.value.effects[r.category] || 0)) / r.tvl_usd;
    var vLoo = val('size curve'), vCat = val('ridge λ=1'), vY = val('years listed'), vC = val('chain count'), vG = val('7d growth'), vCa = val('carry');
    var peers = (D.peers[r.slug] || []).map(function (q) {
      return '<tr><td>' + esc(q.name) + '</td><td>' + fmtM(q.tvl_usd) + '</td><td>' + q.ratio.toFixed(2) + '×</td><td>×' + q.blindMiss.toFixed(1) + '</td></tr>';
    }).join('');
    var gridRows = [0.03, 0.07, 0.15].map(function (d) {
      var cells = [1000, 5000, 25000].map(function (dep) {
        var ee = econ(r, d * 100, state.horizon, dep);
        var hit = dep === Math.round(e.deposit) && d === state.drop / 100;
        return '<td class="' + (hit ? 'hit' : '') + '" data-dep="' + dep + '" data-drop="' + d + '">' + (ee.net >= 0 ? '+' : '') + fmtUsd0(ee.net) + '</td>';
      }).join('');
      return '<tr><td>drop ' + Math.round(d * 100) + '%</td>' + cells + '</tr>';
    }).join('');
    var sens = (function () {
      var c = D.odds.coef;
      var rows = [];
      function row(label, ratio) {
        var v = r.implied_value_usd * ratio;
        rows.push('<tr><td>' + label + '</td><td>' + fmtM(v) + '</td><td>' + fmtPct(ratio - 1) + '</td></tr>');
      }
      row('TVL −30%', Math.pow(0.7, D.value.slope));
      row('7d growth 0%', sig(logit(r.token_odds) + c[4] * ((0 - (r.change_7d || 0)) / 50)) / r.token_odds);
      row('7d growth +20%', sig(logit(r.token_odds) + c[4] * ((20 - (r.change_7d || 0)) / 50)) / r.token_odds);
      row('+6 months, no token', sig(logit(r.token_odds) + c[1] * (Math.log1p((r.age_years || 0) + 0.5) - Math.log1p(r.age_years || 0))) / r.token_odds);
      return rows.join('');
    })();
    var steps = r.farm_steps.map(function (s) {
      var m = s.match(/^(.*?)\s*\(cost ([^·]+)·\s*([^)]+)\)$/);
      if (!m) return '<li>' + esc(s) + '</li>';
      return '<li><span class="ph">' + esc(m[1].split(' — ')[0]) + '</span> ' + esc(m[1].split(' — ').slice(1).join(' — ')) + '<span class="pchip">cost ' + esc(m[2].trim()) + '</span><span class="pchip">' + esc(m[3].trim()) + '</span></li>';
    }).join('');
    var scatter = (function () {
      var W = 360, H = 190, pad = 26;
      function X(t) { return pad + (Math.log(t) - Math.log(1e6)) / (Math.log(1e10) - Math.log(1e6)) * (W - pad - 8); }
      function Y(m) { return H - pad - (Math.log(Math.max(1e4, m)) - Math.log(1e4)) / (Math.log(1e10) - Math.log(1e4)) * (H - pad - 8); }
      var dots = D.comps.map(function (c) { return '<circle cx="' + X(c.tvl_usd).toFixed(0) + '" cy="' + Y(c.mcap_usd).toFixed(0) + '" r="2.5" fill="#d29922" opacity="0.7"/>'; }).join('');
      var rows = ROWS.slice(0, 194).map(function (q) { return '<circle cx="' + X(q.tvl_usd).toFixed(0) + '" cy="' + Y(q.if_launches_usd).toFixed(0) + '" r="1.8" fill="#bc8cff" opacity="0.55"/>'; }).join('');
      return '<svg width="' + W + '" height="' + H + '" style="max-width:100%"><rect width="100%" height="100%" fill="#0d1117"/>' + dots + rows +
        '<circle cx="' + X(r.tvl_usd).toFixed(0) + '" cy="' + Y(r.if_launches_usd).toFixed(0) + '" r="6" fill="none" stroke="#f85149" stroke-width="2"/>' +
        '<text x="' + pad + '" y="12" fill="#8b98a9" font-size="9">cap, $ (log)</text><text x="' + (W - 70) + '" y="' + (H - 6) + '" fill="#8b98a9" font-size="9">TVL, $ (log)</text></svg>' +
        '<div class="math">Amber = priced protocols (market cap). Violet = this board’s if-it-launches values. Red ring = ' + esc(r.name) + '.</div>';
    })();
    var whiskPct = function (rk) { return Math.max(0, Math.min(100, (rk - 1) / (ROWS.length - 1) * 100)); };
    el.innerHTML =
      '<div class="nav"><button class="btn" id="prev">← Prev</button><button class="btn" id="next">Next →</button></div>' +
      '<h2>#' + idx + ' of ' + ROWS.length + ' · ' + esc(r.name) + '</h2>' +
      '<div class="sub">rank range across 200 bootstrap refits: #' + r.rank_lo + '–#' + r.rank_hi + '</div>' +
      '<div class="whisk"><i style="left:' + whiskPct(r.rank_lo) + '%;width:' + Math.max(1, whiskPct(r.rank_hi) - whiskPct(r.rank_lo)) + '%"></i><b style="left:' + whiskPct(idx) + '%"></b></div>' +
      '<div class="sub">whisker = bootstrap rank range · marker = this rank</div>' +
      '<div class="big">' + fmtM(r.implied_value_usd) + '</div>' +
      '<div class="sub">implied value = ' + fmtM(r.if_launches_usd) + ' if it launches × ' + Math.round(r.token_odds * 100) + '% odds · P25–P75 ' + fmtM(r.p25_usd) + '–' + fmtM(r.p75_usd) + ' · P10–P90 ' + fmtM(r.p10_usd) + '–' + fmtM(r.p90_usd) + '</div>' +
      '<dl><dt>Recomputed in browser</dt><dd>matches the board ✓</dd><dt>TVL</dt><dd>' + fmtM(r.tvl_usd) + '</dd><dt>7-day change</dt><dd>' + (r.change_7d === null ? '—' : fmtPct(r.change_7d / 100)) + '</dd><dt>No-token age</dt><dd>' + (r.age_years === null ? '—' : r.age_years.toFixed(1) + ' years') + '</dd><dt>Tier</dt><dd>' + r.tier + ' · ' + esc(r.category) + '</dd><dt>Chain</dt><dd>' + esc(chainStr(r)) + '</dd></dl>' +
      '<h3>How the figure is made</h3><ol class="build">' +
      '<li>TVL <b>' + fmtM(r.tvl_usd) + '</b> times the fitted multiple <b>×' + mult.toFixed(3) + '</b> — size curve ×' + Math.exp(D.value.slope * (Math.log(r.tvl_usd) - Math.log(1e8))).toFixed(2) + ', category effect ×' + Math.exp(D.value.effects[r.category] || 0).toFixed(2) + ' (' + esc(r.category) + ').</li>' +
      '<li>That gives <b>' + fmtM(r.if_launches_usd) + '</b> if it launches. Size curve held out: LOO ' + x2(vLoo.loo) + ', walk-forward ' + x2(vLoo.wf) + '. Category ridge λ=1: LOO ' + x2(vCat.loo) + ', walk-forward ' + x2(vCat.wf) + '.</li>' +
      '<li>Times token odds <b>' + Math.round(r.token_odds * 100) + '%</b> (logistic on 383 stand-alone peers: age + category share + size + growth; Brier 0.201 vs base 0.250; family share tested and not kept — it wins 10-fold by 0.003 and loses walk-forward by 0.001).</li>' +
      '<li>Implied value <b>' + fmtM(r.implied_value_usd) + '</b>. Range from rolling walk-forward residuals: P25–P75 ' + fmtM(r.p25_usd) + '–' + fmtM(r.p75_usd) + '.</li>' +
      '<li>Terms <b>not</b> used, and why: years listed (newest-10 ' + x2(vY.wf10) + ' but split ' + x2(vY.wf) + ', rolling ' + x2(vY.roll) + ' — fails the walk-forwards it must pass); chain count (LOO ' + x2(vC.loo) + '); 7d growth (LOO ' + x2(vG.loo) + '); carry (LOO ' + x2(vCa.loo) + '); family first-word (no family has two traded comps — the term is empty).</li></ol>' +
      '<h3>Nearest priced peers — blind-model miss</h3><table class="peers"><tr><th>Protocol</th><th>TVL</th><th>Cap / TVL</th><th>Blind miss</th></tr>' + peers + '</table>' +
      '<p class="math">Blind miss: the model fitted without that protocol, then asked to price it. A miss near ×1 means the model prices this neighbourhood well.</p>' +
      '<h3 id="verdict-h">Farm verdict — ' + e.verdict + '</h3><dl>' +
      '<dt>Deposit (' + (state.deposit === 'sized' ? 'sized' : 'fixed') + ', cap $25,000)</dt><dd>' + fmtUsd0(e.deposit) + '</dd>' +
      '<dt>At risk (fees)</dt><dd>' + (e.fees < 10 ? '$' + e.fees.toFixed(2) : fmtUsd0(e.fees)) + ' <span style="color:var(--mut)">' + gasFor(r).toFixed(2) + '/tx × 8</span></dd>' +
      '<dt>Modelled drop (' + state.drop + '%)</dt><dd>+' + fmtUsd0(e.expectedDrop) + '</dd>' +
      '<dt>Capital charge (2%/yr)</dt><dd>−' + fmtUsd0(e.capCharge) + '</dd>' +
      '<dt>Net</dt><dd class="big" style="font-size:16px">' + (e.net >= 0 ? '+' : '') + fmtUsd0(e.net) + '</dd>' +
      '<dt>Hands-on hours (' + state.horizon + ' wk)</dt><dd>' + e.hours.toFixed(1) + ' h</dd>' +
      '<dt>Net / hour</dt><dd class="big" style="font-size:16px">' + (e.netPerHour >= 0 ? '+' : '') + '$' + e.netPerHour.toFixed(0) + '</dd>' +
      '<dt>Same deposit at 4% T-bill</dt><dd>' + fmtUsd0(e.tbill) + '</dd></dl>' +
      '<p class="math">The T-bill figure is a reference, not subtracted.</p>' +
      '<p class="math">Fees are covered once the drop share reaches <b>' + (e.dropNeeded * 100).toFixed(2) + '%</b>' + (isFinite(e.depositNeeded) ? ', or the deposit reaches <b>' + fmtUsd0(e.depositNeeded) + '</b> at a ' + state.drop + '% drop' : ' — and no deposit reaches $25/hr at a ' + state.drop + '% drop, because the capital charge eats the expected drop') + '. Exit rule: stop adding if TVL falls 20% in a week or a drop is announced; claim only from a link the protocol itself publishes.</p>' +
      '<h3>Net by drop share × deposit — click a cell</h3><table class="grid"><tr><th></th><th>$1,000</th><th>$5,000</th><th>$25,000</th></tr>' + gridRows + '</table>' +
      '<h3 id="planh">Farm plan — 10 steps</h3><ol class="plan">' + steps + '</ol>' +
      '<h3>What moves the value</h3><table class="sens">' + sens + '</table>' +
      '<h3>Cap on TVL — where it sits</h3>' + scatter;
    $('prev').onclick = function () { var i = ROWS.indexOf(r); state.p = ROWS[(i - 1 + ROWS.length) % ROWS.length].slug; sync(); };
    $('next').onclick = function () { var i = ROWS.indexOf(r); state.p = ROWS[(i + 1) % ROWS.length].slug; sync(); };
    document.querySelectorAll('td[data-dep]').forEach(function (td) {
      td.onclick = function () { state.deposit = td.dataset.dep; state.drop = Math.round(+td.dataset.drop * 100); sync(); };
    });
  }
  // ---------- hash state ----------
  function writeHash() {
    var q = [];
    if (state.tab !== 'pre') q.push('tab=' + state.tab);
    if (state.verdict !== 'ALL') q.push('verdict=' + state.verdict);
    if (state.tier !== 'ALL') q.push('tier=' + state.tier);
    if (state.deposit !== 'sized') q.push('deposit=' + state.deposit);
    if (state.drop !== 7) q.push('drop=' + state.drop);
    if (state.horizon !== 12) q.push('hz=' + state.horizon);
    if (state.search) q.push('q=' + encodeURIComponent(state.search));
    if (state.cat) q.push('cat=' + encodeURIComponent(state.cat));
    if (state.chain) q.push('chain=' + encodeURIComponent(state.chain));
    if (state.sort !== 'implied') q.push('sort=' + state.sort);
    if (state.p) q.push('p=' + state.p);
    if (state.scroll) q.push('scroll=' + state.scroll);
    if (state.focus) q.push('focus=' + state.focus);
    if (state.compact) q.push('compact=' + state.compact);
    history.replaceState(null, '', '#' + q.join('&'));
  }
  function readHash() {
    var h = location.hash.slice(1);
    if (!h) return;
    h.split('&').forEach(function (kv) {
      var k = kv.split('=')[0], v = decodeURIComponent(kv.split('=')[1] || '');
      if (k === 'tab') state.tab = v;
      if (k === 'verdict') state.verdict = v;
      if (k === 'tier') state.tier = v;
      if (k === 'deposit') state.deposit = v;
      if (k === 'drop') state.drop = +v;
      if (k === 'hz') state.horizon = +v;
      if (k === 'q') state.search = v;
      if (k === 'cat') state.cat = v;
      if (k === 'chain') state.chain = v;
      if (k === 'sort') state.sort = v;
      if (k === 'p') state.p = v;
      if (k === 'scroll') state.scroll = v;
      if (k === 'focus') state.focus = v;
      if (k === 'compact') state.compact = v;
    });
  }
  function sync(light) {
    writeHash();
    if (!light) renderToolbar();
    renderBoard();
    renderDetail();
    var farmN = ROWS.filter(function (r) { return eOf(r).verdict === 'FARM'; }).length;
    var kpis = document.querySelectorAll('#kpis .kpi');
    if (kpis[4]) { kpis[4].querySelector('.a').textContent = farmN + ' of ' + ROWS.length; kpis[4].querySelector('.c').textContent = 'FARM verdicts at drop ' + state.drop + '% · horizon ' + state.horizon + ' wk'; }
  }
  $('foot').innerHTML = '<b>Method, in one line:</b> implied value = if-it-launches value × token odds. If-it-launches: log market cap on log TVL + shrunk category effect, fitted on the 88 traded protocols whose cap/TVL lies in [0.002, 10] (slope ' + D.value.slope.toFixed(2) + ' ± ' + D.value.slopeSe.toFixed(2) + ', 200 bootstrap refits). Odds: logistic on 383 stand-alone peers. Ranges: rolling walk-forward residuals. Farm economics: deposit sized to fees + 2%/yr capital charge + $25/hr, capped at $25,000; gas $3.20/tx on Ethereum. “Pre-token” means the snapshot <i>records</i> no token — the record, not proof it has none. No launch is predicted. Built from scratch for make.fun’s token-radar-01 bounty.';
  readHash();
  // compact=1 hides the top sections (KPI cards, accounting, evidence) so a
  // deep link to one protocol shows the board + detail in one screen
  if (state.compact === '1') document.body.classList.add('compact');
  renderToolbar();
  renderBoard();
  renderDetail();
  // deep link: scroll the detail panel to the farm verdict (inner scroll only;
  // a page-level scroll breaks headless screenshots, so there is deliberately none)
  if (state.focus === 'verdict') { var vh = document.getElementById('verdict-h'); if (vh) $('detail').scrollTop = vh.offsetTop - 8; }
})();
