// C Quest · js/teacher-panel.js
// Teacher side: the panel itself, sign-in and the answers (CSV) export.
// Plain script 11 of 15. Scripts share one scope and are loaded by index.html in this order,
// so this file may rely on the files before it. See README.md.

/* ============ teacher: views ============ */
async function teacher() {
  if (!db) return alert('The database is not configured.');
  const {data} = await db.auth.getSession();
  if (!data.session) return loginView();
  myId = data.session.user.id;
  const mine = course.lessons.filter(l => l.owner === myId);
  if (draft && draft.lesson && mine.some(l => l.id === draft.lesson)) tcur = draft.lesson; // a draft in progress belongs to its lesson
  if (!mine.some(l => l.id === tcur)) tcur = mine[0] ? mine[0].id : null;
  app.innerHTML = `<div class="card">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:.5rem;flex-wrap:wrap;margin-bottom:.75rem">
      <b>Teacher tools</b>
      <div class="row" style="margin:0">
        <button id="rst">Reset all progress</button>
        <button id="out">Sign out</button>
        <button id="back">Back to game</button>
      </div>
    </div>
    <div id="lessonbar"></div>
    <div id="lecs"></div>
    <hr style="border:0;border-top:1px solid var(--line);margin:1rem 0">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:.5rem;flex-wrap:wrap">
      <span class="mute"><b>Thesis data &amp; backup</b></span>
      <div class="row" style="margin:0">
        <button id="ans">Download answers (CSV)</button>
        <button id="exp">Download backup (JSON)</button>
      </div>
    </div>
  </div>
  <div class="card" id="work"></div>`;
  $('#back').onclick = () => { target = null; map(); };
  $('#rst').onclick = () => {
    if (!confirm('Start as a new student? This resets your local progress across ALL lectures and assigns a fresh participant code (earlier data stays in the database).')) return;
    st.p = {}; st.xp = 0; st.streak = 0; st.last = ''; st.code = newCode(); save(); map();
  };
  $('#out').onclick = async () => { await db.auth.signOut(); map(); };
  $('#ans').onclick = exportAnswers;
  $('#exp').onclick = () => dl('backup.json', JSON.stringify(course.lessons.filter(l => l.owner === myId), null, 1), 'application/json');
  lessonBar(); lecList(); work();
}

function loginView() {
  app.innerHTML = `<div class="card"><b>Teacher sign-in</b><br><br><input type="text" id="em" placeholder="Email" autocomplete="username"><br><br>
    <input type="password" id="pw" placeholder="Password" autocomplete="current-password">
    <div class="row"><button class="p" id="si">Sign in</button><button id="back">Back to game</button></div><p id="msg" class="mute"></p></div>`;
  $('#back').onclick = map;
  const go = async () => {
    const {error} = await db.auth.signInWithPassword({email: $('#em').value.trim(), password: $('#pw').value});
    if (error) return say(error.message);
    teacher();
  };
  $('#si').onclick = go; $('#pw').onkeydown = e => { if (e.key === 'Enter') go(); };
}
 
// All recorded answers as a CSV file (the raw data for the evaluation).
async function exportAnswers() {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const {data, error} = await db.from('answers').select('*').order('id').range(from, from + 999);
    if (error) return alert('Export failed: ' + error.message);
    rows.push(...data); if (data.length < 1000) break;
  }
  if (!rows.length) return alert('No answers recorded yet.');
  const cols = Object.keys(rows[0]);
  dl('answers.csv', [cols.join(','), ...rows.map(r => cols.map(c => JSON.stringify(r[c] ?? '')).join(','))].join('\n'), 'text/csv');
}
 
