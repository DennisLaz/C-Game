// C Quest · js/teacher-panel.js
// Teacher side: the panel itself, sign-in and the answers (CSV) export.
// Plain script 11 of 15. Scripts share one scope and are loaded by index.html in this order,
// so this file may rely on the files before it. See README.md.

let tpage = null, ltarget = null, busy = false;
// tpage: null = the teacher panel; otherwise the full page being shown ('add', 'slides', 'draft', 'materials', 'levels', 'lesson').
// ltarget: the lesson the 'lesson' page edits (null = a new lesson). busy: an AI run is in progress.

/* ============ teacher: views ============ */
async function teacher() {
  if (!db) return alert('The database is not configured.');
  const {data} = await db.auth.getSession();
  if (!data.session) return loginView();
  const role = data.session.user.app_metadata && data.session.user.app_metadata.role;
  if (role !== 'teacher') {
    alert('Teacher access only.');
    return;
  }
  myId = data.session.user.id;
  const mine = course.lessons.filter(l => l.owner === myId);
  if (draft && draft.lesson && mine.some(l => l.id === draft.lesson)) tcur = draft.lesson; // a draft in progress belongs to its lesson
  if (!mine.some(l => l.id === tcur)) tcur = mine[0] ? mine[0].id : null;
  if (tpage === 'draft' && !draft) tpage = null;
  if (tpage) return openPage();
  app.innerHTML = `<div class="topbar"><b style="font-size:1.15rem">Teacher tools</b>
      <div class="row" style="margin:0"><button id="out">Sign out</button><button id="back">Back to game</button></div></div>
    ${draft ? `<div class="card sect banner"><div class="sect-h"><b>Draft in progress: ${esc(draft.name)}</b><div class="row"><button class="p" id="resume">Resume</button><button class="danger" id="discard">Discard draft</button></div></div>
      <p class="mute" style="margin:0">Everything generated so far is saved. Resume to review or publish it.</p></div>` : ''}
    <div class="card sect"><div class="sect-h"><b>Lesson</b><span class="mute">the subject you are working on</span></div><div id="lessonbar"></div></div>
    <div class="card sect"><div class="sect-h"><b>Lectures</b>${tcur ? '<button class="p" id="addlec">+ Add lecture</button>' : ''}</div><div id="lecs"></div></div>
    <div class="card sect"><div class="sect-h"><b>Data &amp; testing</b><span class="mute">for your evaluation</span></div>
      <div class="row" style="margin:0"><button id="ans">Download answers (CSV)</button><button id="exp">Download backup (JSON)</button><button id="rst">Reset my test progress</button></div></div>`;
  $('#back').onclick = () => { target = null; map(); };
  $('#out').onclick = async () => { await db.auth.signOut(); map(); };
  if ($('#resume')) $('#resume').onclick = () => { tpage = 'draft'; teacher(); };
  if ($('#discard')) $('#discard').onclick = () => { if (confirm('Discard this draft and everything generated for it?')) { dropDraft(); teacher(); } };
  if ($('#addlec')) $('#addlec').onclick = () => {
    if (draft) return alert('Finish or discard the draft in progress first.');
    target = null; tpage = 'add'; teacher();
  };
  $('#ans').onclick = exportAnswers;
  $('#exp').onclick = () => dl('backup.json', JSON.stringify(course.lessons.filter(l => l.owner === myId), null, 1), 'application/json');
  $('#rst').onclick = () => {
    if (!confirm('Start as a new student? This resets your local progress across ALL lectures and assigns a fresh participant code (earlier data stays in the database).')) return;
    st.p = {}; st.xp = 0; st.streak = 0; st.last = ''; st.code = newCode(); save(); map();
  };
  lessonBar(); lecList();
}

// A full page for one task (adding a lecture, managing material, ...), with a way back to the panel.
function openPage() {
  const lec = target && realLectures().find(l => l.id === target), nm = lec ? ': ' + lec.name : '';
  const titles = {add: 'Add a lecture', slides: 'Add slides' + nm, draft: draft ? draft.name : 'Lecture', materials: 'Study material' + nm,
    levels: 'Levels & questions' + nm, lesson: ltarget ? 'Edit lesson' : 'New lesson'};
  app.innerHTML = `<div class="topbar"><button id="pback">← Teacher tools</button><b style="font-size:1.1rem">${esc(titles[tpage] || '')}</b></div><div class="card" id="work"></div>`;
  $('#pback').onclick = () => {
    if (busy) return alert('The AI is still working. Please wait until it finishes (progress is saved if it stops).');
    tpage = null; target = null; teacher();
  };
  if (tpage === 'draft') return draft.stage === 'review' ? renderReview() : renderOutline();
  if (tpage === 'add' || tpage === 'slides') return addForm();
  if (tpage === 'materials') return materialsAdmin(target);
  if (tpage === 'levels') return levelsAdmin(target);
  if (tpage === 'lesson') return lessonForm(ltarget ? lessonById(ltarget) : null);
  tpage = null; teacher();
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
 
