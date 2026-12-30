/**
 * One-off update for 2027: switch P1–P6 to the 2027 form and subject teacher lists,
 * replace the 2026 parent conference slides (P2–P6) with empty 2027 folders, label P1's conference folder 2027,
 * clear the 2026 Exams and Assessments documents (the section stays, ready for 2027),
 * and point Letters and Announcements at the empty Parents Gateway folders in Parent Portal v2.
 * Paste into the Data project as a new script file, choose update2027Teachers and click Run.
 * Safe to run more than once. You can delete this file afterwards.
 */
function update2027() {
  const NEW = {
    p1: '1vteW6WKoo7jU3Y_O69hQ4h1Nx893IG3P',
    p2: '1MQNTXSOLHHHqnP-O_y1Z-h7bnzOXp-H3',
    p3: '1fmYKz3bv15wRWscRepJkBpo-TTL_6uLS',
    p4: '1gceNn9FiziqAqXopTstfKkHxNsZ22xHF',
    p5: '1P0tDrVDr-blXfMKkgIR8qm8m3ROafTRl',
    p6: '1SonLPHR6a4s54f1Gr9z9hUnSpqY5ic6Z'
  };
  const CONF = { // empty 2027 parent conference folders in Parent Portal v2 › 2. Primary 1 to Primary 6 › 2. Teachers and parent conference
    p2: '1wnNV2c-I4rGSqZFldwQlOh3pA7ig9BXO',
    p3: '1U7THXyU6TLHXzn8mwr83k6OtL1dQNF84',
    p4: '1OIGUbO3PnaF5C5lfvcWuewJWuwmVBEYp',
    p5: '1tSideiLZAg2olUd8bvVzoj9DP4N2Hp4X',
    p6: '11i5WIlHNIgmu9HfVmVB5QySzITwyLcyp'
  };
  const PG = { // empty folders in Parent Portal v2 › 2. Primary 1 to Primary 6
    p1: '1y3KSCmwsO6FGSaKEM461wgplaTlcnnO1',
    p2: '1H9tBh5bYrdA3y_mimkZc8bWo40m6oR_4',
    p3: '1diQqwTerQPxgecsdLSBfIm4xxg7n3R3X',
    p4: '1Txq0BqvHXmOCKmwaVglERdSN8HKdc_1z',
    p5: '1bSQHtWnshPgoOWvnAc1lx7D7PELh89O5',
    p6: '1Ktic1iNL8ri-2jP33fIpDDmdFOfyfbzt'
  };
  const ZH = { p2: '二', p3: '三', p4: '四', p5: '五', p6: '六' };
  const url = id => 'https://drive.google.com/file/d/' + id + '/view';
  const report = [];

  ['site/published', 'site/draft'].forEach(path => {
    const doc = readDoc_(path);
    if (!doc || !doc.content || !doc.content.pages) { report.push(path + ': not found'); return; }
    let links = 0, conf = 0, exams = 0, letters = 0;
    doc.content.pages.forEach(p => {
      // Level pages: the teacher list link and the section text
      if (NEW[p.id]) {
        (p.sections || []).filter(s => s.id === 'teachers').forEach(s => {
          (s.links || []).forEach(l => {
            const lab = l.label || {};
            if (l.kind === 'folder' && (/parent conference/i.test(lab.en || '') || /家长会/.test(lab.zh || ''))) {
              lab.en = (lab.en || '').replace(/20\d\d/, '2027');
              if (lab.zh) lab.zh = lab.zh.replace(/20\d\d/, '2027');
            }
            if (/form and subject teachers/i.test(lab.en || '')) {
              lab.en = lab.en.replace(/20\d\d/, '2027');
              if (lab.zh) lab.zh = lab.zh.replace(/20\d\d/, '2027');
              l.url = url(NEW[p.id]);
              links++;
            }
          });
          if (CONF[p.id]) {
            const folder = { kind: 'folder', label: { en: p.id.toUpperCase() + ' parent conference slides 2027', zh: '2027年' + ZH[p.id] + '年级家长会简报' },
              url: 'https://drive.google.com/drive/folders/' + CONF[p.id], items: [], checked: '2026-12-30' };
            const i = (s.links || []).findIndex(l => l.kind !== 'folder' && /parent conference/i.test((l.label || {}).en || '') && /2026/.test(JSON.stringify(l.label || {})));
            const have = (s.links || []).some(l => (l.url || '').indexOf(CONF[p.id]) >= 0);
            if (i >= 0) { s.links[i] = folder; conf++; }
            else if (!have) { s.links = (s.links || []).concat([folder]); conf++; }
          }
          const b = s.body || {};
          if (b.en) b.en = b.en
            .replace('teachers for 2026', 'teachers for 2027');
          if (b.en) b.en = b.en.replace('the slides shared at the 2026 parent conference.', "the slides shared at this year's parent conference.");
          if (b.zh) b.zh = b.zh.replace(/^2026年/, '2027年');
          if (b.zh) b.zh = b.zh.replace('以及2026年家长会的简报', '以及今年家长会的简报');
        });
      }
      // Exams and Assessments: remove the 2026 documents, keep the section
      if (/^p[1-6]$/.test(p.id)) {
        (p.sections || []).filter(s => s.id === 'exams').forEach(s => {
          const before = (s.links || []).length;
          s.links = (s.links || []).filter(l => !/2026/.test(JSON.stringify(l.label || {})));
          exams += before - s.links.length;
          const lv = p.id.slice(1), zhn = { 1: '一', 2: '二', 3: '三', 4: '四', 5: '五', 6: '六' }[lv];
          if (!s.links.length) {
            s.body = s.body || {};
            s.body.en = 'The 2027 assessment plan and test dates for P' + lv + ' will be added here when they are ready.';
            s.body.zh = '2027年' + zhn + '年级的评估计划和考试日期将在准备好后上载到这里。';
          }
        });
      }
      // Letters and Announcements: use the empty Parents Gateway folder, keep the section
      if (PG[p.id]) {
        (p.sections || []).filter(s => s.id === 'pg').forEach(s => {
          (s.links || []).filter(l => l.kind === 'folder').forEach(l => {
            if ((l.url || '').indexOf(PG[p.id]) < 0) letters += (l.items || []).length;
            l.url = 'https://drive.google.com/drive/folders/' + PG[p.id];
            l.items = [];
            l.checked = '2026-12-30';
          });
        });
      }
      // School Information: show the 2027 lists in the teachers folder straight away
      if (p.id === 'school-information') {
        (p.sections || []).filter(s => s.id === 'teachers').forEach(s => {
          (s.links || []).filter(l => l.kind === 'folder').forEach(l => {
            const items = l.items || [];
            Object.keys(NEW).slice().reverse().forEach(k => {
              if (!items.some(it => it.url && it.url.indexOf(NEW[k]) >= 0)) {
                items.unshift({ date: '2026-12-30', kind: 'pdf', name: '2027 ' + k.toUpperCase() + ' FTs & Subject Teachers', url: url(NEW[k]) });
              }
            });
            l.items = items;
            l.checked = '2026-12-30';
          });
        });
      }
    });
    if (path === 'site/published') doc.publishedAt = Date.now();
    else { doc.updatedAt = Date.now(); doc.updatedBy = Session.getEffectiveUser().getEmail(); }
    writeDoc_(path, doc);
    report.push(path + ': ' + links + ' teacher lists updated, ' + conf + ' conference links set to the 2027 folders, ' + exams + ' old exam documents removed, ' + letters + ' old letters cleared');
  });

  try {
    const log = readDoc_('site/log') || { entries: [] };
    const what = 'Updated P1–P6 for 2027: teacher lists, parent conference folders, cleared 2026 exam documents and letters';
    if ((log.entries || [])[0] && log.entries[0].what === what) throw 'already logged';
    log.entries = [{ t: Date.now(), who: Session.getEffectiveUser().getEmail(), what: what }].concat(log.entries || []).slice(0, 150);
    writeDoc_('site/log', log);
  } catch (e) {}

  Logger.log(report.join('\n') + '\nDone. Parents see the 2027 changes on the public website now.');
}
