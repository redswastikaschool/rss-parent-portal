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
  return HtmlService.createHtmlOutput('<div style="font:17px/1.5 system-ui,sans-serif;max-width:520px;margin:12vh auto;padding:0 20px;color:#131736"><h1 style="font-size:24px">You do not have access yet</h1><p>' + t + '</p></div>')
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
  s.getRange(2, 1, n, 2).getValues().forEach(function (r, i) { if (r[0]) out[r[0]] = { row: i + 2, v: Number(r[1]) }; });
  return out;
}
function read_(row) {
  var s = sheet_(DATA);
  return JSON.parse(s.getRange(row, 5, 1, Math.max(1, s.getLastColumn() - 4)).getValues()[0].map(function (x) { return String(x).slice(1); }).join(''));
}

/** The planner sends the versions it has and gets back only what changed. */
function load(known) {
  var me = need_(['admin', 'moderator']), have = JSON.parse(known || '{}');
  var ix = index_(), docs = {}, v = {};
  Object.keys(ix).forEach(function (k) {
    v[k] = ix[k].v;
    if (have[k] !== ix[k].v) docs[k] = read_(ix[k].row);
  });
  return JSON.stringify({ me: me, v: v, docs: docs, url: ScriptApp.getService().getUrl() });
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
