/**
 * RSS Parent Portal – DATA project
 * Keeps the portal content in the school's Google Drive, serves it to the public website,
 * and checks who may edit (Editors sheet) before saving anything.
 *
 * Deploy as a web app:  Execute as: Me   ·   Who has access: Anyone
 * First run setup() once from the editor (Run ▸ setup).
 */

const SITE_URL = 'https://redswastikaschool.github.io/rss-parent-portal/';
const FOLDER_NAME = 'RSS Parent Portal (data – do not edit by hand)';
const SHEET_NAME = 'RSS Parent Portal – Editors';
const DOCS = { 'site/published': 'published.json', 'site/draft': 'draft.json', 'site/log': 'log.json' };
const PROPS = PropertiesService.getScriptProperties();

/* ---------------- one-time setup ---------------- */

function setup() {
  const owner = Session.getEffectiveUser().getEmail();
  let folder = PROPS.getProperty('FOLDER_ID') ? DriveApp.getFolderById(PROPS.getProperty('FOLDER_ID')) : null;
  if (!folder) { folder = DriveApp.createFolder(FOLDER_NAME); PROPS.setProperty('FOLDER_ID', folder.getId()); }

  if (!PROPS.getProperty('SHEET_ID')) {
    const ss = SpreadsheetApp.create(SHEET_NAME);
    const sh = ss.getSheets()[0];
    sh.setName('Editors');
    sh.getRange(1, 1, 1, 3).setValues([['Email', 'Role (admin or moderator)', 'Name (optional)']]).setFontWeight('bold');
    sh.getRange(2, 1, 1, 3).setValues([[owner, 'admin', '']]);
    sh.setColumnWidth(1, 280); sh.setColumnWidth(2, 200); sh.setColumnWidth(3, 200); sh.setFrozenRows(1);
    const rule = SpreadsheetApp.newDataValidation().requireValueInList(['admin', 'moderator'], true).build();
    sh.getRange('B2:B200').setDataValidation(rule);
    DriveApp.getFileById(ss.getId()).moveTo(folder);
    PROPS.setProperty('SHEET_ID', ss.getId());
  }

  if (!PROPS.getProperty('UPLOADS_ID')) PROPS.setProperty('UPLOADS_ID', folder.createFolder('Uploaded photos').getId());

  if (!PROPS.getProperty('FILE_published.json')) {
    const res = UrlFetchApp.fetch(SITE_URL + 'content.json?v=' + Date.now(), { muteHttpExceptions: true });
    if (res.getResponseCode() !== 200) throw new Error('Could not copy the current content from ' + SITE_URL + 'content.json');
    const content = JSON.parse(res.getContentText());
    const now = Date.now();
    makeFile_(folder, 'published.json', { content: content, publishedAt: now, publishedBy: owner });
    makeFile_(folder, 'draft.json', { content: content, status: 'published', note: '', submittedBy: '', updatedAt: now, updatedBy: owner, session: '' });
    makeFile_(folder, 'log.json', { entries: [{ t: now, who: owner, what: 'Moved the portal to Google Apps Script' }] });
  }
  Logger.log('Setup done.\nData folder: ' + folder.getUrl() + '\nEditors sheet: ' + SpreadsheetApp.openById(PROPS.getProperty('SHEET_ID')).getUrl());
}

/** Run this if you ever need to re-link a new Staff project (clears the remembered staff app). */
function resetStaffLink() { PROPS.deleteProperty('STAFF_AUD'); Logger.log('Cleared. The owner should open the staff link next, to link it again.'); }

function makeFile_(folder, name, obj) {
  const f = folder.createFile(name, JSON.stringify(obj), MimeType.PLAIN_TEXT);
  PROPS.setProperty('FILE_' + name, f.getId());
}

/* ---------------- storage ---------------- */

function readDoc_(path) {
  if (path === 'site/team') {
    const eds = editors_(), owner = Session.getEffectiveUser().getEmail().toLowerCase();
    return { owner: owner, admins: eds.filter(e => e.role === 'admin' && e.email !== owner).map(e => e.email), moderators: eds.filter(e => e.role === 'moderator').map(e => e.email) };
  }
  const id = PROPS.getProperty('FILE_' + DOCS[path]);
  if (!id) return null;
  const t = DriveApp.getFileById(id).getBlob().getDataAsString('UTF-8');
  return t ? JSON.parse(t) : null;
}

function writeDoc_(path, obj) {
  const id = PROPS.getProperty('FILE_' + DOCS[path]);
  if (!id) throw new Error('nodata');
  DriveApp.getFileById(id).setContent(JSON.stringify(obj));
  if (path === 'site/published') clearPublicCache_();
}

function stamp_(path) {
  if (path === 'site/team') return Number(CacheService.getScriptCache().get('team_at') || 0);
  const id = PROPS.getProperty('FILE_' + DOCS[path]);
  return id ? DriveApp.getFileById(id).getLastUpdated().getTime() : 0;
}

/* ---------------- editors ---------------- */

function editors_() {
  const id = PROPS.getProperty('SHEET_ID');
  if (!id) return [];
  const rows = SpreadsheetApp.openById(id).getSheetByName('Editors').getDataRange().getValues().slice(1);
  return rows.map(r => ({ email: String(r[0] || '').trim().toLowerCase(), role: String(r[1] || '').trim().toLowerCase(), name: String(r[2] || '').trim() }))
    .filter(e => e.email && (e.role === 'admin' || e.role === 'moderator'));
}

function roleOf_(email) {
  email = String(email || '').toLowerCase();
  if (!email) return 'none';
  if (email === Session.getEffectiveUser().getEmail().toLowerCase()) return 'admin';
  const e = editors_().find(x => x.email === email);
  return e ? e.role : 'none';
}

function setTeam_(doc, caller) {
  const valid = x => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x);
  const clean = l => [...new Set((l || []).map(x => String(x || '').trim().toLowerCase()).filter(valid))];
  const owner = Session.getEffectiveUser().getEmail().toLowerCase();
  const sh = SpreadsheetApp.openById(PROPS.getProperty('SHEET_ID')).getSheetByName('Editors');
  const values = sh.getDataRange().getValues();
  const head = values[0], rows = values.slice(1).filter(r => String(r[0] || '').trim());
  const old = {}; rows.forEach(r => { old[String(r[0]).trim().toLowerCase()] = r; });
  const cur = readDoc_('site/team');
  let admins = doc.admins === undefined ? cur.admins : clean(doc.admins);
  let mods = clean(doc.moderators);
  // Safeguards: the owner is always an admin; an admin can't remove or demote themselves.
  admins = admins.filter(e => e !== owner);
  if (caller && caller !== owner && !admins.includes(caller)) admins.push(caller);
  mods = mods.filter(e => e !== owner && !admins.includes(e));
  const row = (e, role) => { const r = old[e]; return [r ? r[0] : e, role, r ? (r[2] || '') : '']; };
  const ownerRow = old[owner] ? [[old[owner][0], 'admin', old[owner][2] || '']] : [[owner, 'admin', '']];
  const out = [head].concat(ownerRow, admins.map(e => row(e, 'admin')), mods.map(e => row(e, 'moderator')));
  sh.getRange(2, 1, Math.max(sh.getLastRow(), 2), 3).clearContent();
  sh.getRange(1, 1, out.length, 3).setValues(out);
  CacheService.getScriptCache().put('team_at', String(Date.now()), 21600);
}

/* ---------------- public content (no login) ---------------- */

function publicJson_() {
  const c = CacheService.getScriptCache();
  const n = Number(c.get('pub_n') || 0);
  if (n) {
    const parts = c.getAll(Array.from({ length: n }, (_, i) => 'pub_' + i));
    const s = Array.from({ length: n }, (_, i) => parts['pub_' + i]).join('');
    if (s && Object.keys(parts).length === n) return s;
  }
  const pub = readDoc_('site/published');
  const s = JSON.stringify(pub && pub.content ? pub.content : {});
  const chunks = {}; let i = 0;
  for (let k = 0; k < s.length; k += 90000) chunks['pub_' + (i++)] = s.slice(k, k + 90000);
  chunks.pub_n = String(i);
  try { c.putAll(chunks, 21600); } catch (e) {}
  return s;
}

function clearPublicCache_() { CacheService.getScriptCache().put('pub_n', '0', 21600); }

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.json) return ContentService.createTextOutput(publicJson_()).setMimeType(ContentService.MimeType.JSON);
  return HtmlService.createHtmlOutput('<p style="font:16px sans-serif;padding:24px">This link only supplies data to the RSS Parent Portal. Parents: <a href="' + SITE_URL + '" target="_top">open the portal</a>. Staff: use the staff link.</p>');
}

/* ---------------- staff API (called by the Staff project) ---------------- */

function doPost(e) {
  let out;
  try { out = { result: handle_(JSON.parse(e.postData.contents)) }; }
  catch (err) { const m = String(err && err.message || err); out = /^(forbidden|signin|nodata|badtoken|notfound)$/.test(m) ? { error: m } : { error: 'failed', message: m }; }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function verify_(token) {
  if (!token) throw new Error('signin');
  const r = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(token), { muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error('badtoken');
  const t = JSON.parse(r.getContentText());
  if (!/^(https:\/\/)?accounts\.google\.com$/.test(t.iss) || String(t.email_verified) !== 'true' || Number(t.exp) * 1000 < Date.now()) throw new Error('badtoken');
  const email = String(t.email).toLowerCase();
  const saved = PROPS.getProperty('STAFF_AUD');
  if (!saved) {
    // The first call must come from the owner: this links the staff app to this data project.
    if (email !== Session.getEffectiveUser().getEmail().toLowerCase()) throw new Error('nodata');
    PROPS.setProperty('STAFF_AUD', t.aud);
  } else if (saved !== t.aud) throw new Error('badtoken');
  return email;
}

function handle_(req) {
  const email = verify_(req.token);
  const role = roleOf_(email);
  const editor = role === 'admin' || role === 'moderator';
  const data = req.data ? JSON.parse(req.data) : null;
  const path = String(req.path || '');
  const known = path === 'site/team' || DOCS[path];
  switch (req.op) {
    case 'whoami': {
      const me = editors_().find(x => x.email === email);
      return { email: email, role: role, name: me ? me.name : '' };
    }
    case 'snap': {
      const at = (data && data.at) || {}, res = {};
      ['site/published', 'site/draft', 'site/team', 'site/log'].forEach(p => {
        if (p !== 'site/published' && !editor) { res[p] = { changed: true, at: 0, data: null }; return; }
        const s = stamp_(p);
        res[p] = (at[p] && at[p] === s && p !== 'site/team') ? { changed: false, at: s } : { changed: true, at: s, data: readDoc_(p) };
      });
      return res;
    }
    case 'set':
    case 'update': {
      if (!known) throw new Error('notfound');
      const needAdmin = path === 'site/published' || path === 'site/team';
      if (needAdmin ? role !== 'admin' : !editor) throw new Error('forbidden');
      const lock = LockService.getScriptLock(); lock.waitLock(20000);
      try {
        let doc = data;
        if (req.op === 'update') { doc = Object.assign({}, readDoc_(path) || {}, data || {}); }
        if (path === 'site/team') setTeam_(doc || {}, email);
        else writeDoc_(path, doc);
        return { data: readDoc_(path), at: stamp_(path) };
      } finally { lock.releaseLock(); }
    }
    case 'profiles': {
      if (!editor) return {};
      const map = {}; const eds = editors_();
      ((data && data.ids) || []).forEach(id => { const x = eds.find(e => e.email === String(id).toLowerCase()); map[id] = { name: (x && x.name) || String(id) }; });
      return map;
    }
    case 'search': {
      if (role !== 'admin') throw new Error('forbidden');
      const q = String((data && data.q) || '').trim().toLowerCase();
      const hits = editors_().filter(e => !q || e.email.indexOf(q) >= 0 || e.name.toLowerCase().indexOf(q) >= 0).map(e => ({ id: e.email, name: e.name ? e.name + ' (' + e.email + ')' : e.email }));
      if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(q) && !hits.some(h => h.id === q)) hits.unshift({ id: q, name: q });
      return hits;
    }
    case 'upload': {
      if (!editor) throw new Error('forbidden');
      const mime = /^image\/(jpeg|png|webp)$/.test(data.mime) ? data.mime : 'image/jpeg';
      const blob = Utilities.newBlob(Utilities.base64Decode(data.b64), mime, 'photo-' + Date.now() + (mime === 'image/png' ? '.png' : '.jpg'));
      const f = DriveApp.getFolderById(PROPS.getProperty('UPLOADS_ID')).createFile(blob);
      try { f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); return { id: 'gd:' + f.getId() }; }
      catch (err) { return { id: 'data:' + mime + ';base64,' + data.b64 }; } // school Drive blocks public sharing: keep the photo inside the content
    }
    case 'listFolder': {
      if (!editor) throw new Error('forbidden');
      const vis = a => a === DriveApp.Access.ANYONE || a === DriveApp.Access.ANYONE_WITH_LINK ? 'ANYONE_WITH_LINK' : String(a);
      const folder = DriveApp.getFolderById(String(data.id));
      const files = []; const it = folder.getFiles();
      while (it.hasNext() && files.length < 300) {
        const f = it.next();
        let v = ''; try { v = vis(f.getSharingAccess()); } catch (x) {}
        files.push({ id: f.getId(), title: f.getName(), mimeType: f.getMimeType(), modifiedTime: f.getLastUpdated().toISOString(), viewUrl: f.getUrl(), visibility: v });
      }
      let fv = ''; try { fv = vis(folder.getSharingAccess()); } catch (x) {}
      return { files: files, visibility: fv };
    }
  }
  throw new Error('notfound');
}
