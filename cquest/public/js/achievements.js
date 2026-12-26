// C Quest · js/achievements.js
// Developer Rank curve (Lv 1-50) and 3-star Clash-of-Clans-style achievements.

const MAX_LVL = 50;
const RANKS = [
  [1, 'Novice'],
  [10, 'Apprentice'],
  [20, 'Debugger'],
  [30, 'Developer'],
  [40, 'Senior Dev'],
  [50, 'Principal Architect']
];

const xpForNext = lvl => Math.round(50 + (lvl - 1) * 20);

function getLevelInfo(totalXp) {
  let lvl = 1, rem = Math.max(0, Math.floor(totalXp));
  while (lvl < MAX_LVL) {
    const need = xpForNext(lvl);
    if (rem < need) {
      return {lvl, title: getRankTitle(lvl), cur: rem, need, pct: Math.round(100 * rem / need), max: false};
    }
    rem -= need;
    lvl++;
  }
  return {lvl: MAX_LVL, title: getRankTitle(MAX_LVL), cur: 0, need: 0, pct: 100, max: true};
}

function getRankTitle(lvl) {
  let t = RANKS[0][1];
  for (const [minL, name] of RANKS) if (lvl >= minL) t = name;
  return t;
}

function countMasteredCurriculum() {
  const lessons = (course && course.lessons) || [];
  let lecturesDone = 0, lessonsDone = 0;
  for (const l of lessons) {
    if (!l.lectures.length) continue;
    let allLecs = true;
    for (const lec of l.lectures) {
      const done = lec.levels.length > 0 && lec.levels.every(lv => mastered(lv.id));
      if (done) lecturesDone++;
      else allLecs = false;
    }
    if (allLecs) lessonsDone++;
  }
  return {lecturesDone, lessonsDone};
}

function getAchievements() {
  const s = st.stats || {hardOk: 0, curRun: 0, bestRun: 0, bestRating: CFG.START};
  const {lecturesDone, lessonsDone} = countMasteredCurriculum();
  const peak = Math.max(s.bestRating || CFG.START, ...Object.values(st.p || {}).map(x => Math.round(x.r || 0)));

  return [
    {id: 'hard', icon: '🔥', name: 'Hard-Mode Specialist', desc: 'Answer hard questions correctly.', val: s.hardOk || 0, tiers: [20, 50, 100], rewards: [100, 250, 500]},
    {id: 'sharp', icon: '🎯', name: 'Sharp Shooter', desc: 'Best consecutive correct answer streak.', val: s.bestRun || 0, tiers: [5, 15, 30], rewards: [50, 150, 300]},
    {id: 'streak', icon: '📅', name: 'Daily Streak', desc: 'Keep answering at least one question daily.', val: liveStreak(), tiers: [3, 7, 30], rewards: [50, 150, 500]},
    {id: 'xp', icon: '⭐', name: 'XP Collector', desc: 'Total XP earned across all lessons.', val: st.xp || 0, tiers: [500, 2000, 5000], rewards: [100, 250, 500]},
    {id: 'lec', icon: '📚', name: 'Lecture Sweeper', desc: 'Master every level in a lecture.', val: lecturesDone, tiers: [1, 3, 5], rewards: [100, 250, 500]},
    {id: 'track', icon: '🏆', name: 'Course Finisher', desc: 'Master all lectures in a full lesson.', val: lessonsDone, tiers: [1, 2, 3], rewards: [200, 400, 800]},
    {id: 'elo', icon: '📈', name: 'High-Rating Peak', desc: 'Highest Elo rating reached in any level.', val: peak, tiers: [1150, 1200, 1300], rewards: [75, 150, 300]}
  ];
}

function renderAchievementsHtml() {
  const info = getLevelInfo(st.xp || 0);
  const rankCard = `<div class="card rank-card">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:.5rem">
      <div><b>Lv. ${info.lvl} · ${esc(info.title)}</b><div class="mute">${st.xp || 0} total XP</div></div>
      <span class="tag">${info.max ? 'MAX LEVEL' : `${info.cur} / ${info.need} XP`}</span>
    </div>
    <div class="bar"><i style="width:${info.pct}%"></i></div>
  </div>`;

  const list = getAchievements().map(a => {
    const stars = a.tiers.filter(t => a.val >= t).length;
    const nextIdx = a.tiers.findIndex(t => a.val < t);
    const target = nextIdx === -1 ? a.tiers[2] : a.tiers[nextIdx];
    const pct = Math.min(100, Math.round(100 * a.val / target));

    // Check for any reached but unclaimed tier reward
    const claimIdx = a.tiers.findIndex((t, i) => a.val >= t && !(st.claimed && st.claimed[`${a.id}:${i}`]));
    const claimBtn = claimIdx !== -1
      ? `<button class="p claim-btn" data-aid="${a.id}" data-tier="${claimIdx}" data-rew="${a.rewards[claimIdx]}">Claim +${a.rewards[claimIdx]} XP</button>`
      : '';

    const starStr = [0, 1, 2].map(i => `<span class="${i < stars ? 'star-on' : 'star-off'}">★</span>`).join('');
    return `<div class="card ach-card">
      <div class="ach-head">
        <span class="ach-icon">${a.icon}</span>
        <div class="grow"><b>${esc(a.name)}</b><div class="mute">${esc(a.desc)}</div></div>
        <div class="ach-stars">${starStr}</div>
      </div>
      <div class="bar"><i style="width:${pct}%"></i></div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:.4rem">
        <span class="mute">${a.val} / ${target}${nextIdx === -1 ? ' (Maxed!)' : ''}</span>
        ${claimBtn}
      </div>
    </div>`;
  }).join('');

  return rankCard + `<h3>Achievements</h3>` + list;
}

function bindClaimButtons(refreshFn) {
  app.querySelectorAll('.claim-btn').forEach(b => b.onclick = () => {
    const key = `${b.dataset.aid}:${b.dataset.tier}`;
    st.claimed = st.claimed || {};
    if (st.claimed[key]) return;
    st.claimed[key] = true;
    st.xp = (st.xp || 0) + Number(b.dataset.rew);
    save();
    hud();
    refreshFn();
  });
}