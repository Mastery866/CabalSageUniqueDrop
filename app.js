/* Unique drop tracker: React interface. Views are pure components so they can be rendered and tested on their own. */
(function (root) {
  'use strict';
  var C = root.DropCore, S = root.DropStore, R = root.React, h = R.createElement;
  var useState = R.useState, useEffect = R.useEffect, useMemo = R.useMemo, useRef = R.useRef;
  var fmt = C.fmt, fmtDay = C.fmtDay;
  var TABS = [['players', 'Players'], ['drops', 'Drops'], ['prices', 'Prices'], ['insights', 'Insights'], ['setup', 'Setup']];

  function hue(name) { var x = 0; for (var i = 0; i < name.length; i++) x = (x * 31 + name.charCodeAt(i)) % 360; return x; }
  function Dot(p) { return h('i', { className: 'dot', style: { background: 'hsl(' + hue(p.name) + ' 68% 58%)' } }); }
  function Tag(p) { return p.tag ? h('span', { className: 'text-xs text-muted mr-1.5 font-normal' }, p.tag) : null; }
  function Big() { return h('span', { className: 'pill-big', title: 'At or above your alert amount' }, 'BIG'); }
  function Empty(p) { return h('div', { className: 'py-8 text-center text-muted' }, p.children); }
  function Label(p) { return h('span', { className: 'block text-[11px] font-semibold tracking-[0.1em] uppercase text-muted mb-1.5' }, p.children); }

  /* ---------- top summary ---------- */
  function Kpis(p) {
    var rows = p.rows, players = p.players, cur = p.config.currency;
    var total = rows.reduce(function (s, d) { return s + d.price; }, 0), priced = p.priced;
    var top = players[0], nbig = rows.filter(function (d) { return d.big; }).length;
    function K(label, value, sub, cls, small) {
      return h('div', { className: 'card px-4 py-3.5 min-w-0 ' + (cls || ''), key: label },
        h(Label, null, label),
        h('div', { className: 'font-display font-bold leading-tight break-words tabular-nums ' + (small ? 'text-xl' : 'text-[28px]') }, value),
        h('div', { className: 'text-xs text-muted mt-0.5 break-words' }, sub));
    }
    var days = p.dayCount;
    var tiles = [
      K('Drops', rows.length, (p.day ? fmtDay(p.day) : days + (days === 1 ? ' day' : ' days')) + ' logged'),
      K('Players', players.length, players.length ? 'with at least one drop' : 'none yet'),
      priced ? K('Est. value', [fmt(total), h('small', { key: 's', className: 'text-sm font-medium text-muted ml-1' }, cur)], rows.length ? 'avg ' + fmt(total / rows.length) + ' per drop' : '', 'kpi-hot')
        : K('Est. value', 'Set prices', 'Add item prices in the Prices tab.', 'kpi-hot', true),
      K(priced ? 'Top earner' : 'Most drops', top ? top.name : '-', top ? (priced ? fmt(top.value) + ' ' + cur + ' from ' : '') + top.drops + ' drops' : '', '', true)
    ];
    if (p.config.alertThreshold > 0) tiles.push(K('Big drops', nbig, 'at or above ' + fmt(p.config.alertThreshold) + ' ' + cur, nbig ? 'kpi-alert' : ''));
    return h('section', { className: 'grid gap-3 grid-cols-[repeat(auto-fit,minmax(190px,1fr))]', 'aria-label': 'Summary' }, tiles);
  }

  /* ---------- filters ---------- */
  function Chips(p) {
    return h('div', { className: 'flex flex-wrap gap-1.5' }, p.list.map(function (x) {
      return h('button', { key: x[0], type: 'button', className: 'chip', 'aria-pressed': !!p.sel[x[0]], onClick: function () { p.onToggle(x[0]); } },
        p.dots ? h(Dot, { name: x[0] }) : null, x[0], h('span', { className: 'font-mono text-muted' }, x[1]));
    }));
  }
  function FilterBar(p) {
    return h('section', { className: 'card grid gap-3 px-4 py-3', 'aria-label': 'Filters' },
      h('div', { className: 'flex flex-wrap gap-2 items-center' },
        h('input', { type: 'search', id: 'q', className: 'input flex-1 min-w-[200px]', placeholder: 'Search player, item or map', 'aria-label': 'Search drops', value: p.f.q, onChange: function (e) { p.set({ q: e.target.value }); } }),
        h('select', { id: 'day', className: 'input', 'aria-label': 'Day', value: p.f.day, onChange: function (e) { p.set({ day: e.target.value }); } },
          [h('option', { key: '', value: '' }, 'All days')].concat(p.days.map(function (d) { return h('option', { key: d, value: d }, fmtDay(d)); }))),
        h('button', { type: 'button', className: 'btn ghost', onClick: p.reset }, 'Reset')),
      h('div', { className: 'grid grid-cols-[44px_minmax(0,1fr)] gap-2 items-start' }, h('span', { className: 'text-[11px] font-semibold tracking-[0.1em] uppercase text-muted mt-1.5' }, 'Item'),
        h(Chips, { list: p.itemCounts, sel: p.f.items, dots: true, onToggle: function (v) { p.toggle('items', v); } })),
      h('div', { className: 'grid grid-cols-[44px_minmax(0,1fr)] gap-2 items-start' }, h('span', { className: 'text-[11px] font-semibold tracking-[0.1em] uppercase text-muted mt-1.5' }, 'Map'),
        h(Chips, { list: p.mapCounts, sel: p.f.maps, onToggle: function (v) { p.toggle('maps', v); } })));
  }

  /* ---------- players ---------- */
  function Alerts(p) {
    var list = C.bigDrops(p.rows).slice(0, 6);
    if (!p.config.alertThreshold || !list.length) return null;
    return h('div', { className: 'card alert-card p-4 mb-4' },
      h('div', { className: 'flex flex-wrap items-baseline justify-between gap-2 mb-3' },
        h('h3', { className: 'font-display font-semibold text-[15px]' }, 'Big drops'),
        h('span', { className: 'text-xs text-muted' }, 'Items worth at least ' + fmt(p.config.alertThreshold) + ' ' + p.config.currency)),
      h('div', { className: 'grid gap-2.5 grid-cols-[repeat(auto-fill,minmax(230px,1fr))]' }, list.map(function (d) {
        return h('div', { key: d.key || d.n, className: 'rounded-xl border border-line bg-card2 px-3 py-2.5 min-w-0' },
          h('div', { className: 'font-semibold break-words' }, h(Dot, { name: d.item }), ' ', d.item),
          h('div', { className: 'text-sm mt-0.5' }, h(Tag, { tag: d.tag }), d.player, ' in ', d.map),
          h('div', { className: 'flex justify-between mt-1 text-xs text-muted font-mono' }, h('span', null, fmtDay(d.date) + ' ' + d.time), h('span', { className: 'text-accent font-semibold' }, fmt(d.price))));
      })));
  }
  function Podium(p) {
    var cls = ['md:order-2', 'md:order-1', 'md:order-3'], med = ['m1', 'm2', 'm3'];
    return h('div', { className: 'grid gap-3 mb-4 items-end md:grid-cols-[1fr_1.14fr_1fr]' }, p.players.slice(0, 3).map(function (pl, i) {
      var best = C.bestItem(pl);
      return h('article', { key: pl.key, className: 'card pod pod' + (i + 1) + ' ' + cls[i] + ' ' + (i === 0 ? 'py-6 px-4' : 'p-4') },
        h('span', { className: 'medal ' + med[i] }, i + 1),
        h('div', { className: 'font-display font-semibold text-lg break-words' }, h(Tag, { tag: pl.tag }), pl.name, pl.big ? ' ' : null, pl.big ? h(Big) : null),
        h('div', { className: 'font-display font-bold tabular-nums break-words mt-1 ' + (i === 0 ? 'text-[30px] text-gold' : 'text-[26px]') },
          p.priced ? fmt(pl.value) : pl.drops, h('small', { className: 'text-xs font-medium text-muted ml-1' }, p.priced ? p.config.currency : 'drops')),
        h('div', { className: 'text-xs text-muted mt-1' }, (p.priced ? pl.drops + ' drops \u00b7 ' : '') + (best ? best.name + ' x' + best.count : '')));
    }));
  }
  /* Drop times for one item: a short summary, with the full list (grouped by day) one click away. */
  function TimesCell(p) {
    var open = useState(false), isOpen = open[0], setOpen = open[1];
    var t = p.times, last = t[t.length - 1];
    var byDay = {}, order = [];
    t.forEach(function (x) { if (!byDay[x.date]) { byDay[x.date] = []; order.push(x.date); } byDay[x.date].push(x.time); });
    if (t.length <= 2) return h('span', null, t.map(function (x) { return fmtDay(x.date) + ' ' + x.time; }).join(', '));
    return h('div', null,
      h('div', { className: 'flex flex-wrap items-center gap-x-2 gap-y-1' },
        h('span', null, 'Last ' + fmtDay(last.date) + ' ' + last.time),
        h('span', { className: 'text-muted' }, '\u00b7 ' + order.length + (order.length === 1 ? ' day' : ' days')),
        h('button', { type: 'button', className: 'underline text-accent', 'aria-expanded': isOpen, onClick: function () { setOpen(!isOpen); } }, isOpen ? 'Hide' : 'All times')),
      isOpen ? h('ul', { className: 'mt-1.5 grid gap-0.5 list-none p-0 m-0 max-h-56 overflow-y-auto' }, order.slice().reverse().map(function (d) {
        return h('li', { key: d }, h('span', { className: 'text-fg' }, fmtDay(d)), ' ', byDay[d].join(', '));
      })) : null);
  }
  function PlayerRow(p) {
    var pl = p.pl, cur = p.config.currency;
    var body = Object.keys(pl.items).sort(function (a, b) { return pl.items[b].count - pl.items[a].count || a.localeCompare(b); }).map(function (name) {
      var it = pl.items[name], price = p.prices[name] || 0;
      return h('tr', { key: name },
        h('td', { className: 'item' }, h(Dot, { name: name }), ' ', name),
        h('td', { className: 'num' }, 'x' + it.count), h('td', { className: 'num' }, price ? fmt(price) : '-'), h('td', { className: 'num' }, price ? fmt(it.value) : '-'),
        h('td', { className: 'tms' }, h(TimesCell, { times: it.times })));
    });
    return h('details', { className: 'border-t border-line', open: !!p.open, onToggle: function (e) { p.onOpen(pl.key, e.currentTarget.open); } },
      h('summary', { className: 'prow' },
        h('span', { className: 'rank' + (p.i < 3 ? ' top' : '') }, p.i + 1),
        h('span', { className: 'pname' }, h(Tag, { tag: pl.tag }), pl.name, pl.big ? ' ' : null, pl.big ? h(Big) : null),
        h('span', { className: 'pnum d' }, pl.drops),
        h('span', { className: 'pnum v' }, p.priced ? fmt(pl.value) : '-'),
        h('span', { className: 'meter' }, h('i', { style: { width: p.share + '%' } }))),
      h('div', { className: 'pbody' }, h('div', { className: 'overflow-x-auto' }, h('table', { className: 'tbl' },
        h('thead', null, h('tr', null, h('th', null, 'Item'), h('th', { className: 'r' }, 'Qty'), h('th', { className: 'r' }, 'Price'), h('th', { className: 'r' }, 'Subtotal'), h('th', null, 'Times'))),
        h('tbody', null, body)))));
  }
  function PlayersView(p) {
    var pl = p.players, priced = p.priced, byValue = p.rankBy === 'value';
    var shown = p.showAll ? pl : pl.slice(0, 15), max = 1;
    pl.forEach(function (x) { var s = byValue && priced ? x.value : x.drops; if (s > max) max = s; });
    return h('section', { role: 'tabpanel', 'aria-label': 'Players' },
      h('div', { className: 'flex flex-wrap justify-between items-end gap-2.5 mb-3.5' },
        h('div', null, h('h2', { className: 'font-display font-semibold text-[17px]' }, 'Players'),
          h('p', { className: 'text-[13px] text-muted mt-0.5' }, pl.length + (pl.length === 1 ? ' player' : ' players') + (p.day ? ' on ' + fmtDay(p.day) : '') + (priced ? '. Ranked by ' + (byValue ? 'estimated value.' : 'drop count.') : '. Add item prices to estimate profit.'))),
        h('div', { className: 'flex flex-wrap gap-2 ml-auto' },
          h('button', { type: 'button', className: 'btn', 'aria-pressed': byValue, onClick: function () { p.setRank('value'); } }, 'By value'),
          h('button', { type: 'button', className: 'btn', 'aria-pressed': !byValue, onClick: function () { p.setRank('drops'); } }, 'By drops'),
          h('button', { type: 'button', className: 'btn ghost', onClick: p.copyCsv }, 'Copy players CSV'))),
      h(Alerts, { rows: p.rows, config: p.config }),
      pl.length ? h(Podium, { players: pl, priced: priced, config: p.config }) : null,
      h('div', { className: 'card py-2 px-0' },
        h('div', { className: 'prow head' }, h('span', null, '#'), h('span', null, 'Player'), h('span', { className: 'text-right' }, 'Drops'), h('span', { className: 'text-right' }, 'Est. value (' + p.config.currency + ')')),
        shown.length ? shown.map(function (x, i) {
          return h(PlayerRow, { key: x.key, pl: x, i: i, priced: priced, prices: p.prices, config: p.config, day: p.day, open: p.open[x.key], onOpen: p.onOpen, share: Math.round((byValue && priced ? x.value : x.drops) / max * 100) });
        }) : h(Empty, null, 'No players yet. Use Import data to add your drop log.')),
      pl.length > 15 ? h('div', { className: 'mt-3' }, h('button', { type: 'button', className: 'btn', onClick: p.toggleAll }, p.showAll ? 'Show top 15 only' : 'Show all ' + pl.length + ' players')) : null);
  }

  /* ---------- drops table ---------- */
  function DropsView(p) {
    var k = p.sort.key, dir = p.sort.dir;
    var list = p.rows.slice().sort(function (a, b) {
      var x = a[k], y = b[k];
      if (typeof x === 'string') return x.localeCompare(y) * dir;
      return (x - y) * dir;
    });
    var shown = list.slice(0, 500);
    function th(key, label, cls) { return h('th', { key: key, scope: 'col', className: cls || '', 'aria-sort': k === key ? (dir > 0 ? 'ascending' : 'descending') : null, onClick: function () { p.setSort(key); } }, label); }
    return h('section', { role: 'tabpanel', 'aria-label': 'All drops' },
      h('div', { className: 'flex flex-wrap justify-between items-end gap-2.5 mb-3.5' },
        h('div', null, h('h2', { className: 'font-display font-semibold text-[17px]' }, 'All drops'),
          h('p', { className: 'text-[13px] text-muted mt-0.5' }, p.rows.length + (p.rows.length === 1 ? ' drop' : ' drops') + (p.day ? ' on ' + fmtDay(p.day) : ''))),
        h('button', { type: 'button', className: 'btn ghost', onClick: p.copyCsv }, 'Copy drops CSV')),
      h('div', { className: 'card py-1.5 px-2' }, h('div', { className: 'overflow-x-auto' }, h('table', { className: 'tbl sortable' },
        h('thead', null, h('tr', null, th('n', '#'), th('ts', 'When'), th('player', 'Player'), th('item', 'Item'), th('map', 'Map'), th('price', 'Value', 'r'))),
        h('tbody', null, shown.map(function (d) {
          return h('tr', { key: d.key || d.n },
            h('td', { className: 'mono' }, d.n), h('td', { className: 'mono' }, fmtDay(d.date) + ' \u00b7 ' + (d.time || '-')),
            h('td', null, h(Tag, { tag: d.tag }), d.player), h('td', { className: 'item' }, h(Dot, { name: d.item }), ' ', d.item, d.big ? ' ' : null, d.big ? h(Big) : null),
            h('td', null, d.map), h('td', { className: 'num' }, d.price ? fmt(d.price) : '-'));
        })))),
        p.rows.length ? null : h(Empty, null, 'No drops match these filters.')),
      list.length > 500 ? h('p', { className: 'text-xs text-muted mt-2.5' }, 'Showing the first 500 of ' + list.length + ' drops. Use the filters to narrow down.') : null);
  }

  /* ---------- prices ---------- */
  function PriceCard(p) {
    var cur = p.price ? String(p.price) : '';
    var st = useState(cur), draft = st[0], setDraft = st[1];
    useEffect(function () { setDraft(cur); }, [cur]);
    function commit() {
      var v = C.parsePrice(draft);
      if (draft.trim() !== '' && !(v > 0)) { setDraft(cur); return; }
      if (v !== p.price) p.onPrice(p.item, v);
    }
    return h('div', { className: 'pcard' + (p.price ? '' : ' missing') },
      h('div', { className: 'flex gap-2 items-baseline min-w-0' }, h(Dot, { name: p.item }), h('span', { className: 'font-semibold break-words flex-1' }, p.item), h('span', { className: 'font-mono text-xs text-muted' }, 'x' + p.count)),
      h('div', { className: 'flex gap-2 items-center' },
        h('input', { type: 'text', inputMode: 'decimal', className: 'input flex-1 min-w-0 text-right font-mono', id: 'price-' + p.idx, 'aria-label': 'Price for ' + p.item, placeholder: 'e.g. 5m', disabled: !p.canEdit, value: draft,
          onChange: function (e) { setDraft(e.target.value); }, onBlur: commit, onKeyDown: function (e) { if (e.key === 'Enter') e.currentTarget.blur(); } }),
        h('span', { className: 'text-xs text-muted' }, p.cur)));
  }
  function PricesView(p) {
    var done = p.items.filter(function (x) { return p.prices[x[0]] > 0; }).length, bulk = useState(''), text = bulk[0], setText = bulk[1];
    return h('section', { role: 'tabpanel', 'aria-label': 'Item prices' },
      h('div', { className: 'mb-3.5' }, h('h2', { className: 'font-display font-semibold text-[17px]' }, 'Item prices'),
        h('p', { className: 'text-[13px] text-muted mt-0.5' }, 'Price per item in ' + p.config.currency + '. Use k, m or b, for example 250k or 5m. Press Enter or leave the box to save.')),
      p.canEdit ? null : h('p', { className: 'banner mb-3' }, 'Prices are set by the owner and editors. You can see them here.'),
      h('div', { className: 'card' },
        h('div', { className: 'flex flex-wrap items-center gap-3 mb-3.5' }, h('span', { className: 'text-muted' }, p.items.length ? done + ' of ' + p.items.length + ' items priced' : 'No items yet'),
          h('div', { className: 'flex-1 basis-[200px] h-1.5 rounded bg-card2 overflow-hidden' }, h('i', { className: 'block h-full pfill', style: { width: (p.items.length ? Math.round(done / p.items.length * 100) : 0) + '%' } }))),
        p.items.length ? h('div', { className: 'grid gap-2.5 grid-cols-[repeat(auto-fill,minmax(250px,1fr))]' }, p.items.map(function (x, i) {
          return h(PriceCard, { key: x[0], item: x[0], count: x[1], idx: i, price: p.prices[x[0]] || 0, cur: p.config.currency, canEdit: p.canEdit, onPrice: p.onPrice });
        })) : h(Empty, null, 'Import your drop log to list the items here.'),
        h('details', { className: 'mt-4' },
          h('summary', { className: 'cursor-pointer font-semibold mb-2' }, 'Paste a price list'),
          h('p', { className: 'text-xs text-muted mb-2' }, 'One item per line, like "Accessory Extender (Awakened) = 5m".'),
          h('textarea', { id: 'price-bulk', className: 'ta h-[100px]', spellCheck: false, 'aria-label': 'Price list', value: text, onChange: function (e) { setText(e.target.value); } }),
          h('div', { className: 'flex flex-wrap gap-2 mt-2' },
            h('button', { type: 'button', className: 'btn primary', disabled: !p.canEdit, onClick: function () { p.onBulk(text); } }, 'Apply prices'),
            h('button', { type: 'button', className: 'btn ghost', disabled: !p.canEdit, onClick: p.onClearPrices }, 'Clear all prices')))));
  }

  /* ---------- insights ---------- */
  function Bars(p) {
    var top = p.list.slice(0, p.limit || 8), max = top.length ? top[0][1] : 1;
    return top.length ? h('div', null, top.map(function (x) {
      return h('div', { key: x[0], className: 'bar' }, h('span', { className: 'name' }, p.label ? p.label(x[0]) : x[0]), h('span', { className: 'num' }, fmt(x[1])),
        h('span', { className: 'track' }, h('span', { className: 'fill', style: { width: Math.round(x[1] / Math.max(max, 1) * 100) + '%' } })));
    })) : h(Empty, null, 'No data.');
  }
  function HourChart(p) {
    var hc = C.hourCounts(p.rows);
    if (hc.hi < 0) return h(Empty, null, 'No timed drops to chart.');
    var lo = hc.lo, hi = hc.hi, n = hi - lo + 1, max = 0, x;
    for (x = lo; x <= hi; x++) if ((hc.by[x] || 0) > max) max = hc.by[x];
    var top = max <= 4 ? 4 : Math.ceil(max / 2) * 2, W = 720, H = 230, pl = 36, pr = 8, pt = 16, pb = 26;
    var cw = (W - pl - pr) / n, bw = Math.min(cw * 0.66, 44);
    function yAt(v) { return pt + (H - pt - pb) * (1 - v / top); }
    function lab(hr) { return ((hr % 12) || 12) + (hr < 12 ? 'a' : 'p'); }
    var kids = [h('defs', { key: 'd' }, h('linearGradient', { id: 'gbar', x1: 0, y1: 0, x2: 0, y2: 1 }, h('stop', { offset: 0, style: { stopColor: 'var(--accent)' } }), h('stop', { offset: 1, style: { stopColor: 'var(--accent-2)' } })))];
    for (var t = 0; t <= 4; t++) {
      var v = top / 4 * t;
      kids.push(h('line', { key: 'g' + t, className: 'gridl', x1: pl, x2: W - pr, y1: yAt(v), y2: yAt(v) }));
      kids.push(h('text', { key: 'a' + t, className: 'axis', x: pl - 6, y: yAt(v) + 4, textAnchor: 'end' }, Math.round(v * 10) / 10));
    }
    for (x = lo; x <= hi; x++) {
      var c = hc.by[x] || 0, bx = pl + (x - lo) * cw + (cw - bw) / 2, by = yAt(c);
      kids.push(h('rect', { key: 'r' + x, x: bx, y: by, width: bw, height: Math.max(0, yAt(0) - by), rx: 4, fill: 'url(#gbar)' }, h('title', null, lab(x) + ': ' + c + ' drops')));
      if (c) kids.push(h('text', { key: 'c' + x, className: 'axis', x: bx + bw / 2, y: by - 5, textAnchor: 'middle', style: { fill: 'var(--fg)' } }, c));
      kids.push(h('text', { key: 'l' + x, className: 'axis', x: bx + bw / 2, y: H - 8, textAnchor: 'middle' }, lab(x)));
    }
    return h('svg', { className: 'w-full h-auto block', viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': 'Drops by hour of day' }, kids);
  }
  function Heat(p) {
    var items = C.counts(p.rows, 'item').map(function (x) { return x[0]; }), maps = C.counts(p.rows, 'map').map(function (x) { return x[0]; });
    if (!p.rows.length) return h(Empty, null, 'No data.');
    var cell = {}, max = 1;
    p.rows.forEach(function (d) { var k = d.map + '|' + d.item; cell[k] = (cell[k] || 0) + 1; if (cell[k] > max) max = cell[k]; });
    return h('div', { className: 'overflow-x-auto' }, h('table', { className: 'tbl heat' },
      h('thead', null, h('tr', null, [h('th', { key: 'm' }, 'Map')].concat(items.map(function (i) { return h('th', { key: i }, h(Dot, { name: i }), ' ', i); })))),
      h('tbody', null, maps.map(function (m) {
        return h('tr', { key: m }, [h('td', { key: 'n' }, m)].concat(items.map(function (i) {
          var c = cell[m + '|' + i] || 0, pct = c ? Math.max(14, Math.round(c / max * 75)) : 0;
          return h('td', { key: i, className: 'c', style: { background: 'color-mix(in srgb, var(--accent) ' + pct + '%, transparent)' } }, c || '');
        })));
      }))));
  }
  function InsightsView(p) {
    var dayVals = {};
    p.all.forEach(function (d) { dayVals[d.date] = (dayVals[d.date] || 0) + (p.priced ? d.price : 1); });
    var days = Object.keys(dayVals).sort().map(function (k) { return [k, dayVals[k]]; });
    function card(title, child, wide) { return h('div', { className: 'card min-w-0' + (wide ? ' col-span-full' : '') }, h(Label, null, title), child); }
    return h('section', { role: 'tabpanel', 'aria-label': 'Insights' },
      h('div', { className: 'mb-3.5' }, h('h2', { className: 'font-display font-semibold text-[17px]' }, 'Insights'),
        h('p', { className: 'text-[13px] text-muted mt-0.5' }, p.rows.length + ' drops' + (p.day ? ' on ' + fmtDay(p.day) : ' across ' + p.dayCount + (p.dayCount === 1 ? ' day' : ' days')))),
      h('div', { className: 'grid gap-4 grid-cols-[repeat(auto-fit,minmax(300px,1fr))]' },
        card('Drops by hour of day', h(HourChart, { rows: p.rows }), true),
        card('Where each item drops', h(Heat, { rows: p.rows }), true),
        card(p.priced ? 'Est. value per day (' + p.config.currency + ')' : 'Drops per day', h(Bars, { list: days, limit: 10, label: fmtDay })),
        card('Drops per item', h(Bars, { list: C.counts(p.rows, 'item'), label: function (n) { return [h(Dot, { key: 'd', name: n }), ' ', n]; } })),
        card('Drops per map', h(Bars, { list: C.counts(p.rows, 'map') }))));
  }

  /* ---------- setup ---------- */
  var MODE_TEXT = {
    shared: 'Shared. Everyone you share this page with sees the same drops, prices and settings. Only you and the editors you add can change them.',
    server: 'Saved on your server. Everyone who opens the site sees the same data. Only editors can change it.',
    local: 'Saved in this browser only. Other people and other devices do not see it.'
  };
  function SetupView(p) {
    var th = useState(p.config.alertThreshold ? String(p.config.alertThreshold) : ''), thv = th[0], setTh = th[1];
    var cu = useState(p.config.currency), cuv = cu[0], setCu = cu[1];
    useEffect(function () { setTh(p.config.alertThreshold ? String(p.config.alertThreshold) : ''); setCu(p.config.currency); }, [p.config.alertThreshold, p.config.currency]);
    function saveTh() {
      var v = thv.trim() === '' ? 0 : C.parsePrice(thv);
      if (thv.trim() !== '' && !(v > 0)) { setTh(p.config.alertThreshold ? String(p.config.alertThreshold) : ''); return; }
      if (v !== p.config.alertThreshold) p.onConfig({ alertThreshold: v, currency: p.config.currency });
    }
    function saveCu() { var v = cuv.trim(); if (!v) { setCu(p.config.currency); return; } if (v !== p.config.currency) p.onConfig({ alertThreshold: p.config.alertThreshold, currency: v }); }
    function field(label, id, input, help) { return h('div', { className: 'grid gap-1.5 content-start' }, h('label', { className: 'text-[11px] font-semibold tracking-[0.1em] uppercase text-muted', htmlFor: id }, label), input, h('p', { className: 'text-xs text-muted' }, help)); }
    return h('section', { role: 'tabpanel', 'aria-label': 'Setup', className: 'grid gap-4' },
      h('div', null, h('h2', { className: 'font-display font-semibold text-[17px]' }, 'Setup'), h('p', { className: 'text-[13px] text-muted mt-0.5' }, MODE_TEXT[p.mode] || '')),
      p.canAdmin ? null : h('p', { className: 'banner' }, 'Only editors can change these settings.'),
      h('div', { className: 'card grid gap-4 grid-cols-[repeat(auto-fit,minmax(240px,1fr))]' },
        field('Big drop alert (' + p.config.currency + ')', 'alert', h('input', { id: 'alert', className: 'input font-mono', placeholder: 'e.g. 20m, empty for off', disabled: !p.canAdmin, value: thv, onChange: function (e) { setTh(e.target.value); }, onBlur: saveTh, onKeyDown: function (e) { if (e.key === 'Enter') e.currentTarget.blur(); } }),
          'Drops worth at least this much get a BIG tag and show in the Big drops strip. Leave empty to turn alerts off.'),
        field('Currency name', 'cur', h('input', { id: 'cur', className: 'input', disabled: !p.canAdmin, value: cuv, onChange: function (e) { setCu(e.target.value); }, onBlur: saveCu, onKeyDown: function (e) { if (e.key === 'Enter') e.currentTarget.blur(); } }), 'Shown next to every value.'),
        null),
      h('div', { className: 'card' }, h(Label, null, 'Backup as JSON'),
        h('p', { className: 'text-sm text-muted mb-3' }, 'Save all drops, prices and settings to one JSON file, or restore from one. Restoring replaces what is stored now.'),
        h('div', { className: 'flex flex-wrap gap-2 items-center' },
          h('button', { type: 'button', className: 'btn primary', onClick: p.onExport }, 'Save backup'),
          h('button', { type: 'button', className: 'btn', onClick: p.onCopyJson }, 'Copy JSON'),
          h('label', { className: 'btn cursor-pointer' + (p.canWrite ? '' : ' opacity-50 pointer-events-none'), htmlFor: 'restore' }, 'Restore from file'),
          h('input', { id: 'restore', type: 'file', accept: 'application/json,.json', className: 'sr-only', disabled: !p.canWrite, onChange: function (e) { var f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) p.onRestore(f); } }))));
  }

  /* ---------- import drawer ---------- */
  function ImportDrawer(p) {
    var st = useState(''), raw = st[0], setRaw = st[1];
    var dt = useState(C.localISO(new Date())), date = dt[0], setDate = dt[1];
    var ar = useState(false), armed = ar[0], setArmed = ar[1];
    var parsed = useMemo(function () { return C.parseDrops(raw, date); }, [raw, date]);
    var fresh = useMemo(function () { return C.mergeDrops(p.sample ? [] : p.drops, parsed).added; }, [parsed, p.drops, p.sample]);
    var status = !raw.trim() ? 'Paste the channel text to begin.' : parsed.length ? parsed.length + ' drops found, ' + fresh + ' new.' : 'No drops found. Each drop line should read "Player dropped Item in Map."';
    useEffect(function () { if (!armed) return; var t = setTimeout(function () { setArmed(false); }, 3000); return function () { clearTimeout(t); }; }, [armed]);
    return h('section', { className: 'card grid gap-4 md:grid-cols-[minmax(0,1.5fr)_minmax(240px,1fr)]', 'aria-label': 'Import data' },
      h('div', null, h('label', { htmlFor: 'raw' }, h(Label, null, 'Raw Discord text')),
        h('textarea', { id: 'raw', className: 'ta h-[220px]', spellCheck: false, placeholder: 'Paste the copied channel messages here', value: raw, onChange: function (e) { setRaw(e.target.value); } })),
      h('div', { className: 'grid gap-2.5 content-start' },
        h('div', null, h('label', { htmlFor: 'refdate' }, h(Label, null, 'Date of "Today" in this paste')), h('input', { id: 'refdate', type: 'date', className: 'input', value: date, onChange: function (e) { setDate(e.target.value); } })),
        h('p', { className: 'text-[13px] text-muted', 'aria-live': 'polite' }, status),
        p.canWrite ? null : h('p', { className: 'banner' }, 'You can view this page but not add drops.'),
        h('div', { className: 'flex flex-wrap gap-2' },
          h('button', { type: 'button', className: 'btn primary', disabled: !p.canWrite || !parsed.length, onClick: function () { p.onAdd(parsed, false, function () { setRaw(''); }); } }, 'Add to my data'),
          h('button', { type: 'button', className: 'btn', disabled: !p.canWrite || !parsed.length, onClick: function () { p.onAdd(parsed, true, function () { setRaw(''); }); } }, 'Replace all data')),
        h('div', { className: 'flex flex-wrap gap-2' },
          h('button', { type: 'button', className: 'btn ghost', disabled: !p.canWrite, onClick: function () { if (armed) { setArmed(false); p.onClear(); } else setArmed(true); } }, armed ? 'Click again to clear' : 'Clear all data')),
        h('p', { className: 'text-xs text-muted' }, 'Add keeps what you already have and skips lines it has seen before, so you can paste a few times a day or on different days. Set the date when the paste says "Today" for an older day.')));
  }

  /* ---------- app shell ---------- */
  function copyText(text, done, fail) {
    var fb = function () {
      var ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { fail(); }
      document.body.removeChild(ta);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fb); else fb();
  }
  function saveFile(name, text, type) {
    var claude = root.claude;
    var viaAnchor = function () {
      var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: type })); a.download = name;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      return 'Backup saved';
    };
    if (claude && claude.use) {
      return claude.use('downloads').then(function (d) {
        if (!d) return viaAnchor();
        return d.save({ filename: name, data: text }).then(function () { return 'Backup saved'; });
      });
    }
    return Promise.resolve(viaAnchor());
  }

  function App() {
    var s0 = useState({ ready: false, mode: '', canWrite: true, canAdmin: true, drops: [], prices: {}, config: C.normConfig(), sample: false, error: '' }), st = s0[0], setSt = s0[1];
    var storeRef = useRef(null);
    var tb = useState(function () { var t = (location.hash || '').slice(1); return TABS.some(function (x) { return x[0] === t; }) ? t : 'players'; }), tabRaw = tb[0], setTab = tb[1];
    var tab = tabRaw === 'setup' && !st.canAdmin ? 'players' : tabRaw;
    var f0 = useState({ q: '', day: '', items: {}, maps: {} }), f = f0[0], setF = f0[1];
    var rk = useState('value'), rankBy = rk[0], setRank = rk[1];
    var sa = useState(false), showAll = sa[0], setShowAll = sa[1];
    var op = useState({}), open = op[0], setOpen = op[1];
    var so = useState({ key: 'n', dir: 1 }), sort = so[0], setSortState = so[1];
    var im = useState(false), importOpen = im[0], setImportOpen = im[1];
    var ts = useState(''), toast = ts[0], setToast = ts[1];
    var timer = useRef(null);
    var sg = useState(false), signInOpen = sg[0], setSignInOpen = sg[1];
    var tk = useState(''), token = tk[0], setToken = tk[1];

    function say(msg) { setToast(msg); clearTimeout(timer.current); timer.current = setTimeout(function () { setToast(''); }, 2400); }
    function fail(err) { say(err && err.message ? err.message : 'That change could not be saved.'); }
    useEffect(function () {
      var dead = false;
      S.init(function (s) { if (!dead) setSt(s); }).then(function (api) { storeRef.current = api; }).catch(function () { say('Could not load the data.'); });
      function onHash() { var t = (location.hash || '').slice(1); if (TABS.some(function (x) { return x[0] === t; })) setTab(t); }
      window.addEventListener('hashchange', onHash);
      return function () { dead = true; window.removeEventListener('hashchange', onHash); };
    }, []);

    var rows = useMemo(function () { return C.enrich(st.drops, st.prices, st.config); }, [st.drops, st.prices, st.config]);
    var priced = useMemo(function () { return Object.keys(st.prices).length > 0; }, [st.prices]);
    var days = useMemo(function () { var seen = {}; rows.forEach(function (d) { seen[d.date] = 1; }); return Object.keys(seen).sort().reverse(); }, [rows]);
    var filtered = useMemo(function () { return C.filterRows(rows, f); }, [rows, f]);
    var players = useMemo(function () { return C.groupPlayers(filtered, rankBy); }, [filtered, rankBy]);
    var itemCounts = useMemo(function () { return C.counts(rows, 'item'); }, [rows]);
    var mapCounts = useMemo(function () { return C.counts(rows, 'map'); }, [rows]);
    var unpriced = itemCounts.filter(function (x) { return !(st.prices[x[0]] > 0); }).length;

    var api = function () { return storeRef.current; };
    function doSignIn() {
      var a = api(); if (!a || !a.signIn) return;
      a.signIn(token.trim()).then(function (okay) { if (okay) { setSignInOpen(false); setToken(''); say('Signed in as editor'); } else say('That token was not accepted.'); });
    }
    function doSignOut() { var a = api(); if (a && a.signOut) a.signOut().then(function () { say('Signed out'); }); }
    function guard(fn) { return function () { var a = api(); if (!a) { say('Still loading. Try again in a moment.'); return; } return fn.apply(null, [a].concat([].slice.call(arguments))); }; }
    function goTab(t) { setTab(t); try { location.hash = t; } catch (e) {} }
    function setFilter(patch) { setF(Object.assign({}, f, patch)); }
    function toggle(kind, v) { var bag = Object.assign({}, f[kind]); if (bag[v]) delete bag[v]; else bag[v] = 1; var p = {}; p[kind] = bag; setFilter(p); }
    function resetFilters() { setF({ q: '', day: '', items: {}, maps: {} }); }

    var onPrice = guard(function (a, item, v) { var p = Object.assign({}, st.prices); if (v > 0) p[item] = v; else delete p[item]; a.setPrices(p).catch(fail); });
    var onBulk = guard(function (a, text) {
      var p = Object.assign({}, st.prices), n = 0, known = itemCounts.map(function (x) { return x[0]; });
      text.split(/\r?\n/).forEach(function (line) {
        var m = line.trim().match(/^(.+?)\s*(?:=|\t|:|,)\s*([\d.,]+\s*[kKmMbB]?)\s*$/); if (!m) return;
        var v = C.parsePrice(m[2]); if (!(v > 0)) return;
        var name = m[1].trim(); known.forEach(function (k) { if (k.toLowerCase() === name.toLowerCase()) name = k; });
        p[name] = v; n++;
      });
      if (!n) { say('No prices found in that text.'); return; }
      a.setPrices(p).then(function () { say(n + (n === 1 ? ' price set' : ' prices set')); }).catch(fail);
    });
    var onClearPrices = guard(function (a) { a.setPrices({}).then(function () { say('Prices cleared'); }).catch(fail); });
    var onConfig = guard(function (a, c) { a.setConfig(c).then(function () { say('Settings saved'); }).catch(fail); });
    var onAdd = guard(function (a, list, replace, done) {
      var go = replace ? a.replaceAll(list).then(function (n) { return n + ' drops loaded'; }) : a.addDrops(list).then(function (n) { return n + ' new drops added'; });
      go.then(function (msg) { done(); setF({ q: '', day: '', items: {}, maps: {} }); setImportOpen(false); say(msg); }).catch(fail);
    });
    var onClear = guard(function (a) { a.clearAll().then(function () { say('All data cleared'); }).catch(fail); });
    var onExport = function () { saveFile('drop-tracker-backup.json', C.backupJson(st), 'application/json').then(say).catch(function (e) { say(e && e.code === 'not_granted' ? 'Saving was declined.' : 'Could not save the file. Try Copy JSON.'); }); };
    var onCopyJson = function () { copyText(C.backupJson(st), function () { say('JSON copied'); }, function () { say('Copy failed'); }); };
    var onRestore = guard(function (a, file) {
      var rd = new FileReader();
      rd.onload = function () {
        var b; try { b = C.readBackup(String(rd.result)); } catch (e) { fail(e); return; }
        a.restore(b).then(function (n) { say('Restored ' + n + ' drops'); }).catch(fail);
      };
      rd.onerror = function () { say('Could not read that file.'); };
      rd.readAsText(file);
    });

    var body;
    if (!st.ready) body = h('div', { className: 'card py-10 text-center text-muted' }, 'Loading drops...');
    else if (tab === 'players') body = h(PlayersView, { players: players, rows: filtered, prices: st.prices, config: st.config, priced: priced, rankBy: rankBy, setRank: setRank, day: f.day, open: open, onOpen: function (k, o) { var n = Object.assign({}, open); if (o) n[k] = 1; else delete n[k]; setOpen(n); }, showAll: showAll, toggleAll: function () { setShowAll(!showAll); }, copyCsv: function () { copyText(C.playersCsv(players), function () { say('Players CSV copied'); }, function () { say('Copy failed'); }); } });
    else if (tab === 'drops') body = h(DropsView, { rows: filtered, day: f.day, sort: sort, setSort: function (k) { setSortState(sort.key === k ? { key: k, dir: -sort.dir } : { key: k, dir: 1 }); }, copyCsv: function () { copyText(C.dropsCsv(filtered), function () { say('Drops CSV copied'); }, function () { say('Copy failed'); }); } });
    else if (tab === 'prices') body = h(PricesView, { items: itemCounts, prices: st.prices, config: st.config, canEdit: st.canAdmin, onPrice: onPrice, onBulk: onBulk, onClearPrices: onClearPrices });
    else if (tab === 'insights') body = h(InsightsView, { rows: filtered, all: rows, day: f.day, dayCount: days.length, priced: priced, config: st.config });
    else body = h(SetupView, { config: st.config, mode: st.mode, canAdmin: st.canAdmin, canWrite: st.canWrite, onConfig: onConfig, onExport: onExport, onCopyJson: onCopyJson, onRestore: onRestore });

    var sub = st.drops.length ? st.drops.length + ' drops from ' + days.length + (days.length === 1 ? ' day' : ' days') + (st.sample ? ' (sample)' : '') : (st.ready ? 'No drops yet' : '');
    return h('div', { className: 'relative z-[1] mx-auto grid max-w-[1180px] gap-4 [&>*]:min-w-0' },
      h('header', { className: 'flex flex-wrap items-center justify-between gap-3' },
        h('div', { className: 'flex items-center gap-3 min-w-0' },
          h('svg', { className: 'w-10 h-10 shrink-0', viewBox: '0 0 40 40', 'aria-hidden': true }, h('defs', null, h('linearGradient', { id: 'gm', x1: 0, y1: 0, x2: 1, y2: 1 }, h('stop', { offset: 0, style: { stopColor: 'var(--accent)' } }), h('stop', { offset: 1, style: { stopColor: 'var(--accent-2)' } }))),
            h('path', { d: 'M20 3 36 15 20 37 4 15Z', fill: 'url(#gm)' }), h('path', { d: 'M20 3 27 15H13Z', fill: '#fff', fillOpacity: 0.35 }), h('path', { d: 'M4 15h32L20 37Z', fill: '#000', fillOpacity: 0.18 })),
          h('div', null, h('h1', { className: 'font-display font-bold text-2xl' }, 'Unique drop tracker'), h('p', { className: 'text-[13px] text-muted' }, sub))),
        h('div', { className: 'flex flex-wrap items-center gap-2' },
          !st.canWrite && st.ready && st.mode !== 'local' ? h('span', { className: 'pill-view' }, 'View only') : null,
          st.mode === 'server' && st.locked ? h('button', { type: 'button', className: 'btn ghost', onClick: function () { if (st.canWrite) doSignOut(); else setSignInOpen(!signInOpen); } }, st.canWrite ? 'Sign out' : 'Editor sign in') : null,
          st.canWrite ? h('button', { type: 'button', className: 'btn primary', 'aria-expanded': importOpen, onClick: function () { setImportOpen(!importOpen); } }, importOpen ? 'Close import' : 'Import data') : null)),
      signInOpen && !st.canWrite ? h('div', { className: 'card flex flex-wrap items-end gap-3' },
        h('div', { className: 'grid gap-1.5 flex-1 min-w-[220px]' }, h('label', { htmlFor: 'token', className: 'text-[11px] font-semibold tracking-[0.1em] uppercase text-muted' }, 'Admin token'),
          h('input', { id: 'token', type: 'password', className: 'input font-mono', value: token, autoComplete: 'off', onChange: function (e) { setToken(e.target.value); }, onKeyDown: function (e) { if (e.key === 'Enter') doSignIn(); } })),
        h('button', { type: 'button', className: 'btn primary', onClick: doSignIn }, 'Sign in')) : null,
      st.error ? h('p', { className: 'banner' }, st.error) : null,
      st.sample ? h('div', { className: 'banner flex flex-wrap items-center justify-between gap-2.5' }, h('span', null, st.canWrite ? 'Showing sample data. Import your own #unique-drops text to replace it.' : 'Showing sample data. The owner has not imported any drops yet.'), st.canWrite ? h('button', { type: 'button', className: 'btn', onClick: function () { setImportOpen(true); } }, 'Import my data') : null) : null,
      importOpen && st.canWrite ? h(ImportDrawer, { drops: st.drops, sample: st.sample, canWrite: st.canWrite, onAdd: onAdd, onClear: onClear }) : null,
      st.ready ? h(Kpis, { rows: filtered, players: players, config: st.config, priced: priced, day: f.day, dayCount: days.length }) : null,
      h('nav', { className: 'tabs', role: 'tablist', 'aria-label': 'Sections' }, TABS.filter(function (t) { return t[0] !== 'setup' || st.canAdmin; }).map(function (t) {
        return h('button', { key: t[0], type: 'button', role: 'tab', id: 't-' + t[0], 'aria-selected': tab === t[0], onClick: function () { goTab(t[0]); } }, t[1], t[0] === 'prices' && unpriced ? h('span', { className: 'badge' }, unpriced) : null);
      })),
      st.ready && tab !== 'prices' && tab !== 'setup' ? h(FilterBar, { f: f, set: setFilter, toggle: toggle, reset: resetFilters, days: days, itemCounts: itemCounts, mapCounts: mapCounts }) : null,
      body,
      toast ? h('div', { className: 'toast', role: 'status' }, toast) : null);
  }

  root.DropUI = { App: App, Kpis: Kpis, PlayersView: PlayersView, DropsView: DropsView, PricesView: PricesView, InsightsView: InsightsView, SetupView: SetupView, ImportDrawer: ImportDrawer, FilterBar: FilterBar };
  var mount = document.getElementById('root');
  if (mount && root.ReactDOM) {
    if (root.ReactDOM.createRoot) root.ReactDOM.createRoot(mount).render(h(App)); else root.ReactDOM.render(h(App), mount);
  }
})(typeof self !== 'undefined' ? self : this);
