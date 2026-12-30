/**
 * One-off update for 2027: switch P1–P6 to the 2027 form and subject teacher lists,
 * replace the 2026 parent conference slides (P2–P6) with empty 2027 folders, label P1's conference folder 2027,
 * clear the 2026 Exams and Assessments documents (the section stays, ready for 2027),
 * clear the listed letters in Letters and Announcements (each level keeps its own folder),
 * and stop showing Homework Guidelines and the Student Handbook under Useful Information for All Parents.
 * Also removes three old documents from P6 Booklist and Learning Resources (DSA sheet, 2025 S1 posting and proxy form).
 * School Information › Student Handbook: removes the 2026 handbook link and adds the 2027 Student Handbook PDF.
 * Homework Guidelines: keeps the folder, clears the listed PDF. Canteen Menus: removes the 2026 menu, text set for 2027.
 * Learning Resources › Home-based Learning: removes the May 2026 HBL overview.
 * Parenting Support: Parent Webinars / Parent Engagement Forum texts no longer tied to one date; AI in primary schools document dates set to 1 Jan 2027.
 * Who do I contact?: removes the 'School bus until 31 Dec 2026' (Goh Transport) row.
 * Links every mention of the MIMS Self-Service Password Reset (SSPR) and the school helpline form in page text.
 * My Child's Level › Primary 1: adds the Year Head welcome video, School Life and Routines (FAQs) and Settling into Primary 1 infographics, with picture cards.
 * School Information › Accident insurance: replaces the 2026 fact sheet with the 2027 one.
 * No folder link is changed.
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
  const ZH = { p2: '二', p3: '三', p4: '四', p5: '五', p6: '六' };
  const url = id => 'https://drive.google.com/file/d/' + id + '/view';
  const report = [];

  ['site/published', 'site/draft'].forEach(path => {
    const doc = readDoc_(path);
    if (!doc || !doc.content || !doc.content.pages) { report.push(path + ': not found'); return; }
    let links = 0, conf = 0, exams = 0, letters = 0, untagged = 0, p6old = 0, handbook = 0, hw = 0, canteen = 0, hbl = 0, support = 0, aiDates = 0, busRow = 0, textLinks = 0, hb2027 = 0, p1media = 0, gpa = 0;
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
      // Letters and Announcements: clear the listed letters, keep the same folder and section
      if (/^p[1-6]$/.test(p.id)) {
        (p.sections || []).filter(s => s.id === 'pg').forEach(s => {
          (s.links || []).filter(l => l.kind === 'folder').forEach(l => {
            const before = (l.items || []).length;
            l.items = [];
            letters += before - l.items.length;
            l.checked = '2026-12-30';
          });
        });
      }
      // Useful Information for All Parents (on every level page): stop showing Homework Guidelines and the Student Handbook.
      // They stay on the School Information page with the same links.
      if (p.id === 'school-information') {
        (p.sections || []).filter(s => s.id === 'homework' || s.id === 'handbook').forEach(s => {
          (s.links || []).forEach(l => {
            if (Array.isArray(l.levels) && l.levels.indexOf('all') >= 0) { l.levels = l.levels.filter(x => x !== 'all'); untagged++; }
          });
        });
      }
      // P6 Booklist and Learning Resources: remove three old documents (the section stays)
      if (p.id === 'p6') {
        const OLD = ['1v3RiSM0tO08mnsHGgr7kZ2TcvOSlvuNO', '1tJPA4irVb5S2tAhzZf9u6jOwgsTx7zDA', '1CfBd6ypUEq5gdQ_BXAEjhYYsEtQ-ydE9'];
        (p.sections || []).filter(s => s.id === 'resources').forEach(s => {
          const before = (s.links || []).length;
          s.links = (s.links || []).filter(l => l.kind === 'folder' || !OLD.some(id => (l.url || '').indexOf(id) >= 0));
          p6old += before - s.links.length;
        });
      }
      // School Information › Student Handbook: remove the 2026 link, keep the section for the 2027 handbook
      if (p.id === 'school-information') {
        (p.sections || []).filter(s => s.id === 'handbook').forEach(s => {
          const before = (s.links || []).length;
          s.links = (s.links || []).filter(l => !/2026/.test(JSON.stringify(l.label || {})));
          handbook += before - s.links.length;
          s.sub = { en: 'The 2027 Student Handbook', zh: '2027年学生手册' };
          const HB = '10udI8Xy1U9p2TkMTmD97WSHKMIh8TJ87', HB_OLD = '1u-lpRhZAv3OJhxmPAZjoHRzKEsD38pWS';
          s.links = s.links.filter(l => (l.url || '').indexOf(HB_OLD) < 0);
          if (!s.links.some(l => (l.url || '').indexOf(HB) >= 0)) {
            s.links.unshift({ kind: 'pdf', label: { en: '2027 Student Handbook', zh: '2027年学生手册' }, url: 'https://drive.google.com/file/d/' + HB + '/view' });
            hb2027++;
          }
          s.body = { en: 'Rules, routines and key information for students in 2027.', zh: '2027年学生须知的校规、日常安排和重要资讯。' };
        });
      }
      // School Information › Homework Guidelines: keep the folder, clear the listed PDF
      // School Information › Canteen Menus: remove the 2026 menu, set the text for 2027
      if (p.id === 'school-information') {
        (p.sections || []).filter(s => s.id === 'homework').forEach(s => {
          (s.links || []).filter(l => l.kind === 'folder').forEach(l => { hw += (l.items || []).length; l.items = []; l.checked = '2026-12-30'; });
        });
        (p.sections || []).filter(s => s.id === 'canteen').forEach(s => {
          const before = (s.links || []).length;
          s.links = (s.links || []).filter(l => l.kind === 'folder' || !/2026/.test(JSON.stringify(l.label || {})));
          canteen += before - s.links.length;
          s.body = s.links.length
            ? { en: 'What each canteen stall sells in 2027.', zh: '2027年各食堂摊位的菜单。' }
            : { en: 'What each canteen stall sells in 2027. The menus will be added here when they are ready.', zh: '2027年各食堂摊位的菜单将在准备好后上载到这里。' };
        });
      }
      // Learning Resources › Home-based Learning: remove the May 2026 HBL overview, keep the section
      if (p.id === 'learning') {
        (p.sections || []).filter(s => s.id === 'hbl').forEach(s => {
          const before = (s.links || []).length;
          s.links = (s.links || []).filter(l => !/May 2026 HBL overview/i.test((l.label || {}).en || '') && (l.url || '').indexOf('1eCyVO8_DIIyL5jtzBhEextSgEo_zOatumsw2YJWOKUk') < 0);
          hbl += before - s.links.length;
          const b = s.body || {};
          if (b.en) b.en = b.en.replace('The overview lists the activities for each level.', 'Before each HBL day, an overview of the activities for each level is added here.');
          if (b.zh) b.zh = b.zh.replace('概览列出各年级的学习活动。', '每次居家学习日前，各年级的学习活动概览会上载到这里。');
        });
      }
      // Parenting Support: webinar and forum sections now hold all future materials; AI document dates to 1 Jan 2027
      if (p.id === 'support') {
        (p.sections || []).forEach(s => {
          if (s.id === 'webinar') {
            const t = { en: 'Parent Webinars', zh: '家长网络研讨会' };
            if (JSON.stringify(s.title) !== JSON.stringify(t)) support++;
            s.title = t;
            s.sub = { en: 'Recordings and materials from our webinars', zh: '历次研讨会的录像与资料' };
            s.body = { en: 'Recordings and materials from parent webinars held at RSS.', zh: '本校举办的家长网络研讨会的录像与资料。' };
          }
          if (s.id === 'forum') {
            const b = { en: 'Key takeaways and recordings from Parent Engagement Forums held at RSS.', zh: '本校举办的家长交流会的重点摘要与录像。' };
            if (JSON.stringify(s.body) !== JSON.stringify(b)) support++;
            s.body = b;
            s.sub = { en: 'Key takeaways and recordings', zh: '重点摘要与录像' };
          }
          if (s.id === 'ai') {
            (s.links || []).forEach(l => (l.items || []).forEach(i => { if (i.date !== '2027-01-01') { i.date = '2027-01-01'; aiDates++; } }));
          }
        });
      }
      // Who do I contact?: remove the old school bus row (Goh Transport, until 31 Dec 2026)
      (p.sections || []).forEach(s => {
        if (!Array.isArray(s.rows)) return;
        const before = s.rows.length;
        s.rows = s.rows.filter(r => ((r.label || {}).en || '') !== 'School bus until 31 Dec 2026');
        busRow += before - s.rows.length;
      });
      // Page text: link every mention of the MIMS password reset (SSPR) and the school helpline form
      (p.sections || []).forEach(s => {
        if (s.body) ['en', 'zh'].forEach(k => { if (typeof s.body[k] === 'string') s.body[k] = linkText_(s.body[k], c => textLinks += c); });
        (s.rows || []).forEach(r => { if (r && typeof r.value === 'string') r.value = linkText_(r.value, c => textLinks += c); });
      });
      // My Child's Level › Primary 1: welcome video, FAQs and settling-in infographics (added once, at the top)
      if (p.id === 'p1') {
        p.sections = p.sections || [];
        const add = P1_MEDIA_().filter(n => !p.sections.some(x => x.id === n.id));
        if (add.length) { p.sections.unshift.apply(p.sections, add); p1media += add.length; }
      }
      // School Information › Accident insurance: 2027 fact sheet in place of the 2026 one
      if (p.id === 'services') {
        (p.sections || []).filter(s => s.id === 'insurance').forEach(s => {
          (s.links || []).forEach(l => {
            if ((l.url || '').indexOf('1LVrJ3PPg4NARSfjGe9Sk4iQXb2dXyCHe') >= 0) {
              l.url = 'https://drive.google.com/file/d/1vMfdIM5PZwM3v1oUEnDwT0fGgQXJzHvG/view';
              l.label = { en: '2027 Group Personal Accident Insurance fact sheet', zh: '2027年团体个人意外保险说明书' };
              gpa++;
            }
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
    report.push(path + ': ' + links + ' teacher lists updated, ' + conf + ' conference links set to the 2027 folders, ' + exams + ' old exam documents removed, ' + letters + ' old letters cleared, ' + untagged + ' links taken off Useful Information for All Parents, ' + p6old + ' old P6 documents removed, ' + handbook + ' old handbook link removed, ' + hw + ' homework PDF cleared, ' + canteen + ' old canteen menu removed, ' + hbl + ' old HBL overview removed, ' + support + ' Parenting Support sections reworded, ' + aiDates + ' AI document dates set to 1 Jan 2027, ' + busRow + ' old school bus contact removed, ' + textLinks + ' text links added, ' + hb2027 + ' 2027 Student Handbook added, ' + p1media + ' P1 sections added, ' + gpa + ' insurance fact sheet updated to 2027');
  });

  try {
    const log = readDoc_('site/log') || { entries: [] };
    const what = 'Updated P1–P6 for 2027: teacher lists, conference folders, cleared 2026 exams and letters, tidied Useful Information';
    if ((log.entries || [])[0] && log.entries[0].what === what) throw 'already logged';
    log.entries = [{ t: Date.now(), who: Session.getEffectiveUser().getEmail(), what: what }].concat(log.entries || []).slice(0, 150);
    writeDoc_('site/log', log);
  } catch (e) {}

  Logger.log(report.join('\n') + '\nDone. Parents see the 2027 changes on the public website now.');
}


// Turns the SSPR and helpline-form wording in page text into links. Text already linked is left alone.
function linkText_(t, count) {
  const SSPR = 'https://mims.moe.gov.sg/sspr', FORM = 'https://go.gov.sg/rss-schoolhelpline';
  const rules = [
    [/(?<!\[)MIMS (?:Student )?Self-Service Password Reset(?: \(SSPR\))?(?!\])/g, SSPR],
    [/(?<!\[)MIMS (?:学生)?自助重设密码服务(?:（SSPR）)?(?!\])/g, SSPR],
    [/(?<!\[)[Ss]chool helpline form(?!\])/g, FORM],
    [/(?<!\[)学校支援表格(?!\])/g, FORM],
    [/(school helpline: fill in the )(?!\[)form\b/g, FORM, true],
    [/(学校支援热线：填写)(?!\[)表格/g, FORM, true]
  ];
  rules.forEach(([re, url, keepPrefix]) => {
    t = t.replace(re, (m, pre) => {
      count(1);
      if (keepPrefix) { const word = m.slice(pre.length); return pre + '[' + word + '](' + url + ')'; }
      return '[' + m + '](' + url + ')';
    });
  });
  return t;
}

// Sections for My Child's Level › Primary 1, from the old site's Primary 1 (2027) page.
function P1_MEDIA_() {
  const f = id => 'https://drive.google.com/file/d/' + id + '/view';
  return [
    { id: 'yh-welcome', icon: 'video', title: { en: 'Welcome Message by Year Head (Lower Primary)', zh: '低年级级主任欢迎词' },
      sub: { en: 'A video welcome for P1 parents', zh: '给一年级家长的欢迎视频' },
      body: { en: 'For the best viewing on a phone, turn it sideways.', zh: '用手机观看时，可把手机横放。' }, rows: [],
      links: [{ kind: 'video', embed: true, label: { en: 'Welcome message by Year Head (Lower Primary)', zh: '低年级级主任欢迎词' },
        url: 'https://docs.google.com/presentation/d/e/2PACX-1vRXu-51YvFTs8DXuLinpJ2SVEcFhNpmyE7s8eVWDCvZvpxl0OPboZUA6O-TC-S4lK3wpTvOk3vj0Tbr/embed' }] },
    { id: 'p1-routines', icon: 'clock', title: { en: 'School Life and Routines', zh: '校园生活与作息' },
      sub: { en: 'Answers to common questions', zh: '常见问题解答' },
      body: { en: 'What a school day looks like, with answers to common questions.', zh: '介绍学校一天的安排，并解答常见问题。' }, rows: [],
      links: [{ kind: 'pdf', label: { en: 'FAQs', zh: '常见问题' }, url: f('1z1HEhSyYVwMX3gi18V527PpuodJ8Pqoq'), thumb: '1YRlL3XI8rHw1FuPCZF0kiVxoT81KG-QD' }] },
    { id: 'p1-settling', icon: 'backpack', title: { en: 'Settling Into Primary 1', zh: '适应一年级生活' },
      sub: { en: 'Infographics for parents', zh: '给家长的图表' },
      body: { en: '', zh: '' }, rows: [],
      links: [
        { kind: 'pdf', label: { en: 'A Bright New Beginning', zh: '美好的新开始' }, url: f('1g4QXuhkrIBbpQxfDGhlXj0qc2rL20hxp'), thumb: '1g4QXuhkrIBbpQxfDGhlXj0qc2rL20hxp' },
        { kind: 'pdf', label: { en: 'Building Bright Foundations Together', zh: '携手打好基础' }, url: f('10r3tSZAe44_F7vpW9OI8j3_Uv33uxRBb'), thumb: '10r3tSZAe44_F7vpW9OI8j3_Uv33uxRBb' },
        { kind: 'pdf', label: { en: "Supporting your child's Primary 1 Journey", zh: '陪伴孩子走过一年级' }, url: f('1yyAI9HTBHbKaWtaJjUkqc6L5_YwmI4pw'), thumb: '1yyAI9HTBHbKaWtaJjUkqc6L5_YwmI4pw' }
      ] }
  ];
}
