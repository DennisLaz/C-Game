// C Quest · js/state.js
// Shared state (progress, open lesson, draft) and the database client.
// Plain script 4 of 15. Scripts share one scope and are loaded by index.html in this order,
// so this file may rely on the files before it. See README.md.

/* ============ state ============ */
// course = { lessons: [ { id, name, language, notes, owner, lectures: [ { id, name, levels: [ { id, name, summary, qs } ], materials: [...] } ] } ] }
function fresh() {
  return {
    p: {}, xp: 0, streak: 0, last: '', course: null, code: newCode(), queue: [],
    stats: {hardOk: 0, curRun: 0, bestRun: 0, bestRating: CFG.START},
    claimed: {} // e.g. { "hard:1": true, "sharp:2": true }
  };
}
function load() {
  let s; try { s = JSON.parse(localStorage.getItem(CFG.KEY)); } catch {}
  s = s || fresh();
  s.code = s.code || newCode();
  s.queue = s.queue || [];
  s.stats = s.stats || {hardOk: 0, curRun: 0, bestRun: 0, bestRating: CFG.START};
  s.claimed = s.claimed || {};
  return s;
}
let st = load(), course = null, draft = null, target = null, cur = null, curLec = null, tcur = null, myId = null; // cur = lesson a student has open, tcur = lesson the teacher is editing, myId = signed-in teacher; // target = id of an existing lecture that slides are being added to
const db = CFG.SUPABASE_URL && window.supabase ? supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_KEY) : null;
const save = () => { try { localStorage.setItem(CFG.KEY, JSON.stringify(st)); } catch {} };
const loadDraft = () => { try { return JSON.parse(localStorage.getItem(CFG.DRAFT)); } catch { return null; } };
const saveDraft = () => { try { localStorage.setItem(CFG.DRAFT, JSON.stringify(draft)); } catch { say('Could not save the draft (browser storage full?).'); } };
const dropDraft = () => { draft = null; try { localStorage.removeItem(CFG.DRAFT); } catch {} };
 
