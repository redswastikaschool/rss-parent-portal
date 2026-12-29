# Event day relief planner

A Google Apps Script web app for planning event day timetables and relief. It keeps its data in the Google Sheet it is attached to.

- `Code.gs`: server side: who may sign in, saving and loading, and what teachers can see.
- `Planner.html`: the planner, for admins and moderators signed in with their ICON email.
- `index.html`: staff sign-in page that sends admins and moderators to the planner. Add `?stay` to the address to see it without being sent on.
- `Teacher.html`: the page for teachers: timetables by teacher and by level (view-only), and a checklist each class can tick off. No sign-in. Ticks are kept in the Ticks sheet.

## Set up

1. Make a new Google Sheet and open **Extensions > Apps Script**.
2. Replace the contents of `Code.gs`, then add HTML files named `Planner` and `Teacher` and paste in the other two files.
3. **Deploy > New deployment > Web app**, twice, both with "Execute as: Me":
   - Planner link: access "Anyone within" your organisation.
   - Teacher link: access "Anyone".
4. Open the planner link with the account that owns the script, click **Load an Excel data file**, then add the other admins and moderators.
5. Click **Show to teachers** on each day that is ready.

## Keep out of this repository

This repository is public. Do not add the Excel data file, exported PDFs, staff names or emails, or the teacher link. The planner link in `index.html` is fine here because it needs an MOE sign-in. Anyone who has the teacher link can see staff timetables and who is away.
