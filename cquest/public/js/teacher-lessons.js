// C Quest · js/teacher-lessons.js
// Teacher side: choosing, creating, editing and deleting lessons.
// Plain script 12 of 15. Scripts share one scope and are loaded by index.html in this order,
// so this file may rely on the files before it. See README.md.

// The teacher's own lessons: pick one, create, edit or delete. Everything below the bar acts on the picked lesson.
function lessonBar() {
  const mine = course.lessons.filter(l => l.owner === myId);
  $('#lessonbar').innerHTML = mine.length
    ? `<div class="row" style="margin:0;align-items:center"><select id="lsel">${mine.map(l => `<option value="${esc(l.id)}" ${l.id === tcur ? 'selected' : ''}>${esc(l.name)} (${esc(l.language)})</option>`).join('')}</select><button id="lnew">New lesson</button><button id="ledit">Edit</button><button class="danger" id="ldel">Delete lesson</button></div>`
    : `<p class="mute">You have no lessons yet. A lesson is a whole subject, for example "Python basics". Create one, then add lectures to it.</p><div class="row" style="margin:0"><button class="p" id="lnew">New lesson</button></div>`;
  $('#lnew').onclick = () => { if (draft) return alert('Finish or discard the draft in progress first.'); ltarget = null; tpage = 'lesson'; teacher(); };
  if (!$('#lsel')) return;
  $('#lsel').onchange = e => {
    if (draft) { alert('Finish or discard the draft in progress first.'); e.target.value = tcur; return; }
    tcur = e.target.value; target = null; lecList();
  };
  $('#ledit').onclick = () => { if (draft) return alert('Finish or discard the draft in progress first.'); ltarget = tcur; tpage = 'lesson'; teacher(); };
  $('#ldel').onclick = async () => {
    const les = lessonById(tcur);
    if (draft) return alert('Finish or discard the draft in progress first.');
    if (!les || !confirm(`Delete the lesson "${les.name}" with ALL its lectures, levels and files? Students lose them. This cannot be undone.`)) return;
    await purgeFiles(les.lectures);
    const {error} = await db.from('lessons').delete().eq('id', les.id);
    if (error) return alert('Could not delete: ' + error.message);
    course = await loadCourse(); tcur = null; teacher();
  };
}

function lessonForm(les) {
  if (draft) return alert('Finish or discard the draft in progress first.');
  const langs = ['C', 'C++', 'Python', 'Java', 'JavaScript', 'Other'];
  const known = !les || langs.includes(les.language), pick_ = les ? (known ? les.language : 'Other') : 'C';
  $('#work').innerHTML = `<input type="text" id="lname" placeholder="Lesson name, e.g. Python basics" value="${les ? esc(les.name) : ''}"><br><br>
    <div class="row" style="margin:0;align-items:center"><span class="mute">Language</span><select id="llang">${langs.map(x => `<option ${pick_ === x ? 'selected' : ''}>${x}</option>`).join('')}</select>
      <input type="text" id="lother" placeholder="If Other: language name" style="width:14rem" value="${les && !known ? esc(les.language) : ''}"></div><br>
    <textarea id="lnotes" rows="3" style="width:100%" placeholder="Optional notes for the AI, e.g. Python 3.12, standard library only">${les ? esc(les.notes) : ''}</textarea>
    <p class="mute">The language and notes are added to every question-writing request for this lesson.</p>
    <div class="row"><button class="p" id="lsave">Save</button><button id="lcancel">Cancel</button></div><p id="msg" class="mute"></p>`;
  $('#lcancel').onclick = () => { tpage = null; teacher(); };
  $('#lsave').onclick = async () => {
    const name = $('#lname').value.trim();
    if (!name) return say('Give the lesson a name.');
    const sel = $('#llang').value, language = sel === 'Other' ? ($('#lother').value.trim() || 'Other') : sel;
    const row = {name, language, notes: $('#lnotes').value.trim()};
    let id = les && les.id;
    const res = les ? await db.from('lessons').update(row).eq('id', id)
                    : await db.from('lessons').insert({id: (id = 'ls' + Date.now().toString(36)), position: course.lessons.length, ...row});
    if (res.error) return say('Could not save: ' + res.error.message);
    course = await loadCourse(); tcur = id; tpage = null; teacher();
  };
}

// Remove the stored files of some lectures from storage (the database rows go away with the lecture).
async function purgeFiles(lecs) {
  const paths = lecs.flatMap(l => (l.materials || []).filter(m => m.kind === 'file').map(m => m.path));
  if (paths.length) await db.storage.from('materials').remove(paths);
}
