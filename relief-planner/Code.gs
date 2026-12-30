/**
 * Event day relief planner: server side.
 * Everything is kept in this Google Sheet. The People sheet lists the admins and moderators.
 * Teachers do not sign in: anyone who opens the page without being on that list gets the timetables, which are view-only,
 * and the checklist, where they can tick tasks for a class. The Ticks sheet keeps a record of every tick.
 * @OnlyCurrentDoc
 */
var PEOPLE = 'People', DATA = 'Data', TICKS = 'Ticks', PART = 45000;
var ROLES = ['admin', 'moderator'];

function doGet(e) {
  var me = who_(), view = e && e.parameter && e.parameter.view;
  if (view === 'planner' && !me.role) return deny_(me.email);
  var planner = !!me.role && view !== 'teacher';
  return HtmlService.createHtmlOutputFromFile(planner ? 'Planner' : 'Teacher')
    .setTitle(planner ? 'Event day relief planner' : 'Event day timetable')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function deny_(email) {
  var t = email
    ? 'You are signed in as <b>' + esc_(email) + '</b>, which is not on the list of admins and moderators. Ask an admin to add this email.'
    : 'The page could not read your email. Use the planner link, not the teacher link, in a browser where only your ICON account is signed in.';
  return HtmlService.createHtmlOutput('<div style="font:17px/1.5 system-ui,sans-serif;max-width:520px;margin:12vh auto;padding:0 20px;color:#131736"><img alt="" width="170" height="170" src="' + PASS + '"><h1 style="font-size:24px">You do not have access yet</h1><p>' + t + '</p></div>')
    .setTitle('Event day relief planner').addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/* ---- who is asking: names ending in _ cannot be called from the page ---- */
function esc_(s) { return String(s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
function low_(s) { return String(s == null ? '' : s).trim().toLowerCase(); }
function owner_() { return low_(Session.getEffectiveUser().getEmail()); }

function sheet_(name) {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), s = ss.getSheetByName(name);
  if (s) return s;
  s = ss.insertSheet(name);
  if (name === PEOPLE) {
    s.getRange(1, 1, 1, 2).setValues([['Email', 'Role']]).setFontWeight('bold');
    s.getRange(2, 1, 1, 2).setValues([[owner_(), 'admin']]);
    s.setColumnWidth(1, 280);
  } else if (name === TICKS) {
    s.getRange(1, 1, 1, 7).setValues([['Date', 'Class', 'Task ID', 'Task', 'Done', 'Ticked by', 'When']]).setFontWeight('bold');
    s.setColumnWidth(4, 420);
  } else {
    s.getRange(1, 1, 1, 5).setValues([['Record', 'Version', 'Saved at', 'Saved by', 'Contents. Please do not edit: use the planner']]).setFontWeight('bold');
    s.getRange(1, 1, s.getMaxRows(), s.getMaxColumns()).setNumberFormat('@').setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
  }
  s.setFrozenRows(1);
  return s;
}

function people_() {
  var s = sheet_(PEOPLE), n = s.getLastRow() - 1;
  if (n < 1) return [];
  return s.getRange(2, 1, n, 2).getValues().map(function (r) {
    return { email: low_(r[0]), role: low_(r[1]) };
  }).filter(function (p) { return p.email && ROLES.indexOf(p.role) >= 0; });
}

function who_() {
  var email = low_(Session.getActiveUser().getEmail());
  if (!email) return { email: '', role: '' };
  if (email === owner_()) return { email: email, role: 'admin' };
  var p = people_().filter(function (x) { return x.email === email; })[0];
  return { email: email, role: p ? p.role : '' };
}

function need_(roles) {
  var me = who_();
  if (roles.indexOf(me.role) < 0) throw new Error('NOACCESS');
  return me;
}

function locked_(fn) {
  var l = LockService.getScriptLock();
  l.waitLock(25000);
  try { var r = fn(); SpreadsheetApp.flush(); return r; } finally { l.releaseLock(); }
}

/* ---- records: setup/main, days/2027-01-05, week/1-Mon ---- */
function index_() {
  var s = sheet_(DATA), n = s.getLastRow() - 1, out = {};
  if (n < 1) return out;
  s.getRange(2, 1, n, 4).getValues().forEach(function (r, i) { if (r[0]) out[r[0]] = { row: i + 2, v: Number(r[1]), by: String(r[3]) }; });
  return out;
}
function read_(row) {
  var s = sheet_(DATA);
  return JSON.parse(s.getRange(row, 5, 1, Math.max(1, s.getLastColumn() - 4)).getValues()[0].map(function (x) { return String(x).slice(1); }).join(''));
}

/** The planner sends the versions it has and gets back only what changed. */
function load(known) {
  var me = need_(['admin', 'moderator']), have = JSON.parse(known || '{}');
  var ix = index_(), docs = {}, v = {}, by = {}; /* by: who saved each record last. The version is the time it was saved */
  Object.keys(ix).forEach(function (k) {
    v[k] = ix[k].v;
    by[k] = ix[k].by;
    if (have[k] !== ix[k].v) docs[k] = read_(ix[k].row);
  });
  return JSON.stringify({ me: me, v: v, by: by, docs: docs, url: ScriptApp.getService().getUrl() });
}

/** Saves one record. If someone else saved it first, nothing is written and their copy is sent back. */
function save(path, json, base) {
  var me = need_(['admin', 'moderator']);
  if (!/^(setup\/main|days\/\d{4}-\d\d-\d\d|week\/[12]-[A-Z][a-z]{2})$/.test(path)) throw new Error('Unknown record');
  if (json) JSON.parse(json);
  var done = locked_(function () {
    var s = sheet_(DATA), at = index_()[path], now = Date.now();
    if (at ? at.v !== Number(base) : Number(base)) return JSON.stringify(at ? { conflict: 1, v: at.v, doc: read_(at.row) } : { conflict: 1, gone: 1 });
    if (!json) { if (at) s.deleteRow(at.row); return JSON.stringify({ v: 0 }); }
    var v = at ? Math.max(now, at.v + 1) : now, parts = [];
    for (var i = 0; i < json.length; i += PART) parts.push('~' + json.slice(i, i + PART)); /* the mark stops Sheets reading a piece as a formula or number */
    var row = [path, String(v), Utilities.formatDate(new Date(now), 'Asia/Singapore', 'd MMM yyyy, h:mm a'), me.email].concat(parts);
    if (row.length > s.getMaxColumns()) s.insertColumnsAfter(s.getMaxColumns(), row.length - s.getMaxColumns());
    var wide = Math.max(row.length, s.getLastColumn()), r = at ? at.row : s.getLastRow() + 1;
    if (r > s.getMaxRows()) s.insertRowAfter(s.getMaxRows());
    while (row.length < wide) row.push('');
    s.getRange(r, 1, 1, wide).setNumberFormat('@').setValues([row]);
    return JSON.stringify({ v: v });
  });
  CacheService.getScriptCache().remove('t0'); /* teachers get the new version on their next open */
  return done;
}

/* ---- admins and moderators: only admins may change the list ---- */
function listPeople() { need_(['admin']); return JSON.stringify({ people: people_(), owner: owner_() }); }

/** Adds or updates people. Each is {email, role}. */
function putPeople(json) {
  need_(['admin']);
  var L = JSON.parse(json).map(function (p) { return { email: low_(p.email), role: low_(p.role) }; });
  L.forEach(function (p) {
    if (!/^[^\s@,;=+]+@[^\s@,;]+\.[^\s@,;]+$/.test(p.email)) throw new Error('This is not an email address: ' + p.email);
    if (ROLES.indexOf(p.role) < 0) throw new Error('Unknown role: ' + p.role);
  });
  return locked_(function () {
    var s = sheet_(PEOPLE), all = people_();
    L.forEach(function (p) {
      var o = all.filter(function (x) { return x.email === p.email; })[0];
      if (o) o.role = p.role; else all.push(p);
    });
    return writePeople_(s, all);
  });
}
function dropPerson(email) {
  need_(['admin']);
  if (low_(email) === owner_()) throw new Error('The owner of this planner cannot be removed');
  return locked_(function () { return writePeople_(sheet_(PEOPLE), people_().filter(function (p) { return p.email !== low_(email); })); });
}
function writePeople_(s, all) {
  var n = s.getLastRow() - 1;
  if (n > 0) s.getRange(2, 1, n, 2).clearContent();
  if (all.length > s.getMaxRows() - 1) s.insertRowsAfter(s.getMaxRows(), all.length);
  if (all.length) s.getRange(2, 1, all.length, 2).setNumberFormat('@').setValues(all.map(function (p) { return [p.email, p.role]; }));
  return JSON.stringify({ people: all, owner: owner_() });
}

/* ---- the teacher page: open without signing in, so it gets only the days switched on for teachers.
   Reasons for absence, relief counts, notes and suggestions never leave the server.
   The answer is kept ready for a few minutes, because many teachers open it at once. ---- */
function teacherData() {
  var c = CacheService.getScriptCache(), n = Number(c.get('t0')), v = c.get('tv'), i;
  if (n && v) {
    var L = [];
    for (i = 1; i <= n; i++) L.push(c.get('t' + v + '_' + i));
    if (L.every(function (x) { return x !== null; })) return L.join('');
  }
  var ix = index_(), S = ix['setup/main'] ? read_(ix['setup/main'].row) : null, days = [], tag = Utilities.getUuid();
  if (S) Object.keys(ix).filter(function (k) { return k.indexOf('days/') === 0; }).sort().forEach(function (k) {
    var D = read_(ix[k].row);
    if (D.pub) days.push(forTeachers_(S, D, k.slice(5)));
  });
  var out = JSON.stringify({ names: days.length ? S.teachers.map(function (t) { return t.name; }).sort() : [], days: days });
  /* pieces are kept small: a cache entry may hold 100 KB, and some letters take three bytes */
  var put = {}, m = 0;
  for (i = 0; i < out.length; i += 30000) put['t' + tag + '_' + (++m)] = out.slice(i, i + 30000);
  put.tv = tag; put.t0 = String(m);
  /* only keep it if nothing was saved while it was being read */
  var now = index_();
  if (Object.keys(now).length === Object.keys(ix).length && Object.keys(now).every(function (k) { return ix[k] && ix[k].v === now[k].v; })) c.putAll(put, 120);
  return out;
}

/* ---- the teacher checklist. Every tick is a new row in the Ticks sheet, and the latest row counts ---- */
function tickRows_() {
  var s = sheet_(TICKS), n = s.getLastRow() - 1;
  return n < 1 ? [] : s.getRange(2, 1, n, 7).getValues();
}
function latest_(rows) {
  var o = {};
  rows.forEach(function (r) { o[r[0] + '|' + r[1] + '|' + r[2]] = r; });
  return Object.keys(o).map(function (k) { return o[k]; }).filter(function (r) { return r[4] === 'Yes'; });
}
function tickMap_(rows) {
  var o = {};
  latest_(rows).forEach(function (r) {
    var d = o[r[0]] = o[r[0]] || {}, c = d[r[1]] = d[r[1]] || {};
    c[r[2]] = [String(r[5]), String(r[6])];
  });
  return o;
}

/** What has been ticked: {date: {class: {task: [name, when]}}}. Teachers get only the days shown to them. */
function ticks() {
  var c = CacheService.getScriptCache(), all = !!who_().role, v = all ? null : c.get('tk');
  if (v) return v;
  var o = tickMap_(tickRows_());
  if (all) return JSON.stringify(o);
  var ok = {};
  JSON.parse(teacherData()).days.forEach(function (d) { if (o[d.date]) ok[d.date] = o[d.date]; });
  v = JSON.stringify(ok);
  if (v.length < 30000) c.put('tk', v, 20);
  return v;
}

/** A teacher ticks or unticks one task for a class. Anyone with the teacher link can call this, so everything is checked against the plan. */
function tick(date, cls, id, on, by) {
  var D = JSON.parse(teacherData()), day = D.days.filter(function (d) { return d.date === date; })[0], lev = '', task;
  if (!day) throw new Error('This day is no longer shown');
  day.levels.forEach(function (l) { if (l.rows.some(function (r) { return r.n === cls; })) lev = l.n; });
  task = (day.check || []).filter(function (k) { return k.id === id && (!k.lv || k.lv.split(/[,;]\s*/).indexOf(lev) >= 0); })[0];
  if (!lev || !task) throw new Error('This task is no longer on the checklist');
  if (D.names.indexOf(by) < 0) throw new Error('Choose your name first');
  return locked_(function () {
    var s = sheet_(TICKS), rows = tickRows_(), now = tickMap_(rows), had = !!((now[date] || {})[cls] || {})[id];
    if (had !== !!on) {
      if (rows.length > 4000) { /* keep only what counts */
        var keep = latest_(rows);
        s.getRange(2, 1, rows.length, 7).clearContent();
        if (keep.length) s.getRange(2, 1, keep.length, 7).setNumberFormat('@').setValues(keep);
        rows = keep;
      }
      var r = rows.length + 2, row = [date, cls, id, task.d.slice(0, 300), on ? 'Yes' : 'No', by, Utilities.formatDate(new Date(), 'Asia/Singapore', 'd MMM, h:mm a')];
      if (r > s.getMaxRows()) s.insertRowAfter(s.getMaxRows());
      s.getRange(r, 1, 1, 7).setNumberFormat('@').setValues([row]);
      rows.push(row);
      CacheService.getScriptCache().remove('tk');
    }
    return JSON.stringify((tickMap_(rows)[date] || {})[cls] || {});
  });
}

function forTeachers_(S, D, date) {
  var name = {}, R = S.rooms || {}, special = {};
  S.teachers.forEach(function (t) { name[t.id] = t.name; });
  S.levels.forEach(function (l) { (l.special || []).forEach(function (c) { special[c] = 1; }); });
  var nm = function (id) { return name[id] || id; };
  var gone = function (t, a, z) { return !!t && (D.away || []).some(function (x) { return x.t === t && a < x.to && x.from < z; }); };
  var alone = function (ps, q, a, z) { return !!q.nr && !q.r && gone(q.t, a, z) && ps.some(function (o) { return o !== q && (o.r || (o.t && !gone(o.t, a, z))); }); };
  var short = function (c) { return special[c] ? c.replace(/\s*\([^)]*\)$/, '') : c; };
  var loc = function (x) {
    if (x.v) return x.v;
    if (!x.s || /^(recess|dismissal|no lesson)/i.test(x.s)) return '';
    var k = String(x.s).split('/')[0].toUpperCase().replace(/[^A-Z]/g, '');
    k = { PE: 'PE', ART: 'ART', AC: 'ART', MU: 'MU', MUS: 'MU', MUSIC: 'MU' }[k];
    return (k && R['s:' + k]) || R[x.c] || (special[x.c] ? '' : x.c.replace(/\s+/g, '') + ' CR');
  };
  var at = {}, mine = {}, away = {};
  var add = function (t, o) { (mine[nm(t)] = mine[nm(t)] || []).push(o); };
  D.cells.forEach(function (x) {
    var a = 450 + x.p * 30, z = a + 30, l = loc(x), k = '';
    var ps = x.ps.map(function (q) {
      var t = q.r || (gone(q.t, a, z) ? '' : q.t);
      if (t) add(t, { a: a, z: z, c: short(x.c), full: x.c, s: x.s, l: l, r: q.r ? 1 : 0, f: q.r && q.t ? nm(q.t) : '' });
      if (q.r) { k = k || 'rel'; return [nm(q.r), 'rel']; }
      if (alone(x.ps, q, a, z)) return [nm(q.t), 'away'];
      if (gone(q.t, a, z)) { k = 'need'; return ['Relief to be arranged', 'need']; }
      return [nm(q.t), ''];
    });
    (at[x.c] = at[x.c] || [])[x.p] = { s: x.s, l: l, k: k, ps: ps };
  });
  (D.duties || []).forEach(function (d) {
    d.ps.forEach(function (q) {
      var t = q.r || (gone(q.t, d.from, d.to) ? '' : q.t);
      if (t) add(t, { a: d.from, z: d.to, c: d.name, s: 'Duty', l: '', d: 1, r: q.r ? 1 : 0, f: q.r && q.t ? nm(q.t) : '' });
    });
  });
  (D.away || []).forEach(function (x) { (away[nm(x.t)] = away[nm(x.t)] || []).push([x.from, x.to]); });
  var row = function (c) { var L = at[c] || []; for (var i = 0; i < 12; i++) L[i] = L[i] || null; return { n: c, p: L }; };
  return {
    date: date, title: D.title, mine: mine, away: away, check: D.check || [],
    levels: S.levels.filter(function (l) { return l.classes.length; }).map(function (l) {
      return { n: l.name, rows: l.classes.map(row), special: (l.special || []).filter(function (c) { return at[c]; }).map(row) };
    })
  };
}

/* the picture on the “You do not have access yet” page */
var PASS = 'data:image/webp;base64,'
  + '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';
