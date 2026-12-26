// C Quest · js/adaptive.js
// The adaptive core: mastery, level unlocking, question choice, grading and the Elo rating update.
// Plain script 6 of 15. Scripts share one scope and are loaded by index.html in this order,
// so this file may rely on the files before it. See README.md.

const P = id => st.p[id] || (st.p[id] = {r: CFG.START, n: 0, c: 0, seen: {}});
const mastery = id => clamp((P(id).r - CFG.START) / (CFG.MASTER - CFG.START), 0, 1); // 0% for a new student, 100% = mastered
const mastered = id => P(id).n >= CFG.MIN_N && P(id).r >= CFG.MASTER;
// Levels unlock in order WITHIN a lecture. Lectures are independent: all are open from the start.
const unlocked = (lec, i) => i === 0 || mastered(lec.levels[i - 1].id);
const liveStreak = () => (st.last === day(0) || st.last === day(-1)) ? st.streak : 0;

/* ============ adaptive core ============ */
// Pick the question whose difficulty is closest to just above the student's rating,
// preferring questions seen least often.
function pick(t, lastId) {
  const p = P(t.id), pool = t.qs.length > 1 ? t.qs.filter(q => q.id !== lastId) : t.qs,
    target = p.n ? p.r + 50 : CFG.DR[1]; // a brand-new student starts with an easy question
  return pool.map(q => ({q, s: (p.seen[q.id] || 0) * 1000 + Math.abs(CFG.DR[q.d] - target) + Math.random() * 30}))
             .sort((a, b) => a.s - b.s)[0].q;
}
const norm = s => String(s).toLowerCase().replace(/[\s,;]+/g, '');
const grade = (q, v) => q.type === 'mcq' ? v === q.answer : q.accept.some(a => norm(a) === norm(v));
 
// Elo update: rating of THIS level moves against the question's difficulty rating.
// Easy questions give almost nothing once the rating is above them, so grinding doesn't work.
function record(t, q, ok, ms, lec) {
  const p = P(t.id), D = CFG.DR[q.d], old = p.r;
  const E = 1 / (1 + 10 ** ((D - p.r) / 400));
  p.r += CFG.K * ((ok ? 1 : 0) - E);
  p.n++; if (ok) p.c++;
  p.seen[q.id] = (p.seen[q.id] || 0) + 1;
  if (ok) st.xp += CFG.XP[q.d];

st.stats = st.stats || {hardOk: 0, curRun: 0, bestRun: 0, bestRating: CFG.START};
if (ok) {
  if (q.d === 3) st.stats.hardOk++;
  st.stats.curRun++;
  if (st.stats.curRun > st.stats.bestRun) st.stats.bestRun = st.stats.curRun;
} else {
  st.stats.curRun = 0;
}
if (p.r > st.stats.bestRating) st.stats.bestRating = Math.round(p.r);

  if (st.last !== day(0)) { st.streak = st.last === day(-1) ? st.streak + 1 : 1; st.last = day(0); }
  save();
  if (db) st.queue.push({p_code: st.code, p_level: t.id, p_question: q.id, p_correct: ok, p_diff: q.d, p_ms: Math.round(ms),
    p_before: old, p_after: p.r, p_n: p.n, p_c: p.c, p_seen: p.seen, p_xp: st.xp, p_streak: st.streak, p_last: st.last, p_lesson: cur, p_lecture: lec ? lec.id : null});
  save(); flush();
  return Math.round(p.r - old);
}
 
