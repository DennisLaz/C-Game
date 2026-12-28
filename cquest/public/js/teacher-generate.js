// C Quest · js/teacher-generate.js
// Teacher side: saving lectures and the pipeline slides -> outline -> questions -> review -> publish.
// Plain script 14 of 15. Scripts share one scope and are loaded by index.html in this order,
// so this file may rely on the files before it. See README.md.

// Save one lecture (create or update) in the database; it belongs to a lesson.
async function saveLecture(lec) {
  const pos = lec.position ?? realLectures().find(x => x.id === lec.id)?.position ?? realLectures().length;
  const {error} = await db.from('lectures').upsert({id: lec.id, name: lec.name, data: {levels: lec.levels}, position: pos, lesson_id: lec.lesson || tcur});
  if (error) return error.message;
  course = await loadCourse();
  return null;
}
 
// A lecture with no levels yet; slides can be added to it later with its "Add slides" button.
async function createBlank() {
  const name = $('#ln').value.trim();
  if (!name) return say('Give the lecture a name.');
  const err = await saveLecture({id: 'l' + Date.now().toString(36), name, levels: [], lesson: tcur});
  if (err) return say('Could not create the lecture: ' + err);
  tpage = null; teacher();
}
 
// The form for a new lecture (name + slides) or, when `target` is set, for adding slides to an existing lecture.
function addForm() {
  const base = target && realLectures().find(l => l.id === target);
  if (target && !base) { target = null; tpage = null; return teacher(); }
  $('#work').innerHTML = (base
      ? '<p class="mute">The slides are analysed and the new levels are added after the levels this lecture already has.</p>'
      : '<p class="mute">Give the lecture a name, then upload its slides as a PDF. Or create it empty now and add slides later.</p><input type="text" id="ln" placeholder="Lecture name, e.g. Loops"><br><br>') +
    `<input type="file" id="pdf" accept="application/pdf">
    <div class="row"><button class="p" id="go">Analyse slides</button>${base ? '' : '<button id="blank">Create blank lecture (no slides yet)</button>'}<button id="cancel">Cancel</button></div>
    <p id="msg" class="mute"></p>`;
  $('#go').onclick = startLecture;
  if ($('#blank')) $('#blank').onclick = createBlank;
  $('#cancel').onclick = () => { tpage = null; target = null; teacher(); };
}
 
// Step 1: read the slides in the browser and ask the AI for a proposed outline (one small request).
async function startLecture() {
  const base = target && realLectures().find(l => l.id === target);
  if (target && !base) { target = null; tpage = null; return teacher(); }
  const name = base ? base.name : $('#ln').value.trim(), f = $('#pdf').files[0];
  if (!name) return say('Give the lecture a name.');
  if (!f) return say('Choose a PDF first.');
  $('#go').disabled = true; busy = true;
  try {
    const slides = await readPdf(f);
    if (slides.join('').length < 200) throw new Error('No readable text found in this PDF (scanned slides are not supported yet).');
    say('Proposing levels...');
    const n = slides.length, per = clamp(Math.floor(15000 / n), 120, 400);
    const {topics} = await call({action: 'outline', lecture: name, total: n,
      text: slides.map((t, i) => `[Slide ${i + 1}] ${t.slice(0, per)}`).join('\n').slice(0, 16000)});
    draft = {id: base ? base.id : 'l' + Date.now().toString(36), name, existing: !!base, lesson: tcur, slides, levels: [], stage: 'outline'}; target = null; tpage = 'draft';
    draft.levels = fixLevels(topics, n);
    saveDraft(); renderOutline();
  } catch (e) { say('Error: ' + e.message); if ($('#go')) $('#go').disabled = false; } finally { busy = false; }
}
 
// Step 2: the teacher edits the outline before a single question is generated.
function readOutline() {
  const N = draft.slides.length;
  $('#work').querySelectorAll('.rv').forEach((r, i) => {
    const l = draft.levels[i], from = clamp(+r.querySelector('.fr').value || 1, 1, N), to = clamp(+r.querySelector('.to').value || N, from, N);
    if (from !== l.from || to !== l.to) l.summary = ''; // a stale summary would mislead the AI
    l.name = r.querySelector('.nm').value.trim() || l.name; l.from = from; l.to = to;
  });
}
function renderOutline() {
  const N = draft.slides.length, need = draft.levels.reduce((n, l) => n + Math.ceil(Math.max(0, CFG.PER_LEVEL - l.qs.length) / CFG.BATCH), 0);
  const started = draft.levels.some(l => l.qs.length);
  $('#work').innerHTML = `<b>${esc(draft.name)}</b> <span class="mute">${N} slides</span>
    <p class="mute">Review the proposed levels. Rename them, adjust which slides each one is based on, delete a level or add your own (1 to 5 levels). No questions are generated until you press the button below.</p>` +
    draft.levels.map(l => `<div class="rv"><input type="text" class="nm" value="${esc(l.name)}"><span class="mute">slides</span><input type="number" class="fr" min="1" max="${N}" value="${l.from}"><span class="mute">to</span><input type="number" class="to" min="1" max="${N}" value="${l.to}"><span class="mute">${l.qs.length} Qs</span><button class="del">Delete</button></div>`).join('') +
    `<div class="row"><button id="add" ${draft.levels.length >= 5 ? 'disabled' : ''}>+ Add level</button></div>
    <div class="row"><button class="p" id="gen" ${draft.levels.length ? '' : 'disabled'}>${started ? 'Continue generating' : 'Generate questions'}</button>${started ? '<button id="rev">Go to review</button>' : ''}<button id="disc">Discard draft</button></div>
    <p class="mute">About ${need} AI requests (${CFG.BATCH} questions each).</p><p id="msg" class="mute"></p>`;
  $('#work').querySelectorAll('.del').forEach((b, i) => b.onclick = () => { readOutline(); if (draft.levels.length > 1) draft.levels.splice(i, 1); saveDraft(); renderOutline(); });
  $('#add').onclick = () => { readOutline(); draft.levels.push(newLevel('New level', '', 1, N)); saveDraft(); renderOutline(); };
  $('#gen').onclick = generate;
  $('#disc').onclick = () => { dropDraft(); tpage = null; teacher(); };
  if ($('#rev')) $('#rev').onclick = () => { readOutline(); draft.stage = 'review'; saveDraft(); renderReview(); };
}
 
// Helper: normalize a prompt so slight wording/number tweaks still match
function normPrompt(s) {
  return (s || '')
    .toLowerCase()
    .replace(/\b\d+(\.\d+)?\b/g, '#')
    .replace(/[^a-z#\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Helper: reject exact and near-duplicate questions (>70% word overlap)
function isNearDup(prompt, existingPrompts) {
  const n = normPrompt(prompt);
  if (!n) return true;
  const words = new Set(n.split(' ').filter(w => w.length > 1));
  for (const prev of existingPrompts) {
    const p = normPrompt(prev);
    if (n === p) return true;
    const pWords = new Set(p.split(' ').filter(w => w.length > 1));
    if (!words.size || !pWords.size) continue;
    let shared = 0;
    for (const w of words) if (pWords.has(w)) shared++;
    const overlap = shared / Math.min(words.size, pWords.size);
    if (overlap >= 0.7) return true;
  }
  return false;
}

// Step 3: generate in small batches. Only missing questions are requested, so after any failure
// pressing the button again simply continues; everything generated so far is already saved.
async function generate() {
  readOutline(); saveDraft(); busy = true;
  $('#work').innerHTML = `<b>Generating questions for "${esc(draft.name)}"</b><p id="msg" class="mute"></p>`;
  try {
    for (const [i, l] of draft.levels.entries()) {
      for (let b = 0; l.qs.length < CFG.PER_LEVEL && b < CFG.PER_LEVEL; b++) {
        say(`Level ${i + 1}/${draft.levels.length} "${l.name}": ${l.qs.length}/${CFG.PER_LEVEL} questions...`);
        const existingPrompts = l.qs.map(q => q.prompt);
        const {questions} = await call({
          action: 'questions',
          lecture: draft.name,
          topic: l.name,
          scope: l.summary,
          count: Math.min(CFG.BATCH, CFG.PER_LEVEL - l.qs.length),
          avoid: existingPrompts,
          text: deck(draft.slides, l.from, l.to, 12000)
        });
        const freshQs = clean(questions, l).filter(q => {
          if (isNearDup(q.prompt, existingPrompts)) return false;
          existingPrompts.push(q.prompt); // also catch duplicates within the same batch
          return true;
        });
        l.qs.push(...freshQs);
        saveDraft();
      }
      if (!l.qs.length) throw new Error(`No usable questions came back for "${l.name}".`);
    }
    draft.stage = 'review'; saveDraft(); renderReview();
  } catch (e) {
    renderOutline(); say('Stopped: ' + e.message + ' Your progress is saved. Press "Continue generating" to carry on.');
  } finally { busy = false; }
}
 
// One question as a collapsible block with the answer marked (used when reviewing and when managing levels).
function questionDetails(q, lang) {
  const n = normQ(q.prompt, q.code, lang);
  return `<details><summary>[${q.type}, ${['', 'easy', 'medium', 'hard'][q.d]}] ${esc(n.prompt)}</summary>${n.code ? `<pre>${esc(n.code)}</pre>` : ''}
    ${q.type === 'mcq' ? q.options.map((o, i) => `<div>${i === q.answer ? '✅' : '▫️'} ${rich(o)}</div>`).join('') : `<div>✅ ${q.accept.map(esc).join(' / ')}</div>`}
    <div class="mute">${rich(q.why)}</div></details>`;
}

// Step 4: the teacher checks every question, then publishes the lecture.
function renderReview() {
  const LANG = (lessonById(draft.lesson || tcur) || {}).language;
  $('#work').innerHTML = `<b>Review: ${esc(draft.name)}</b><p class="mute">Open a question to check the answer. Remove anything wrong or unclear, then publish.</p>` +
    draft.levels.map((l, li) => `<h4>${li + 1}. ${esc(l.name)} (${l.qs.length} questions)</h4>` + l.qs.map((q, qi) => `<div class="rv"><button data-l="${li}" data-q="${qi}">Remove</button>${questionDetails(q, LANG)}</div>`).join('')).join('') +
    `<div class="row"><button class="p" id="pub">Publish lecture</button><button id="bk">Back to outline</button><button id="disc">Discard draft</button></div><p id="msg" class="mute"></p>`;
  $('#work').querySelectorAll('[data-l]').forEach(b => b.onclick = () => { draft.levels[+b.dataset.l].qs.splice(+b.dataset.q, 1); saveDraft(); renderReview(); });
  $('#bk').onclick = () => { draft.stage = 'outline'; saveDraft(); renderOutline(); };
  $('#disc').onclick = () => { dropDraft(); tpage = null; teacher(); };
  $('#pub').onclick = async () => {
    const empty = draft.levels.find(l => !l.qs.length);
    if (empty) return say(`"${empty.name}" has no questions. Go back to the outline to generate more.`);
    const added = draft.levels.map(({id, name, summary, qs}) => ({id, name, summary, qs}));
    const ex = draft.existing ? realLectures().find(l => l.id === draft.id) : null;
    const err = await saveLecture({id: draft.id, name: draft.name, levels: [...(ex ? ex.levels : []), ...added], lesson: draft.lesson || tcur});
    if (err) return say('Could not publish: ' + err);
    dropDraft(); tpage = null; teacher();
  };
}
 
