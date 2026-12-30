/**
 * One-off update for 2027: switch P1–P6 to the 2027 form and subject teacher lists,
 * and rename the parent conference slide links to 2027.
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
  const url = id => 'https://drive.google.com/file/d/' + id + '/view';
  const report = [];

  ['site/published', 'site/draft'].forEach(path => {
    const doc = readDoc_(path);
    if (!doc || !doc.content || !doc.content.pages) { report.push(path + ': not found'); return; }
    let links = 0, conf = 0;
    doc.content.pages.forEach(p => {
      // Level pages: the teacher list link and the section text
      if (NEW[p.id]) {
        (p.sections || []).filter(s => s.id === 'teachers').forEach(s => {
          (s.links || []).forEach(l => {
            const lab = l.label || {};
            if (/parent conference/i.test(lab.en || '') || /家长会/.test(lab.zh || '')) {
              lab.en = (lab.en || '').replace(/20\d\d/, '2027');
              if (lab.zh) lab.zh = lab.zh.replace(/20\d\d/, '2027');
              conf++;
            }
            if (/form and subject teachers/i.test(lab.en || '')) {
              lab.en = lab.en.replace(/20\d\d/, '2027');
              if (lab.zh) lab.zh = lab.zh.replace(/20\d\d/, '2027');
              l.url = url(NEW[p.id]);
              links++;
            }
          });
          const b = s.body || {};
          if (b.en) b.en = b.en
            .replace('the slides shared at the 2026 parent conference.', "the slides shared at this year's parent conference.")
            .replace('teachers for 2026', 'teachers for 2027');
          if (b.zh) b.zh = b.zh.replace(/^2026年/, '2027年').replace('以及2026年家长会的简报', '以及今年家长会的简报');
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
    report.push(path + ': ' + links + ' teacher lists and ' + conf + ' parent conference links updated');
  });

  try {
    const log = readDoc_('site/log') || { entries: [] };
    const what = 'Updated P1–P6 to the 2027 teacher lists and parent conference links';
    if ((log.entries || [])[0] && log.entries[0].what === what) throw 'already logged';
    log.entries = [{ t: Date.now(), who: Session.getEffectiveUser().getEmail(), what: what }].concat(log.entries || []).slice(0, 150);
    writeDoc_('site/log', log);
  } catch (e) {}

  Logger.log(report.join('\n') + '\nDone. Parents see the 2027 changes on the public website now.');
}
