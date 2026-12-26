// C Quest · js/teacher-api.js
// Teacher side: calls to the AI function, with retry.
// Plain script 9 of 15. Scripts share one scope and are loaded by index.html in this order,
// so this file may rely on the files before it. See README.md.

/* ============ teacher: server calls (with retry) ============ */
async function api(b) {
  const token = db ? ((await db.auth.getSession()).data.session || {}).access_token : '';
  const les = lessonById((draft && draft.lesson) || tcur) || {};
  const r = await fetch(CFG.API, {method: 'POST', headers: {'Content-Type': 'application/json', ...(token ? {Authorization: 'Bearer ' + token} : {})},
    body: JSON.stringify({...b, lang: CFG.LANG, language: les.language || 'C', notes: les.notes || ''})});
  const j = await r.json().catch(() => ({error: 'Bad response from the server (is the function deployed?)'}));
  if (!r.ok) { const e = new Error(j.error || 'HTTP ' + r.status); e.status = r.status; throw e; }
  return j;
}
// Retries timeouts, overloads (429) and server errors; gives up at once on client errors (wrong passcode etc.).
async function call(b) {
  for (let a = 1; ; a++) {
    try { return await api(b); }
    catch (e) {
      const s = e.status || 0;
      if (a >= CFG.RETRIES || (s && s < 500 && s !== 429)) throw e;
      say(`${e.message} Retrying (${a}/${CFG.RETRIES - 1})...`);
      await sleep(2500 * a);
    }
  }
}
 
