// C Quest · js/teacher-lectures.js
// Teacher side: the lecture list (drag to reorder, add slides, reset, delete) and study-material management.
// Plain script 13 of 15. Scripts share one scope and are loaded by index.html in this order,
// so this file may rely on the files before it. See README.md.

// Attach files, videos and links to a lecture.
function materialsAdmin(id) {
  const lec = realLectures().find(l => l.id === id);
  if (!lec) return work();
  const refresh = async () => { course = await loadCourse(); lecList(); materialsAdmin(id); };
  $('#work').innerHTML = `<b>Study material for "${esc(lec.name)}"</b>
    <p class="mute">Students can open this before and while answering. Upload files up to 25 MB. For videos, paste a YouTube or Vimeo link. For anything bigger, add a link (for example Google Drive: set sharing to "Anyone with the link can view", otherwise students cannot open it).</p>` +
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
  $('#mdone').onclick = work;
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

function lecList() {
  const L = realLectures();
  $('#lecs').innerHTML = !tcur ? '' : L.length ? L.map((l, idx) => `<div class="lec-row" data-idx="${idx}" data-id="${esc(l.id)}" style="border:1px solid var(--line);border-radius:8px;padding:.65rem .85rem;margin:.5rem 0;display:flex;gap:.6rem;align-items:center;flex-wrap:wrap;background:var(--bg);transition:border-color .15s">
    <span class="grip" title="Drag to reorder" style="cursor:grab;color:var(--mute);font-weight:700;user-select:none;padding:0 .25rem;font-size:1.1rem">⋮⋮</span>
    <span class="grow"><b>${esc(l.name)}</b> <span class="mute">· ${l.levels.length} levels, ${l.levels.reduce((n, x) => n + x.qs.length, 0)} questions, ${l.materials.length} materials</span></span>
    <button data-m="${esc(l.id)}">Materials</button>
    <button data-a="${esc(l.id)}">Add slides</button>
    <button data-r="${esc(l.id)}">Reset progress</button>
    <button data-d="${esc(l.id)}">Delete</button>
  </div>`).join('')
    : `<p class="mute">No lectures in this lesson yet. Students see nothing from it until you add one.</p>`;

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

  $('#lecs').querySelectorAll('[data-m]').forEach(b => b.onclick = () => {
    if (draft) return alert('Finish or discard the draft in progress first.');
    materialsAdmin(b.dataset.m); $('#work').scrollIntoView({behavior: 'smooth'});
  });
  $('#lecs').querySelectorAll('[data-a]').forEach(b => b.onclick = () => {
    if (draft) return alert('Finish or discard the draft in progress first.');
    target = b.dataset.a; work(); $('#work').scrollIntoView({behavior: 'smooth'});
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
    course = await loadCourse(); lecList(); work();
  });
}
 
