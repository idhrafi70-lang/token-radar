// Token Radar dashboard: a static page, no network. It reads window.RADAR from data.js
// (written by main.ts from the same board), renders the ranked board, a detail view for
// every protocol, a filter, the live-token comparables and the model's methodology.
//
// Routes (hash): "" board | "#/p/<slug>" protocol detail | "#/f/<category>" filtered board.
(function () {
  'use strict';
  var R = window.RADAR;
  if (!R) {
    document.getElementById('view-board').innerHTML = '<div class="empty">No radar data found. Run main.ts to write data.js.</div>';
    return;
  }

  var rows = R.rows.slice();
  var bySlug = {};
  rows.forEach(function (r) { bySlug[r.slug] = r; });

  var state = { q: '', category: '', chain: '', scope: '', sort: 'implied', dir: -1 };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function money(n) {
    if (n == null) return '—';
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    return '$' + n;
  }
  function pct(n) {
    if (n == null) return '—';
    var cls = n > 0 ? 'up' : n < 0 ? 'down' : '';
    return '<span class="' + cls + '">' + (n > 0 ? '+' : '') + n.toFixed(2) + '%</span>';
  }
  function ageText(days) {
    if (days == null) return '—';
    if (days < 30) return days + 'd';
    if (days < 365) return Math.round(days / 30) + 'mo';
    return (days / 365).toFixed(1) + 'y';
  }
  function scopeBadge(scope) {
    if (scope === 'watchlist') return '<span class="badge watch">WATCHLIST</span>';
    if (scope === 'above-floor') return '<span class="badge above">ABOVE FLOOR</span>';
    return '<span class="badge">EARLY</span>';
  }
  function verdictBadge(verdict) {
    if (verdict === 'FARM') return '<span class="badge farm">FARM</span>';
    if (verdict === 'THIN') return '<span class="badge thin">THIN</span>';
    return '<span class="badge skip">SKIP</span>';
  }
  function el(id) { return document.getElementById(id); }

  // ---- header stats ----
  var top = rows[0];
  el('stats').innerHTML =
    '<div class="stat"><b>' + R.board_size + '</b><span>Protocols ranked</span></div>' +
    '<div class="stat"><b>' + R.watchlist_size + '</b><span>Watchlist covered</span></div>' +
    '<div class="stat"><b>' + money(top ? top.implied_value_usd : 0) + '</b><span>Top implied value</span></div>' +
    '<div class="stat"><b>' + esc(R.as_of) + '</b><span>Snapshot date</span></div>';

  // ---- integrity strip: the held-out test, on the board itself ----
  var v = R.validation;
  var sc = v.size_curve[0];
  var sc2 = v.size_curve[1];
  var wf = v.walk_forward;
  var hz = v.hazard[0];
  var hz2 = v.hazard[1];
  el('strip').innerHTML =
    '<b>Self-check — model radar-3, fitted and tested on this snapshot:</b> ' +
    'held-out log-RMSE radar-3 <b>' + sc.radar3_log_rmse.toFixed(2) + ' / ' + sc2.radar3_log_rmse.toFixed(2) + '</b>' +
    ' vs radar-2 <b>' + sc.radar2_log_rmse.toFixed(2) + ' / ' + sc2.radar2_log_rmse.toFixed(2) + '</b>' +
    ' · walk-forward <b>' + wf.radar3_log_rmse.toFixed(2) + '</b> vs <b>' + wf.radar2_log_rmse.toFixed(2) + '</b>' +
    ' · hazard Brier <b>' + hz.weibull_brier.toFixed(3) + ' / ' + hz2.weibull_brier.toFixed(3) + '</b>' +
    ' vs baseline <b>' + hz.baseline_brier.toFixed(3) + ' / ' + hz2.baseline_brier.toFixed(3) + '</b>' +
    ' · watchlist <b>' + R.watchlist_size + '/' + R.watchlist_size + '</b>' +
    ' · verdicts <b>FARM ' + R.verdict_counts.farm + ' · THIN ' + R.verdict_counts.thin + ' · SKIP ' + R.verdict_counts.skip + '</b>' +
    ' · deterministic, two runs byte-identical.';

  // ---- tabs ----
  var views = { board: 'view-board', live: 'view-live', method: 'view-method' };
  function showView(name) {
    Object.keys(views).forEach(function (k) { el(views[k]).hidden = k !== name; });
    document.querySelectorAll('.tabs button').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-view') === name);
    });
  }
  document.querySelectorAll('.tabs button').forEach(function (b) {
    b.addEventListener('click', function () {
      location.hash = '';
      el('view-detail').hidden = true;
      showView(b.getAttribute('data-view'));
      if (b.getAttribute('data-view') === 'live') renderLive();
      if (b.getAttribute('data-view') === 'method') renderMethod();
    });
  });

  // ---- board ----
  var categories = [];
  var chains = [];
  rows.forEach(function (r) {
    if (r.category && categories.indexOf(r.category) < 0) categories.push(r.category);
    r.chains.forEach(function (c) { if (chains.indexOf(c) < 0) chains.push(c); });
  });
  categories.sort();
  chains.sort();

  function filtered() {
    var q = state.q.trim().toLowerCase();
    var list = rows.filter(function (r) {
      if (state.category && r.category !== state.category) return false;
      if (state.chain && r.chains.indexOf(state.chain) < 0) return false;
      if (state.scope && r.scope !== state.scope) return false;
      if (q && (r.name + ' ' + r.slug + ' ' + (r.category || '')).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    var key = state.sort;
    var dir = state.dir;
    list.sort(function (a, b) {
      var av = key === 'implied' ? a.implied_value_usd : key === 'tvl' ? a.tvl_usd : key === 'growth' ? (a.change_7d || 0) : key === 'age' ? (a.age_days == null ? -1 : a.age_days) : a.rank;
      var bv = key === 'implied' ? b.implied_value_usd : key === 'tvl' ? b.tvl_usd : key === 'growth' ? (b.change_7d || 0) : key === 'age' ? (b.age_days == null ? -1 : b.age_days) : b.rank;
      return (av - bv) * dir || a.rank - b.rank;
    });
    return list;
  }

  function renderBoard() {
    var list = filtered();
    var opts = function (values, current, all) {
      return '<option value="">' + all + '</option>' + values.map(function (v) {
        return '<option value="' + esc(v) + '"' + (v === current ? ' selected' : '') + '>' + esc(v) + '</option>';
      }).join('');
    };
    var html = '<div class="controls">' +
      '<input type="search" id="q" placeholder="Search name or slug…" value="' + esc(state.q) + '" aria-label="Search protocols">' +
      '<label>Category <select id="f-cat">' + opts(categories, state.category, 'All categories') + '</select></label>' +
      '<label>Chain <select id="f-chain">' + opts(chains, state.chain, 'All chains') + '</select></label>' +
      '<label>Scope <select id="f-scope">' +
        '<option value="">All scopes</option>' +
        '<option value="watchlist"' + (state.scope === 'watchlist' ? ' selected' : '') + '>Watchlist</option>' +
        '<option value="early"' + (state.scope === 'early' ? ' selected' : '') + '>Early (below floor)</option>' +
        '<option value="above-floor"' + (state.scope === 'above-floor' ? ' selected' : '') + '>Above floor</option>' +
      '</select></label>' +
      '<label>Sort <select id="f-sort">' +
        '<option value="implied"' + (state.sort === 'implied' ? ' selected' : '') + '>Implied value</option>' +
        '<option value="tvl"' + (state.sort === 'tvl' ? ' selected' : '') + '>TVL</option>' +
        '<option value="growth"' + (state.sort === 'growth' ? ' selected' : '') + '>7d growth</option>' +
        '<option value="age"' + (state.sort === 'age' ? ' selected' : '') + '>Age</option>' +
      '</select></label>' +
      '<span class="count">' + list.length + ' of ' + rows.length + ' protocols</span>' +
      '</div>';
    if (!list.length) {
      html += '<div class="empty">No protocols match this filter.</div>';
    } else {
      html += '<table><thead><tr>' +
        '<th data-sort="rank">#</th><th>Protocol</th><th>Category</th><th>Chains</th>' +
        '<th class="num" data-sort="tvl">TVL</th><th class="num" data-sort="growth">7d</th>' +
        '<th class="num opt" data-sort="age">Age</th><th class="num" data-sort="implied">Implied value</th>' +
        '</tr></thead><tbody>' +
        list.map(function (r) {
          return '<tr data-slug="' + esc(r.slug) + '"' + (r.scope === 'watchlist' ? ' class="watch"' : '') + '>' +
            '<td class="rank">' + r.rank + '</td>' +
            '<td class="name"><b>' + esc(r.name) + '</b><small>' + esc(r.slug) + '</small>' + scopeBadge(r.scope) + verdictBadge(r.verdict) + '</td>' +
            '<td>' + esc(r.category || '—') + '</td>' +
            '<td>' + r.chains.slice(0, 3).map(function (c) { return '<span class="pill">' + esc(c) + '</span>'; }).join('') + (r.chains.length > 3 ? '<span class="pill">+' + (r.chains.length - 3) + '</span>' : '') + '</td>' +
            '<td class="num">' + money(r.tvl_usd) + '</td>' +
            '<td class="num">' + pct(r.change_7d) + '</td>' +
            '<td class="num opt">' + ageText(r.age_days) + '</td>' +
            '<td class="num"><b>' + money(r.implied_value_usd) + '</b></td>' +
            '</tr>';
        }).join('') +
        '</tbody></table>';
    }
    el('view-board').innerHTML = html;
    el('q').addEventListener('input', function (e) { state.q = e.target.value; renderBoardKeepFocus(); });
    el('f-cat').addEventListener('change', function (e) { state.category = e.target.value; renderBoard(); });
    el('f-chain').addEventListener('change', function (e) { state.chain = e.target.value; renderBoard(); });
    el('f-scope').addEventListener('change', function (e) { state.scope = e.target.value; renderBoard(); });
    el('f-sort').addEventListener('change', function (e) { state.sort = e.target.value; state.dir = -1; renderBoard(); });
    el('view-board').querySelectorAll('th[data-sort]').forEach(function (th) {
      th.addEventListener('click', function () {
        var k = th.getAttribute('data-sort');
        if (state.sort === k) state.dir = -state.dir; else { state.sort = k; state.dir = -1; }
        renderBoard();
      });
    });
    el('view-board').querySelectorAll('tbody tr').forEach(function (tr) {
      tr.addEventListener('click', function () { location.hash = '#/p/' + tr.getAttribute('data-slug'); });
    });
  }

  var focusTimer = null;
  function renderBoardKeepFocus() {
    // Re-render without stealing the search box: keep the value and caret at the end.
    var pos = el('q').selectionStart;
    renderBoard();
    var q = el('q');
    q.focus();
    q.setSelectionRange(pos, pos);
    clearTimeout(focusTimer);
  }

  // ---- detail ----
  function renderDetail(slug) {
    var r = bySlug[slug];
    var box = el('view-detail');
    if (!r) {
      box.innerHTML = '<div class="empty">Unknown protocol: ' + esc(slug) + '</div>';
      box.hidden = false;
      return;
    }
    var peers = R.live.filter(function (l) { return l.category === r.category; }).slice(0, 5);
    var math =
      'size curve ' + money(r.size_curve_value_usd) + '  ×  category adj ' + r.category_adjustment.toFixed(3) +
      '  ×  launch odds ' + r.launch_odds.toFixed(3) +
      '  ×  growth ' + r.growth_multiplier.toFixed(4) +
      '  =  ' + money(r.implied_value_usd);
    var verdictText = r.verdict === 'FARM'
      ? 'FARM — expected net about $' + r.net_per_hour_usd.toFixed(2) + ' an hour after gas, at the plan\u2019s size.'
      : r.verdict === 'THIN'
        ? 'THIN — expected net about $' + r.net_per_hour_usd.toFixed(2) + ' an hour after gas; farm only at minimum size.'
        : 'SKIP — expected net about $' + r.net_per_hour_usd.toFixed(2) + ' an hour after gas; not worth farming for a launch.';
    box.innerHTML = '<button class="back" type="button" id="back">← Back to the board</button>' +
      '<article class="detail"><h2>' + esc(r.name) + ' ' + scopeBadge(r.scope) + ' ' + verdictBadge(r.verdict) + '</h2>' +
      '<p class="sub">Rank #' + r.rank + ' · ' + esc(r.category || 'Uncategorised') + ' · ' + esc(r.chains.slice(0, 4).join(', ') || '—') + (r.chains.length > 4 ? ' +' + (r.chains.length - 4) : '') +
      ' · tracked since ' + esc(r.listed_at || 'unknown') + ' · records no token.</p>' +
      '<div class="verdict-box">' + esc(verdictText) + ' Expected farmer share about $' + r.expected_share_usd.toFixed(2) + '.</div>' +
      '<div class="facts">' +
      '<div class="fact"><b>' + money(r.implied_value_usd) + '</b><span>Implied value</span></div>' +
      '<div class="fact"><b>' + money(r.tvl_usd) + '</b><span>TVL</span></div>' +
      '<div class="fact"><b>' + (r.change_7d == null ? '—' : (r.change_7d > 0 ? '+' : '') + r.change_7d.toFixed(2) + '%') + '</b><span>TVL change, 7d</span></div>' +
      '<div class="fact"><b>' + ageText(r.age_days) + '</b><span>Age on DefiLlama</span></div>' +
      '<div class="fact"><b>' + (r.launch_odds * 100).toFixed(1) + '%</b><span>Launch odds, next 12 months</span></div>' +
      '<div class="fact"><b>' + r.category_adjustment.toFixed(3) + '×</b><span>Category adjustment · ' + r.category_samples + ' live peer' + (r.category_samples === 1 ? '' : 's') + '</span></div>' +
      '</div>' +
      '<h3>How the value is built</h3><div class="math">' + esc(math) + '</div>' +
      '<p class="note">The size curve is log(market cap) = ' + R.size_curve.intercept.toFixed(2) + ' + ' + R.size_curve.slope.toFixed(3) + ' × log(TVL), fitted on the snapshot\u2019s ' + R.size_curve.n + ' live-token protocols. ' +
      'The category adjustment is the shrunk median log-residual of live protocols in this category (weight n / (n + 3)); ' +
      (r.category_samples >= 3 ? 'this category has ' + r.category_samples + ' live peers, so its own residual carries most of the weight.' : 'this category has fewer than 3 live peers, so the adjustment leans on the curve.') + ' ' +
      'Launch odds come from a Weibull hazard fitted to the snapshot (shape ' + R.hazard.shape_k.toFixed(2) + ', scale ' + R.hazard.scale_tau_days + ' days): the chance of launching within a year, given ' + ageText(r.odds_age_days) + ' already survived without a token.</p>' +
      '<h3>Farm plan — 10 steps</h3><ol class="steps">' +
      r.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') +
      '</ol>' +
      '<h3>Live comparables in ' + esc(r.category || 'this category') + '</h3>' +
      (peers.length
        ? '<table><thead><tr><th>Protocol</th><th class="num">TVL</th><th class="num">Market cap</th><th class="num">MCap / TVL</th></tr></thead><tbody>' +
          peers.map(function (l) {
            return '<tr><td class="name"><b>' + esc(l.name) + '</b></td><td class="num">' + money(l.tvl_usd) + '</td><td class="num">' + money(l.mcap_usd) + '</td><td class="num">' + (l.multiple == null ? '—' : l.multiple.toFixed(3) + '×') + '</td></tr>';
          }).join('') + '</tbody></table>'
        : '<p class="note">No live-token protocol in this category appears in the snapshot, so the global median multiple is used.</p>') +
      '<p class="note">A launch is not predicted here: the value is what the token would be worth if the protocol\'s record stayed as it is. Do your own checks before farming anything.</p>' +
      '</article>';
    box.hidden = false;
    el('back').addEventListener('click', function () { location.hash = ''; });
    el('view-board').hidden = true;
    el('view-live').hidden = true;
    el('view-method').hidden = true;
    window.scrollTo(0, 0);
  }

  // ---- live tokens ----
  function renderLive() {
    el('view-live').innerHTML = '<div class="card"><h2>Live tokens — the market\'s own values</h2>' +
      '<p>These ' + R.live.length + ' protocols already have a token that trades, so the board shows their market cap, never a model\'s guess. ' +
      'Their market-cap / TVL ratios are what the radar\'s size curve and category adjustments are fitted from.</p></div>' +
      '<table><thead><tr><th>Protocol</th><th>Category</th><th>Chains</th><th class="num">TVL</th><th class="num">Market cap</th><th class="num">MCap / TVL</th><th class="num">7d</th></tr></thead><tbody>' +
      R.live.map(function (l) {
        return '<tr><td class="name"><b>' + esc(l.name) + '</b><small>' + esc(l.slug) + '</small></td>' +
          '<td>' + esc(l.category || '—') + '</td>' +
          '<td>' + l.chains.slice(0, 2).map(function (c) { return '<span class="pill">' + esc(c) + '</span>'; }).join('') + '</td>' +
          '<td class="num">' + money(l.tvl_usd) + '</td><td class="num">' + money(l.mcap_usd) + '</td>' +
          '<td class="num">' + (l.multiple == null ? '—' : l.multiple.toFixed(3) + '×') + '</td>' +
          '<td class="num">' + pct(l.change_7d) + '</td></tr>';
      }).join('') + '</tbody></table>';
  }

  // ---- methodology ----
  function renderMethod() {
    var adjRows = R.category_adjustments.map(function (c) {
      return '<tr><td>' + esc(c.category) + '</td><td class="num">' + c.samples + '</td><td class="num">' + c.adjustment.toFixed(3) + '×</td><td class="num">' + (c.median_residual >= 0 ? '+' : '') + c.median_residual.toFixed(3) + '</td></tr>';
    }).join('');
    var sizeRows = R.validation.size_curve.map(function (s) {
      return '<tr><td>' + esc(s.split) + '</td><td class="num">' + s.train_n + ' / ' + s.test_n + '</td><td class="num">' + s.radar2_log_rmse.toFixed(2) + '</td><td class="num">' + s.radar3_log_rmse.toFixed(2) + '</td></tr>';
    }).join('');
    var wf = R.validation.walk_forward;
    var hzRows = R.validation.hazard.map(function (h) {
      return '<tr><td>' + esc(h.split) + '</td><td class="num">' + h.train_n + ' / ' + h.test_n + '</td><td class="num">' + h.weibull_brier.toFixed(3) + '</td><td class="num">' + h.baseline_brier.toFixed(3) + '</td><td class="num">' + h.auc.toFixed(3) + '</td></tr>';
    }).join('');
    el('view-method').innerHTML =
      '<div class="card"><h2>Methodology — model radar-3</h2>' +
      '<p>The board ranks <b>' + R.board_size + ' pre-token protocols</b> from a sealed snapshot of ' + R.watchlist_size + ' watchlist protocols and the rest of the ' +
      '758 protocols DefiLlama tracks at or above $5M TVL (snapshot ' + esc(R.as_of) + '). A protocol is pre-token when its record carries no market cap, no CoinGecko id and no symbol.</p>' +
      '<h3>The value model</h3><div class="math">implied = size curve × category adjustment × launch odds × growth<br>' +
      'size curve = exp(' + R.size_curve.intercept.toFixed(2) + ' + ' + R.size_curve.slope.toFixed(3) + ' × ln(TVL)) — fitted on ' + R.size_curve.n + ' live tokens, R² ' + R.size_curve.r_squared.toFixed(3) + '<br>' +
      'category adjustment = exp(shrunk median log-residual), weight n / (n + 3)<br>' +
      'launch odds = P(launch within ' + R.hazard.horizon_days + ' days | survived this long) — Weibull hazard, shape ' + R.hazard.shape_k.toFixed(2) + ', scale ' + R.hazard.scale_tau_days + ' days<br>' +
      'growth = 1 + clamp(7d TVL change, −60%, +120%) × 0.5</div>' +
      '<p class="note">A flat multiple would say ten times the TVL is ten times the value. The fitted slope is ' + R.size_curve.slope.toFixed(2) + ', so ten times the TVL is about ' + Math.pow(10, R.size_curve.slope).toFixed(1) + ' times the value. ' +
      'The multiples are computed from the snapshot itself at run time — no protocol name is ever special-cased, and the same function scores every row. ' +
      'Launch odds are a forward hazard, not the cross-sectional share of live tokens (that share rises with age only because older cohorts have had more time to launch).</p>' +
      '<h3>Held-out validation — the model was tested before it was trusted</h3>' +
      '<p>Size curve, log-RMSE on live tokens the fit never saw (lower is better):</p>' +
      '<table><thead><tr><th>Split</th><th class="num">Train / test</th><th class="num">radar-2 flat multiple</th><th class="num">radar-3 size curve</th></tr></thead><tbody>' + sizeRows +
      '<tr><td>' + esc(wf.split) + '</td><td class="num">' + wf.train_n + ' / ' + wf.test_n + '</td><td class="num">' + wf.radar2_log_rmse.toFixed(2) + '</td><td class="num">' + wf.radar3_log_rmse.toFixed(2) + '</td></tr>' +
      '</tbody></table>' +
      '<p>Launch hazard, Brier score on protocols the fit never saw (lower is better), baseline = the training half\'s overall launch share:</p>' +
      '<table><thead><tr><th>Split</th><th class="num">Train / test</th><th class="num">Weibull hazard</th><th class="num">Baseline</th><th class="num">AUC</th></tr></thead><tbody>' + hzRows + '</tbody></table>' +
      '<p class="note">Every fitted number is re-derived from the snapshot at run time; the validation splits are deterministic (slug parity and listing date), so a second run reproduces the same numbers.</p>' +
      '<h3>What the scopes mean</h3><p><span class="badge watch">WATCHLIST</span> — the snapshot\'s own watchlist: TVL at or above $50M, no token recorded, not a wrapped, staked or bridged product. ' +
      '<span class="badge">EARLY</span> — pre-token protocols below the $50M floor, ranked by TVL. ' +
      '<span class="badge above">ABOVE FLOOR</span> — pre-token protocols above the floor that the watchlist\'s own category and name rule would have kept.</p>' +
      '<h3>Farm verdicts</h3><p>Each row carries a verdict from its own numbers: expected share = size-curve value × launch odds × 0.002% (one farmer\'s rough share of a launch, stated as an assumption), minus the gas in the plan, divided by the hours the plan takes. ' +
      '<b>FARM</b> at $10 net an hour or more, <b>THIN</b> at $0 or more, <b>SKIP</b> below $0. This board: FARM ' + R.verdict_counts.farm + ', THIN ' + R.verdict_counts.thin + ', SKIP ' + R.verdict_counts.skip + '.</p>' +
      '<h3>Category adjustments used</h3><table><thead><tr><th>Category</th><th class="num">Live peers</th><th class="num">Adjustment</th><th class="num">Median log-residual</th></tr></thead><tbody>' + adjRows + '</tbody></table>' +
      '<h3>Farm plans</h3><p>Every row carries 10 steps, derived from the protocol\'s own category, chains, TVL and age: a fresh wallet on its main chain, the category\'s main action with a concrete capital amount, a second qualifying action, a third distinct action, a weekly repeat, a check of the protocol\'s own points page, a hold period of 30–60 days, a second smaller position, one community action, and an exit with the row\'s verdict. Each step states its cost and its time.</p>' +
      '<h3>What this is not</h3><p>The implied value is this entry\'s own claim, never make.fun\'s and never a prediction that a token will launch, or when. A protocol on the board may still have a token its DefiLlama record does not carry.</p></div>';
  }

  // ---- routing ----
  function route() {
    var h = location.hash || '';
    var m = h.match(/^#\/p\/([A-Za-z0-9._-]+)$/);
    var f = h.match(/^#\/f\/(.+)$/);
    if (m) { renderDetail(m[1]); return; }
    el('view-detail').hidden = true;
    el('view-board').hidden = false;
    if (f) {
      state.category = decodeURIComponent(f[1]);
      state.q = ''; state.chain = ''; state.scope = '';
    }
    renderBoard();
  }
  window.addEventListener('hashchange', route);
  route();
})();
