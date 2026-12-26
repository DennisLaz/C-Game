// C Quest · js/teacher-lectures.js
// Teacher side: the lecture list (drag to reorder, add slides, reset, delete) and study-material management.
// Plain script 13 of 15. Scripts share one scope and are loaded by index.html in this order,
// so this file may rely on the files before it. See README.md.

// Attach files, videos and links to a lecture.
function materialsAdmin(id) {
  const lec = realLectures().find(l => l.id === id);
  if (!lec) { tpage = null; return teacher(); }
  const refresh = async () => { course = await loadCourse(); materialsAdmin(id); };
  $('#work').innerHTML = `<p class="mute">Students can open this before and while answering. Upload files up to 25 MB. For videos, paste a YouTube or Vimeo link. For anything bigger, add a link (for example Google Drive: set sharing to "Anyone with the link can view", otherwise students cannot open it).</p>` +
    (lec.materials.length ? lec.materials.map((m, i) => `<div class="rv"><button data-x="${i}">Remove</button><span class="grow">${icon(m)} ${esc(m.title)} <span class="mute">${m.kind === 'file' ? Math.round((m.size || 0) / 1024) + ' KB' : esc(m.url)}</span></span></div>`).join('') : '<p class="mute">Nothing attached yet.</p>') + `
    <hr style="border:0;border-top:1px solid var(--line);margin:1rem 0">
    <b>Upload a file</b> <span class="mute">(PDF, code, documents...)</span><br><br>
    <input type="text" id="mt" placeholder="Title (optional)"><br><br><input type="file" id="mf">
    <div class="row"><button class="p" id="mup">Upload</button></div>
    <hr style="border:0;border-top:1px solid var(--line);margin:1rem 0">
    <b>Add a link</b><br><br>
    <select id="mk"><option value="video">Video (YouTube or Vimeo)</option><option value="link">Other link (Google Drive, website...)</option></select><br><br>
    <input type="text" id="mlt" placeholder="Title"><br><br><input type="text" id="mu" placeholder="https://...">
    <div class="row"><button class="p" id="mlink">Add link</button><button id="mdone">Done</button></div><p id="msg" class="mute"></p>`;
  $('#mdone').onclick = () => { tpage = null; target = null; teacher(); };
  $('#work').querySelectorAll('[data-x]').forEach(b => b.onclick = async () => {
    const m = lec.materials[+b.dataset.x];
    if (!confirm(`Remove "${m.title}"?`)) return;
    if (m.kind === 'file') await db.storage.from('materials').remove([m.path]);
    const {error} = await db.from('materials').delete().eq('id', m.id);
    if (error) return say('Could not remove: ' + error.message);
    refresh();
  });
  $('#mup').onclick = async () => {
    const f = $('#mf').files[0];
    if (!f) return say('Choose a file first.');
    if (f.size > 25 * 1024 * 1024) return say('That file is larger than 25 MB. Upload it elsewhere (for example Google Drive) and add a link.');
    $('#mup').disabled = true; say('Uploading...');
    const path = `${tcur}/${lec.id}/${Math.random().toString(36).slice(2, 8)}-${f.name.replace(/[^\w.\-]+/g, '_')}`;
    const up = await db.storage.from('materials').upload(path, f, {contentType: f.type || 'application/octet-stream'});
    if (up.error) { $('#mup').disabled = false; return say('Upload failed: ' + up.error.message); }
    const {error} = await db.from('materials').insert({lecture_id: lec.id, kind: 'file', title: $('#mt').value.trim() || f.name, path, mime: f.type || null, size: f.size, position: lec.materials.length});
    if (error) { await db.storage.from('materials').remove([path]); $('#mup').disabled = false; return say('Could not save: ' + error.message); }
    refresh();
  };
  $('#mlink').onclick = async () => {
    const url = $('#mu').value.trim();
    if (!/^https?:\/\//i.test(url)) return say('The address must start with http:// or https://');
    const {error} = await db.from('materials').insert({lecture_id: lec.id, kind: $('#mk').value, title: $('#mlt').value.trim() || url, url, position: lec.materials.length});
    if (error) return say('Could not save: ' + error.message);
    refresh();
  };
}

// The "•••" menus on the lecture rows close when you click anywhere else or press Escape.
function closeMenus() { document.querySelectorAll('.menu.open').forEach(m => m.classList.remove('open')); }
document.addEventListener('click', closeMenus);
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMenus(); });

function lecList() {
  const L = realLectures();
  $('#lecs').innerHTML = !tcur ? '' : L.length ? L.map((l, idx) => `<div class="lec-row" data-idx="${idx}" data-id="${esc(l.id)}" style="border:1px solid var(--line);border-radius:8px;padding:.65rem .85rem;margin:.5rem 0;display:flex;gap:.6rem;align-items:center;flex-wrap:wrap;background:var(--bg);transition:border-color .15s">
    <span class="grip" title="Drag to reorder" style="cursor:grab;color:var(--mute);font-weight:700;user-select:none;padding:0 .25rem;font-size:1.1rem">⋮⋮</span>
    <span class="grow"><b>${esc(l.name)}</b> <span class="mute">· ${l.levels.length} levels, ${l.levels.reduce((n, x) => n + x.qs.length, 0)} questions, ${l.materials.length} materials</span></span>
    <span class="menu-wrap"><button class="kebab" title="Actions" aria-label="Lecture actions">•••</button>
      <div class="menu">
        <button data-m="${esc(l.id)}">📚 Study material</button>
        <button data-lv="${esc(l.id)}">🧩 Levels &amp; questions</button>
        <button data-a="${esc(l.id)}">➕ Add slides</button>
        <hr>
        <button data-r="${esc(l.id)}">↺ Reset my test progress</button>
        <button class="danger" data-d="${esc(l.id)}">🗑 Delete lecture</button>
      </div>
    </span>
  </div>`).join('')
    : `<p class="mute">No lectures in this lesson yet. Click "+ Add lecture" above. Students see nothing from this lesson until it has one.</p>`;

  // Drag-and-drop queue reordering via the ⋮⋮ handle
  let dragFrom = null;
  $('#lecs').querySelectorAll('.lec-row').forEach(row => {
    const grip = row.querySelector('.grip');
    grip.onmousedown = () => { row.draggable = true; };
    grip.onmouseup = () => { row.draggable = false; };
    row.ondragstart = e => {
      dragFrom = +row.dataset.idx;
      row.style.opacity = '0.5';
      e.dataTransfer.effectAllowed = 'move';
    };
    row.ondragend = () => {
      row.draggable = false;
      row.style.opacity = '1';
      $('#lecs').querySelectorAll('.lec-row').forEach(r => r.style.borderColor = 'var(--line)');
    };
    row.ondragover = e => {
      e.preventDefault();
      if (dragFrom !== null && +row.dataset.idx !== dragFrom) row.style.borderColor = 'var(--acc)';
    };
    row.ondragleave = () => { row.style.borderColor = 'var(--line)'; };
    row.ondrop = async e => {
      e.preventDefault();
      const dragTo = +row.dataset.idx;
      if (dragFrom === null || dragFrom === dragTo) return;
      const reordered = [...realLectures()];
      const [moved] = reordered.splice(dragFrom, 1);
      reordered.splice(dragTo, 0, moved);
      reordered.forEach((l, i) => l.position = i);
      lessonById(tcur).lectures = reordered;
      lecList();
      const results = await Promise.all(reordered.map((l, i) => db.from('lectures').update({position: i}).eq('id', l.id)));
      const err = results.find(r => r.error)?.error;
      if (err) alert('Could not save new order: ' + err.message);
    };
  });

  $('#lecs').querySelectorAll('.kebab').forEach(k => k.onclick = e => {
    e.stopPropagation();
    const menu = k.nextElementSibling, wasOpen = menu.classList.contains('open');
    closeMenus(); if (!wasOpen) menu.classList.add('open');
  });
  $('#lecs').querySelectorAll('[data-m]').forEach(b => b.onclick = () => { target = b.dataset.m; tpage = 'materials'; teacher(); });
  $('#lecs').querySelectorAll('[data-lv]').forEach(b => b.onclick = () => { target = b.dataset.lv; tpage = 'levels'; teacher(); });
  $('#lecs').querySelectorAll('[data-a]').forEach(b => b.onclick = () => {
    if (draft) return alert('Finish or discard the draft in progress first.');
    target = b.dataset.a; tpage = 'slides'; teacher();
  });
  $('#lecs').querySelectorAll('[data-r]').forEach(b => b.onclick = () => {
    const lec = realLectures().find(l => l.id === b.dataset.r);
    if (!lec || !confirm(`Reset your local test progress for "${lec.name}" only?`)) return;
    lec.levels.forEach(lvl => delete st.p[lvl.id]);
    save(); alert(`Progress reset for "${lec.name}".`);
  });
  $('#lecs').querySelectorAll('[data-d]').forEach(b => b.onclick = async () => {
    const lec = realLectures().find(l => l.id === b.dataset.d);
    if (!lec || !confirm('Delete this lecture with its levels and study material? Students lose them.')) return;
    await purgeFiles([lec]);
    const {error} = await db.from('lectures').delete().eq('id', lec.id);
    if (error) return alert('Could not delete: ' + error.message);
    if (target === lec.id) target = null;
    course = await loadCourse(); lecList();
  });
}
 

// Look at and remove the levels and questions of a lecture. The lecture itself and its study material stay untouched.
function levelsAdmin(id) {
  const lec = realLectures().find(l => l.id === id);
  if (!lec) { tpage = null; return teacher(); }
  const LANG = (lessonById(tcur) || {}).language, total = lec.levels.reduce((n, l) => n + l.qs.length, 0);
  $('#work').innerHTML = `<p class="mute">${lec.levels.length} levels, ${total} questions. Removing levels or questions leaves the lecture and its study material as they are. A level whose last question is removed disappears too. Students' progress on a removed level is simply no longer used.</p>` +
    (lec.levels.length ? lec.levels.map((l, li) => `<div class="sub"><div class="sect-h"><b>${li + 1}. ${esc(l.name)}</b><span class="mute">${l.qs.length} questions</span><button class="danger" data-dl="${li}">Delete level</button></div>` +
      l.qs.map((q, qi) => `<div class="rv"><button data-eq="${li}.${qi}">Edit</button><button data-dq="${li}.${qi}">Remove</button>${questionDetails(q, LANG)}</div>`).join('') + '</div>').join('') +
      `<div class="row"><button class="danger" id="delall">Delete ALL levels &amp; questions</button></div>`
      : '<p class="mute">This lecture has no levels. Use "Add slides" in its menu to create some.</p>') +
    `<div class="row"><button id="ldone">Done</button></div><p id="msg" class="mute"></p>`;
  $('#ldone').onclick = () => { tpage = null; target = null; teacher(); };
  $('#work').querySelectorAll('[data-dl]').forEach(b => b.onclick = () => removeLevel(id, +b.dataset.dl));
  $('#work').querySelectorAll('[data-eq]').forEach(b => b.onclick = () => {
    const [li, qi] = b.dataset.eq.split('.').map(Number);
    editQuestion(id, li, qi);
  });
  $('#work').querySelectorAll('[data-dq]').forEach(b => b.onclick = () => { const [li, qi] = b.dataset.dq.split('.').map(Number); removeQuestion(id, li, qi); });
  if ($('#delall')) $('#delall').onclick = () => removeAllLevels(id);
}

async function saveLevels(id, levels) {
  const lec = realLectures().find(l => l.id === id);
  const err = await saveLecture({id, name: lec.name, levels, lesson: tcur, position: lec.position});
  if (err) return say('Could not save: ' + err);
  levelsAdmin(id);
}
function removeLevel(id, li) {
  const lec = realLectures().find(l => l.id === id), lv = lec.levels[li];
  if (!confirm(`Delete the level "${lv.name}" and its ${lv.qs.length} questions?`)) return;
  return saveLevels(id, lec.levels.filter((_, i) => i !== li));
}
function removeQuestion(id, li, qi) {
  const lec = realLectures().find(l => l.id === id);
  const levels = lec.levels.map((l, i) => i !== li ? l : {...l, qs: l.qs.filter((_, j) => j !== qi)}).filter(l => l.qs.length);
  return saveLevels(id, levels);
}
function removeAllLevels(id) {
  const lec = realLectures().find(l => l.id === id);
  if (!confirm(`Delete ALL ${lec.levels.length} levels and their questions from "${lec.name}"? The lecture and its study material stay.`)) return;
  return saveLevels(id, []);
}

function editQuestion(id, li, qi) {
  const lec = realLectures().find(l => l.id === id), q = lec.levels[li].qs[qi];
  $('#work').innerHTML = `<b>Edit question</b><br><br>
    <label class="mute">Prompt</label><textarea id="ep" rows="3" style="width:100%">${esc(q.prompt)}</textarea><br><br>
    <label class="mute">Code (optional)</label><textarea id="ec" rows="4" style="width:100%;font-family:monospace">${esc(q.code || '')}</textarea><br><br>
    ${q.type === 'mcq'
      ? `<label class="mute">Options (one per line)</label><textarea id="eo" rows="4" style="width:100%">${esc(q.options.join('\n'))}</textarea><br><br>
         <label class="mute">Correct option index (0 = first)</label><br><input type="number" id="ea" min="0" value="${q.answer}">`
      : `<label class="mute">Accepted answers (one per line)</label><textarea id="ea" rows="3" style="width:100%">${esc(q.accept.join('\n'))}</textarea>`}
    <br><br><label class="mute">Explanation</label><textarea id="ew" rows="2" style="width:100%">${esc(q.why || '')}</textarea>
    <div class="row"><button class="p" id="esave">Save question</button><button id="ecancel">Cancel</button></div><p id="msg" class="mute"></p>`;
  $('#ecancel').onclick = () => levelsAdmin(id);
  $('#esave').onclick = () => {
    const upd = {
      ...q,
      prompt: $('#ep').value.trim(),
      code: $('#ec').value,
      why: $('#ew').value.trim()
    };
    if (q.type === 'mcq') {
      const opts = $('#eo').value.split('\n').map(x => x.trim()).filter(Boolean);
      const ans = +$('#ea').value;
      if (opts.length < 2 || ans < 0 || ans >= opts.length) return say('Invalid options or correct index.');
      upd.options = opts; upd.answer = ans;
    } else {
      const acc = $('#ea').value.split('\n').map(x => x.trim()).filter(Boolean);
      if (!acc.length) return say('Add at least one accepted answer.');
      upd.accept = acc;
    }
    const levels = lec.levels.map((l, i) => i !== li ? l : {...l, qs: l.qs.map((x, j) => j === qi ? upd : x)});
    saveLevels(id, levels);
  };
}