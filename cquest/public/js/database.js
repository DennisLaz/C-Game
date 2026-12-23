// C Quest · js/database.js
// Loading the course from the database and syncing a student's progress and answers (local-first).
// Plain script 4 of 14. Scripts share one scope and are loaded by index.html in this order,
// so this file may rely on the files before it. See README.md.

const lessonById = id => (course.lessons || []).find(l => l.id === id);
async function loadCourse() {
  if (!db) return {lessons: [], error: 'The database is not configured.'};
  try {
    const all = Promise.all([
      db.from('lessons').select('*').order('position').order('created_at'),
      db.from('lectures').select('id,name,data,position,lesson_id').order('position').order('created_at'),
      db.from('materials').select('*').order('position').order('created_at')]);
    const [ls, lc, mt] = await Promise.race([all, sleep(10000).then(() => { throw new Error('timeout'); })]);
    const err = ls.error || lc.error; if (err) throw err;
    if (mt.error) console.warn('Study material unavailable:', mt.error.message); // lectures still load without it
    const mats = {}; (mt.data || []).forEach(m => (mats[m.lecture_id] = mats[m.lecture_id] || []).push(m));
    return {lessons: ls.data.map(l => ({...l, lectures: lc.data.filter(x => x.lesson_id === l.id)
      .map(r => ({id: r.id, name: r.name, position: r.position, levels: (r.data && r.data.levels) || [], materials: mats[r.id] || []}))}))};
  } catch (e) {
    console.warn('Could not load the course:', e.message || e);
    return {lessons: [], error: 'Could not load the lectures (' + (e.message || e) + '). Check your connection and refresh the page.'};
  }
}
const realLectures = () => (lessonById(tcur) || {lectures: []}).lectures; // teacher side: lectures of the lesson being edited
 

/* ============ database sync (local-first: the app works offline and catches up later) ============ */
let flushing = false;
async function flush() {
  if (!db || flushing || !st.queue.length) return;
  flushing = true;
  try {
    while (st.queue.length) {
      const {error} = await db.rpc('record_answer', st.queue[0]);
      if (error) throw error;
      st.queue.shift(); save();
    }
  } catch (e) { console.warn('Sync paused, will retry:', e.message || e); }
  flushing = false;
}
function applyRemote(d) { st.p = d.p || {}; st.xp = d.xp || 0; st.streak = d.streak || 0; st.last = d.last || ''; save(); }
async function syncDown() {
  if (!db || st.queue.length) return; // unsent answers are newer than the server
  try {
    const {data, error} = await db.rpc('load_student', {p_code: st.code});
    if (error) throw error;
    if (data) applyRemote(data); else await db.rpc('register_student', {p_code: st.code});
  } catch (e) { console.warn('Could not load progress:', e.message || e); }
}
window.addEventListener('online', flush);
 
