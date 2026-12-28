// C Quest · js/student.js
// Student screens: lessons, lectures, levels, the quiz, and the participant-code page.
// Plain script 7 of 15. Scripts share one scope and are loaded by index.html in this order,
// so this file may rely on the files before it. See README.md.

const hud = () => {
  const info = getLevelInfo(st.xp || 0);
  const rankTip = info.max
    ? `${info.title} (Max Level) · ${st.xp || 0} total XP. Click to view achievements.`
    : `${info.title} · ${info.cur} / ${info.need} XP to Lv. ${info.lvl + 1} (${st.xp || 0} total XP). Click to view achievements.`;
  $('#stats').innerHTML =
    `<span class="tip" tabindex="0" style="cursor:pointer" data-tip="Daily streak: answer at least one question every day to keep it going. Miss a day and it starts again. Click to view achievements.">🔥 ${liveStreak()}</span>` +
    `<span class="tip" tabindex="0" style="cursor:pointer" data-tip="${esc(rankTip)}">Lv. ${info.lvl} · ${esc(info.title)}</span>`;
  $('#stats').querySelectorAll('.tip').forEach(el => el.onclick = profile);
};

/* ============ student views ============ */
function map() {
  hud();
  const lessons = (course.lessons || []).filter(l => l.lectures.length);
  if (!lessons.length) { app.innerHTML = `<p class="mute" style="text-align:center;margin:3rem 0">${esc(course.error || 'No lectures published yet.')}</p>`; return; }
  if (!lessonById(cur) || !lessonById(cur).lectures.length) { cur = null; curLec = null; }
  if (!cur) return lessonPicker(lessons);                 // 1. lessons
  const les = lessonById(cur), lec = les.lectures.find(x => x.id === curLec);
  if (!lec) { curLec = null; return lectureList(les); }   // 2. the lectures of one lesson
  return lectureView(les, lec);                           // 3. the levels of one lecture
}

function lessonPicker(lessons) {
  app.innerHTML = `<p class="mute">Choose a lesson.</p>` + lessons.map(l => {
    const lv = l.lectures.flatMap(x => x.levels), done = lv.filter(x => mastered(x.id)).length;
    return `<div class="card lvl" data-id="${esc(l.id)}"><div class="num">${esc(l.language.slice(0, 2))}</div><div class="grow"><b>${esc(l.name)}</b> <span class="tag">${esc(l.language)}</span>
      <div class="mute">${l.lectures.length} lectures · ${done}/${lv.length} levels mastered</div>
      <div class="bar"><i style="width:${lv.length ? Math.round(100 * done / lv.length) : 0}%"></i></div></div></div>`;
  }).join('');
  app.querySelectorAll('.lvl').forEach(e => e.onclick = () => { cur = e.dataset.id; curLec = null; map(); });
}

function lectureList(les) {
  const L = les.lectures;
  app.innerHTML = `<div class="row" style="margin:0 0 .5rem"><button id="lessons">← All lessons</button></div>
    <div style="font-size:1.15rem;font-weight:700;margin:.2rem 0 .6rem">${esc(les.name)} <span class="tag">${esc(les.language)}</span></div>` +
    L.map((lec, i) => {
      const tot = lec.levels.length, done = lec.levels.filter(x => mastered(x.id)).length;
      return `<div class="card lvl" data-i="${i}"><div class="num">${i + 1}</div><div class="grow"><b>${esc(lec.name)}</b> ${tot && done === tot ? '✅' : ''}
        <div class="mute">${tot ? `${done}/${tot} levels mastered` : 'No levels yet'}${lec.materials.length ? ` · 📚 ${lec.materials.length} study materials` : ''}</div>
        <div class="bar"><i style="width:${tot ? Math.round(100 * done / tot) : 0}%"></i></div></div></div>`;
    }).join('');
  $('#lessons').onclick = () => { cur = null; curLec = null; map(); };
  app.querySelectorAll('.lvl').forEach(e => e.onclick = () => { curLec = L[+e.dataset.i].id; map(); });
}

function buildFinalLevel(lec) {
  if (!lec.levels || lec.levels.length < 2) return null;
  let qs = lec.levels.flatMap(lv => (lv.qs || []).filter(q => q.d >= 2));
  if (!qs.length) qs = lec.levels.flatMap(lv => lv.qs || []);
  if (!qs.length) return null;
  return { id: `${lec.id}:final`, name: 'Final Challenge', summary: 'Mixed medium & hard revision.', qs, isFinal: true };
}

function lectureLevelsWithFinal(lec) {
  const f = buildFinalLevel(lec);
  return f ? [...lec.levels, f] : lec.levels;
}

function lectureView(les, lec) {
  const allLevels = lectureLevelsWithFinal(lec);
  app.innerHTML = `<div class="row" style="margin:0 0 .5rem"><button id="lectures">← ${esc(les.name)}</button></div>
    <div style="font-size:1.15rem;font-weight:700;margin:.2rem 0 .4rem">${esc(lec.name)}</div>
    <p class="mute">Master a level to unlock the next one. Harder questions raise your rating faster; easy ones barely move it once you are past them.</p>` +
    (lec.materials.length ? `<div class="row" style="margin:0 0 .75rem"><button id="mats">📚 Study material (${lec.materials.length})</button></div>` : '') +
    (allLevels.length ? allLevels.map((t, i) => {
      const u = i === 0 || allLevels.slice(0, i).every(prev => mastered(prev.id));
      const p = P(t.id), m = Math.round(mastery(t.id) * 100);
      const badge = t.isFinal ? ' <span class="tag">BOSS</span>' : '';
      return `<div class="card lvl ${u ? '' : 'locked'}" data-i="${i}"><div class="num">${u ? (t.isFinal ? '🏆' : i + 1) : '🔒'}</div><div class="grow"><b>${esc(t.name)}</b>${badge} ${mastered(t.id) ? '✅' : ''}
        <div class="mute">${u ? `${m}% mastery · ${p.n} answered · ${p.n ? Math.round(100 * p.c / p.n) : 0}% correct${t.isFinal ? ` · ${t.qs.length} Qs` : ''}` : `Master "${esc(allLevels[i - 1].name)}" to unlock`}</div>
        <div class="bar"><i style="width:${m}%"></i></div></div></div>`;
    }).join('') : '<p class="mute">No levels yet.</p>');
  $('#lectures').onclick = () => { curLec = null; map(); };
  if ($('#mats')) $('#mats').onclick = () => materialsView(lec, map);
  app.querySelectorAll('.lvl').forEach(e => e.onclick = () => {
    const i = +e.dataset.i;
    const u = i === 0 || allLevels.slice(0, i).every(prev => mastered(prev.id));
    if (u) quiz(lec, allLevels[i]);
  });
}
 
function quiz(lec, t, last, again) {
  hud();
  const q = again || pick(t, last), m = Math.round(mastery(t.id) * 100), v = normQ(q.prompt, q.code, (lessonById(cur) || {}).language);
  let h = `<div class="card"><div class="mute">${esc(lec.name)} › ${esc(t.name)} · mastery ${m}% <span class="tag">${['', 'Easy', 'Medium', 'Hard'][q.d]}</span></div>
    <div class="bar"><i style="width:${m}%"></i></div><div class="q">${rich(v.prompt)}</div>${v.code ? `<pre>${esc(v.code)}</pre>` : ''}`;
  h += q.type === 'mcq'
    ? q.options.map((o, i) => `<button class="opt" data-i="${i}">${rich(o)}</button>`).join('')
    : `<input type="text" id="gap" placeholder="Type your answer" autocomplete="off"><div class="row"><button class="p" id="sub">Check</button></div>`;
  app.innerHTML = h + `<div id="fb"></div><div class="row"><button id="back">Back to levels</button>${lec.materials && lec.materials.length ? '<button id="mat">📚 Review material</button>' : ''}</div></div>`;
  $('#back').onclick = () => { curLec = lec.id; map(); };
  if ($('#mat')) $('#mat').onclick = () => materialsView(lec, () => quiz(lec, t, last, q)); // returns to the same question
  const t0 = Date.now();
  let fin = false;
  const done = v => {
    if (fin) return; fin = true;
    if ($('#mat')) $('#mat').remove(); // no detour after answering
    const was = mastered(t.id), ok = grade(q, v), dr = record(t, q, ok, Date.now() - t0, lec), now = mastered(t.id);
    if (q.type === 'mcq') app.querySelectorAll('.opt').forEach((b, i) => { b.disabled = true; if (i === q.answer) b.classList.add('ok'); else if (i === v) b.classList.add('bad'); });
    else { $('#gap').disabled = true; $('#sub').disabled = true; }
    const allLevels = lectureLevelsWithFinal(lec);
    const nxt = allLevels[allLevels.findIndex(x => x.id === t.id) + 1];
    const up = !was && now ? (nxt ? '<p class="fb ok">Level mastered. The next level is unlocked.</p>' : '<p class="fb ok">Final level of this lecture mastered.</p>') : '';
    $('#fb').innerHTML = `<p class="fb ${ok ? 'ok' : 'bad'}">${ok ? 'Correct!' : 'Not quite.'} <span class="mute">${dr >= 0 ? '+' : ''}${dr} rating${ok ? ` · +${CFG.XP[q.d]} XP` : ''}</span></p>
      <p>${rich(q.why)}${!ok && q.type === 'gap' ? ` <i>Accepted: ${esc(q.accept[0])}</i>` : ''}</p>${up}<div class="row"><button class="p" id="nx">Next question</button><button id="rep">Report question</button></div>`;
    $('#nx').onclick = () => quiz(lec, t, q.id); $('#nx').focus(); hud();
    $('#rep').onclick = async () => {
      const reason = prompt('What is wrong with this question? (e.g., typo, wrong answer, unclear)');
      if (reason === null) return;
      const {error} = await db.from('reports').insert({
        code: st.code, lecture_id: lec.id, level_id: t.id, question_id: q.id, reason: reason.trim()
      });
      $('#rep').disabled = true;
      $('#rep').textContent = error ? 'Report failed' : 'Reported ✓';
    };
  };
  if (q.type === 'mcq') app.querySelectorAll('.opt').forEach(b => b.onclick = () => done(+b.dataset.i));
  else { $('#sub').onclick = () => done($('#gap').value); $('#gap').onkeydown = e => { if (e.key === 'Enter') done($('#gap').value); }; $('#gap').focus(); }
}
 

// Student: show the participant code, or continue as an existing participant.
async function profile() {
  const {data} = await db.auth.getSession();
  const user = data.session && data.session.user;
  if (user) {
    app.innerHTML = `<div class="card"><b>Student account</b>
      <p>Signed in as <b>${esc(user.email)}</b></p>
      <div class="row"><button class="p" id="sout">Sign out</button><button id="back">Back</button></div>
      <p id="msg" class="mute"></p></div>` + renderAchievementsHtml();
    $('#back').onclick = map;
    $('#sout').onclick = async () => {
      await db.auth.signOut();
      st = fresh(); save();
      profile();
    };
    bindClaimButtons(profile);
    return;
  }
  app.innerHTML = `<div class="card"><b>Student sign-in</b>
    <p class="mute">Create an account or sign in to save your progress.</p>
    <input type="text" id="sem" placeholder="Email" autocomplete="username"><br><br>
    <input type="password" id="spw" placeholder="Password (min 6 characters)" autocomplete="current-password">
    <div class="row"><button class="p" id="slogin">Sign in</button><button id="ssignup">Create account</button></div>
    <p id="msg" class="mute"></p></div>`;
  $('#slogin').onclick = async () => {
    const {data: res, error} = await db.auth.signInWithPassword({email: $('#sem').value.trim(), password: $('#spw').value});
    if (error) return say(error.message);
    const code = res.user.user_metadata && res.user.user_metadata.student_code;
    if (code) { st.code = code; save(); await syncDown(); }
    map();
  };
  $('#ssignup').onclick = async () => {
    const code = newCode();
    const {data: res, error} = await db.auth.signUp({
      email: $('#sem').value.trim(),
      password: $('#spw').value,
      options: {data: {student_code: code}}
    });
    if (error) return say(error.message);
    st = fresh(); st.code = code; save();
    if (res.session) { await syncDown(); map(); }
    else say('Account created! Check your email to confirm, then sign in.');
  };
}
