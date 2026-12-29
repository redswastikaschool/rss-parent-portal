/**
 * RSS Parent Portal – STAFF project
 * Serves the editing dashboard. Each staff member signs in with their own Google account;
 * this project only learns their email address and passes it, as a Google-signed token,
 * to the Data project, which decides what they may do.
 *
 * Deploy as a web app:  Execute as: User accessing the web app
 *                       Who has access: Anyone with a Google account (or: anyone in your school domain)
 */

// Paste the web app link of the DATA project here (it ends in /exec), then save and deploy.
const DATA_URL = '';

function doGet() {
  let seed = '';
  if (DATA_URL) {
    try { const r = UrlFetchApp.fetch(DATA_URL + '?json=1', { muteHttpExceptions: true }); if (r.getResponseCode() === 200) seed = r.getContentText(); } catch (e) {}
  }
  if (!seed || seed === '{}') {
    try { seed = UrlFetchApp.fetch('https://redswastikaschool.github.io/rss-parent-portal/content.json', { muteHttpExceptions: true }).getContentText(); } catch (e) { seed = '{}'; }
  }
  const html = HtmlService.createHtmlOutputFromFile('Page').getContent()
    .replace('__SEED__', () => seed.replace(/</g, '\\u003c'));
  return HtmlService.createHtmlOutput(html)
    .setTitle('RSS Parent Portal – Staff')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/** Called from the dashboard with google.script.run. Runs as the signed-in staff member. */
function api(op, path, data) {
  const active = Session.getActiveUser().getEmail();
  const effective = Session.getEffectiveUser().getEmail();
  if (!active || active.toLowerCase() !== effective.toLowerCase()) return JSON.stringify({ error: 'signin' });
  if (!DATA_URL) return JSON.stringify({ error: 'nodata' });
  const res = UrlFetchApp.fetch(DATA_URL, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify({ token: ScriptApp.getIdentityToken(), op: op, path: path, data: data }),
    muteHttpExceptions: true,
    followRedirects: true
  });
  const text = res.getContentText();
  if (res.getResponseCode() !== 200 || text.charAt(0) !== '{') return JSON.stringify({ error: 'failed', message: 'The data link did not answer (' + res.getResponseCode() + '). Check DATA_URL and that the Data project is deployed for Anyone.' });
  return text;
}
