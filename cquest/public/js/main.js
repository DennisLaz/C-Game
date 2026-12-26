// C Quest · js/main.js
// Startup. Must load last.
// Plain script 15 of 15. Scripts share one scope and are loaded by index.html in this order,
// so this file may rely on the files before it. See README.md.

/* ============ start ============ */
(async () => {
  course = await loadCourse(); draft = loadDraft();
  $('#tbtn').onclick = teacher;
  $('#cbtn').textContent = 'Account';
  $('#cbtn').onclick = profile; $('#cbtn').hidden = !db;
  const {data} = db ? await db.auth.getSession() : {data: {}};
  if (db && !data.session) { profile(); return; }
  const code = data.session && data.session.user.user_metadata && data.session.user.user_metadata.student_code;
  if (code && st.code !== code) { st.code = code; save(); }
  map();
  await flush(); await syncDown();
  if (app.querySelector('.lvl')) map();
})();/* ============ start ============ */
(async () => {
  course = await loadCourse(); draft = loadDraft();
  $('#tbtn').onclick = teacher;
  $('#cbtn').textContent = 'Account';
  $('#cbtn').onclick = profile; $('#cbtn').hidden = !db;
  const {data} = db ? await db.auth.getSession() : {data: {}};
  if (db && !data.session) { profile(); return; }
  const code = data.session && data.session.user.user_metadata && data.session.user.user_metadata.student_code;
  if (code && st.code !== code) { st.code = code; save(); }
  map();
  await flush(); await syncDown();
  if (app.querySelector('.lvl')) map();
})();