/* Unique drop tracker: pure logic (no DOM, no network). Used by the page and by server.js. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DropCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* Map names may contain dots (for example "Chaos Arena Lv.7"), so only one final dot is dropped. */
  var DROP_RE = /^(?:\d+\.\s*)?(?:\u{1F48E}\s*)?(?:Rare drop\s*)?(.+?) dropped (.+) in (.+?)\.?$/u;
  /* "Today at 12:24 PM", "Yesterday at 1:05 AM", "12/13/2026 2:27 PM" (month/day/year), with or without "at". */
  var TIME_RE = /(Today|Yesterday|\d{1,2}\/\d{1,2}\/\d{2,4})(?:\s+at)?\s+(\d{1,2}):(\d{2})\s*([AP]M)/i;
  var TAG_RE = /^([\[(][^\])]{1,12}[\])])\s*(.+)$/;
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  /* ---------- dates and numbers ---------- */
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function isoOf(y, m, d) { return y + '-' + pad2(m) + '-' + pad2(d); }
  function localISO(dt) { return isoOf(dt.getFullYear(), dt.getMonth() + 1, dt.getDate()); }
  function addDays(iso, k) {
    var p = iso.split('-'), t = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + k));
    return isoOf(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
  }
  function fmtDay(iso) { var p = String(iso).split('-'); return p.length === 3 ? MONTHS[+p[1] - 1] + ' ' + (+p[2]) : String(iso); }
  function fmt(n) { return Math.round(n || 0).toLocaleString('en-US'); }
  function parsePrice(s) {
    var m = String(s).trim().toLowerCase().replace(/,/g, '').match(/^(\d*\.?\d+)\s*([kmb]?)$/);
    return m ? parseFloat(m[1]) * ({ k: 1e3, m: 1e6, b: 1e9 }[m[2]] || 1) : 0;
  }
  function resolveDay(label, ref) {
    if (/^today$/i.test(label)) return ref;
    if (/^yesterday$/i.test(label)) return addDays(ref, -1);
    var m = label.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
    if (m) { var y = +m[3]; if (y < 100) y += 2000; return isoOf(y, +m[1], +m[2]); }
    return ref;
  }

  /* ---------- parsing and merging the Discord log ---------- */
  function cleanDrop(d) {
    return { player: d.player, tag: d.tag || '', item: d.item, map: d.map, date: d.date, minutes: d.minutes == null ? null : d.minutes, time: d.time || '', key: d.key || '' };
  }

  function sortDrops(list) {
    list.forEach(function (d, i) { d._i = i; });
    list.sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? -1 : 1;
      var am = a.minutes == null ? 1e9 : a.minutes, bm = b.minutes == null ? 1e9 : b.minutes;
      return (am - bm) || (a._i - b._i);
    });
    list.forEach(function (d, i) { d.n = i + 1; d.ts = d.date + ' ' + (d.minutes == null ? '9999' : ('0000' + d.minutes).slice(-4)); });
    return list;
  }

  /* text: raw Discord copy. ref: the date (YYYY-MM-DD) that "Today" means in this paste. */
  function parseDrops(text, ref) {
    var lines = String(text || '').split(/\r?\n/).map(function (l) { return l.trim(); });
    var out = [], occ = {};
    for (var i = 0; i < lines.length; i++) {
      var m = lines[i].match(DROP_RE);
      if (!m) continue;
      var rawPlayer = m[1].trim(), tag = '', name = rawPlayer;
      var t = rawPlayer.match(TAG_RE);
      if (t) { tag = t[1]; name = t[2]; }
      var day = '', minutes = null, label = '';
      for (var j = i; j < Math.min(i + 4, lines.length); j++) {
        if (j > i && DROP_RE.test(lines[j])) break;
        var tm = lines[j].match(TIME_RE);
        if (tm) {
          var hr = parseInt(tm[2], 10) % 12;
          if (/pm/i.test(tm[4])) hr += 12;
          minutes = hr * 60 + parseInt(tm[3], 10);
          day = tm[1];
          label = tm[2] + ':' + tm[3] + ' ' + tm[4].toUpperCase();
          break;
        }
      }
      var d = { player: name, tag: tag, item: m[2].trim(), map: m[3].trim(), date: day ? resolveDay(day, ref) : ref, minutes: minutes, time: label, key: '' };
      if (d.time) {
        var base = [d.tag + d.player, d.item, d.map, d.date, d.time].join('|');
        occ[base] = (occ[base] || 0) + 1;
        d.key = base + '#' + occ[base];
      }
      out.push(d);
    }
    return sortDrops(out);
  }

  /* Adds incoming drops that are not already present (same key). Returns {list, added}. */
  function mergeDrops(base, incoming) {
    var have = {}, list = base.slice(), added = 0;
    base.forEach(function (d) { if (d.key) have[d.key] = 1; });
    incoming.forEach(function (d) {
      if (d.key && have[d.key]) return;
      if (d.key) have[d.key] = 1;
      list.push(d); added++;
    });
    return { list: sortDrops(list), added: added };
  }

  function groupByDate(drops) {
    var by = {};
    drops.forEach(function (d) { (by[d.date] = by[d.date] || []).push(d); });
    return by;
  }

  /* ---------- settings ---------- */
  function defaultConfig() { return { currency: 'Alz', alertThreshold: 0 }; }
  function normConfig(c) {
    var d = defaultConfig(); c = c || {};
    var cur = typeof c.currency === 'string' && c.currency.trim() ? c.currency.trim().slice(0, 12) : d.currency;
    var th = +c.alertThreshold;
    return { currency: cur, alertThreshold: th > 0 ? th : 0 };
  }
  function normPrices(p) {
    var out = {};
    if (p && typeof p === 'object') Object.keys(p).forEach(function (k) { if (+p[k] > 0) out[k] = +p[k]; });
    return out;
  }

  /* ---------- values and alerts ---------- */
  /* Adds price (from the price list) and big (at or above the alert amount) to each drop. */
  function enrich(drops, prices, cfg) {
    var th = cfg && cfg.alertThreshold > 0 ? cfg.alertThreshold : 0;
    return drops.map(function (d) {
      var price = (prices && prices[d.item]) || 0, o = Object.assign({}, d);
      o.price = price; o.big = th > 0 && price >= th;
      return o;
    });
  }

  function filterRows(rows, f) {
    var q = (f.q || '').toLowerCase();
    var hasI = f.items && Object.keys(f.items).length, hasM = f.maps && Object.keys(f.maps).length;
    return rows.filter(function (d) {
      if (f.day && d.date !== f.day) return false;
      if (hasI && !f.items[d.item]) return false;
      if (hasM && !f.maps[d.map]) return false;
      if (q && (d.tag + d.player + ' ' + d.item + ' ' + d.map).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
  }
  function counts(rows, key) {
    var c = {};
    rows.forEach(function (d) { c[d[key]] = (c[d[key]] || 0) + 1; });
    return Object.keys(c).map(function (k) { return [k, c[k]]; }).sort(function (a, b) { return b[1] - a[1] || a[0].localeCompare(b[0]); });
  }
  function groupPlayers(rows, rankBy) {
    var map = {};
    rows.forEach(function (d) {
      var k = d.tag + d.player;
      var p = map[k] || (map[k] = { key: k, name: d.player, tag: d.tag, drops: 0, value: 0, big: 0, items: {} });
      p.drops++; p.value += d.price; if (d.big) p.big++;
      var it = p.items[d.item] || (p.items[d.item] = { count: 0, value: 0, times: [] });
      it.count++; it.value += d.price; it.times.push({ date: d.date, time: d.time });
    });
    var list = Object.keys(map).map(function (k) { return map[k]; });
    var byValue = rankBy !== 'drops';
    list.sort(function (a, b) { return (byValue ? b.value - a.value : 0) || b.drops - a.drops || a.name.localeCompare(b.name); });
    return list;
  }
  function bestItem(p) {
    var best = '', bs = -1;
    Object.keys(p.items).forEach(function (n) {
      var s = p.items[n].value * 1000 + p.items[n].count;
      if (s > bs) { bs = s; best = n; }
    });
    return best ? { name: best, count: p.items[best].count } : null;
  }
  function bigDrops(rows) {
    return rows.filter(function (d) { return d.big; }).sort(function (a, b) { return a.ts < b.ts ? 1 : a.ts > b.ts ? -1 : 0; });
  }
  function hourCounts(rows) {
    var by = {}, lo = 24, hi = -1;
    rows.forEach(function (d) {
      if (d.minutes == null) return;
      var hr = Math.floor(d.minutes / 60);
      by[hr] = (by[hr] || 0) + 1;
      if (hr < lo) lo = hr;
      if (hr > hi) hi = hr;
    });
    return { by: by, lo: lo, hi: hi };
  }

  /* ---------- export ---------- */
  function q(s) { return '"' + String(s).replace(/"/g, '""') + '"'; }
  function dropsCsv(rows) {
    return ['n,date,time,player,guild_tag,item,map,price'].concat(rows.map(function (d) {
      return [d.n, d.date, q(d.time), q(d.player), q(d.tag), q(d.item), q(d.map), d.price || ''].join(',');
    })).join('\n');
  }
  function playersCsv(players) {
    return ['rank,player,guild_tag,drops,est_value'].concat(players.map(function (p, i) {
      return [i + 1, q(p.name), q(p.tag), p.drops, Math.round(p.value)].join(',');
    })).join('\n');
  }
  function backupJson(state) {
    return JSON.stringify({ app: 'unique-drop-tracker', version: 1, exportedAt: new Date().toISOString(), config: state.config, prices: state.prices, drops: state.drops.map(cleanDrop) }, null, 2);
  }
  /* Reads a backup file's text. Throws a readable Error if it is not a backup. */
  function readBackup(text) {
    var o;
    try { o = JSON.parse(text); } catch (e) { throw new Error('That file is not valid JSON.'); }
    if (!o || !Array.isArray(o.drops)) throw new Error('This JSON has no "drops" list.');
    var drops = o.drops.filter(function (d) { return d && d.player && d.item && d.map && /^\d{4}-\d\d-\d\d$/.test(d.date || ''); }).map(cleanDrop);
    return { drops: sortDrops(drops), prices: normPrices(o.prices), config: normConfig(o.config) };
  }

  return {
    MONTHS: MONTHS, localISO: localISO, addDays: addDays, fmtDay: fmtDay, fmt: fmt, parsePrice: parsePrice,
    cleanDrop: cleanDrop, sortDrops: sortDrops, parseDrops: parseDrops, mergeDrops: mergeDrops, groupByDate: groupByDate,
    defaultConfig: defaultConfig, normConfig: normConfig, normPrices: normPrices, enrich: enrich, filterRows: filterRows,
    counts: counts, groupPlayers: groupPlayers, bestItem: bestItem, bigDrops: bigDrops, hourCounts: hourCounts,
    dropsCsv: dropsCsv, playersCsv: playersCsv, backupJson: backupJson, readBackup: readBackup
  };
});
