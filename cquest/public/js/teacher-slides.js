// C Quest · js/teacher-slides.js
// Teacher side: reading slide text in the browser, validating AI questions, building levels.
// Plain script 10 of 15. Scripts share one scope and are loaded by index.html in this order,
// so this file may rely on the files before it. See README.md.

/* ============ teacher: slide text, in the browser ============ */
async function readPdf(f) {
  if (!window.pdfjsLib) throw new Error('The PDF reader did not load (check your internet connection).');
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  const doc = await pdfjsLib.getDocument({data: await f.arrayBuffer()}).promise, out = [];
  for (let i = 1; i <= doc.numPages; i++) {
    say(`Reading slide ${i}/${doc.numPages}...`);
    const tc = await (await doc.getPage(i)).getTextContent();
    out.push(tc.items.map(x => x.str + (x.hasEOL ? '\n' : ' ')).join('').replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{2,}/g, '\n').trim());
  }
  return out;
}
// Text of slides from..to, capped so every AI request stays small.
function deck(slides, from, to, cap) {
  let s = '';
  for (let i = from; i <= to && i <= slides.length; i++) {
    const t = `[Slide ${i}]\n${slides[i - 1]}\n\n`;
    if ((s + t).length > cap) break;
    s += t;
  }
  return s;
}
 
// Validate AI questions; drop malformed and duplicate ones. Ids stay unique per level.
function clean(qs, lvl) {
  return (qs || []).map(q => {
    const n = normQ(q.prompt, q.code, (lessonById((draft && draft.lesson) || tcur) || {}).language);
    const base = {d: clamp(+q.difficulty || 2, 1, 3), prompt: n.prompt, code: n.code, why: q.explanation || ''};
    if (q.type === 'mcq' && Array.isArray(q.options) && q.options.length >= 2 && Number.isInteger(q.answer) && q.options[q.answer] != null)
      return {...base, type: 'mcq', options: q.options.map(String), answer: q.answer};
    if (q.type === 'gap' && Array.isArray(q.answer) && q.answer.length)
      return {...base, type: 'gap', accept: q.answer.map(String)};
    return null;
  }).filter(q => q && q.prompt && !lvl.qs.some(x => x.prompt === q.prompt)).map(q => ({id: `${lvl.id}g${++lvl.nq}`, ...q}));
}
const newLevel = (name, summary, from, to) => ({id: `${draft.id}.${Math.random().toString(36).slice(2, 8)}`, name, summary, from, to, qs: [], nq: 0});
// Use the AI's slide ranges if they are valid; otherwise split the slides evenly.
function fixLevels(topics, N) {
  const L = (topics || []).slice(0, 5).map(t => newLevel(t.name, t.summary || '', t.from, t.to));
  if (L.some(l => l.from < 1 || l.to < l.from || l.to > N)) {
    const sz = Math.ceil(N / L.length);
    L.forEach((l, i) => { l.from = i * sz + 1; l.to = Math.min(N, (i + 1) * sz); });
  }
  return L;
}
 
