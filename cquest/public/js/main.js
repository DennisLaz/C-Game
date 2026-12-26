// C Quest · js/main.js
// Startup. Must load last.
// Plain script 15 of 15. Scripts share one scope and are loaded by index.html in this order,
// so this file may rely on the files before it. See README.md.

/* ============ start ============ */
(async () => {
  course = await loadCourse(); draft = loadDraft();
  $('#tbtn').onclick = teacher;
  $('#cbtn').onclick = profile; $('#cbtn').hidden = !db;
  map();
  await flush(); await syncDown();
  if (app.querySelector('.lvl')) map(); // refresh the level list if progress was loaded
})();
