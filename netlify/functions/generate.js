// Netlify Function: forwards requests to OpenRouter so the API key never reaches the browser.
// Env vars (Netlify > Manage > Environment variables):
//   OPENROUTER_API_KEY  (required)  free key from openrouter.ai/keys
//   OPENROUTER_MODEL    (optional)  defaults to openrouter/free
//   TEACHER_PASS        (optional)  if set, requests must include the same passcode
//   TIMEOUT_MS          (optional)  how long to wait for the AI before giving up with a clear
//                                   error (default 8500, just under Netlify's 10 s limit;
//                                   raise it if your site's function timeout is higher)
//
// Actions (POST JSON):
//   outline   { pdf, lecture, lang }                          -> { topics: [{ name, summary }] }  (2-5 sub-levels)
//   questions { pdf, lecture, topic, scope, count, avoid, lang } -> { questions: [...] }          (count max 5)
 
const MIN_TOPICS = 2, MAX_TOPICS = 5, MAX_COUNT = 5;
 
const reply = (code, obj) => ({
  statusCode: code,
  headers: { 'Content-Type': 'application/json' },
  body: typeof obj === 'string' ? obj : JSON.stringify(obj),
});
 
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
 
// Free models often wrap JSON in markdown fences, <think> blocks or a sentence of chatter.
function extractJSON(text) {
  text = (text || '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  if (!text.startsWith('{')) {
    const m = text.match(/\{[\s\S]*\}/);
    if (m) text = m[0];
  }
  return JSON.parse(text);
}
 
exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return reply(405, { error: 'POST only' });
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) return reply(500, { error: 'OPENROUTER_API_KEY is not set on the server' });
 
  let b;
  try { b = JSON.parse(event.body || '{}'); } catch { return reply(400, { error: 'Bad JSON' }); }
  if (process.env.TEACHER_PASS && b.pass !== process.env.TEACHER_PASS)
    return reply(401, { error: 'Wrong teacher passcode' });
 
  const lang = b.lang || 'English';
  const lecture = b.lecture ? `"${String(b.lecture).slice(0, 80)}"` : 'this lecture';
  let prompt, maxTokens;
 
  if (b.action === 'outline') {
    prompt = `You are helping build an adaptive introductory programming course in C for first/second-year university students.
The attached slides are the lecture ${lecture}. Analyse how much material they contain and how many distinct concepts they introduce, then split them into between ${MIN_TOPICS} and ${MAX_TOPICS} sequential sub-levels, from foundational to more advanced.
Guidance: a short or light lecture should get ${MIN_TOPICS} sub-levels; a dense lecture with many separate concepts should get 4 or ${MAX_TOPICS}. Never split one concept across two sub-levels, and never invent sub-levels the slides do not support.
Return raw JSON only (no markdown fences):
{"topics":[{"name":"short sub-level title","summary":"one sentence naming the slide content this sub-level covers"}]}
Write in ${lang}.`;
    maxTokens = 2000; // generous: reasoning models spend part of this budget before writing the JSON
  } else if (b.action === 'questions') {
    if (!b.topic) return reply(400, { error: 'Missing topic' });
    const count = clamp(parseInt(b.count, 10) || 4, 1, MAX_COUNT);
    // Spread difficulty inside every batch: first easy, last hard, the rest medium (4 -> 1,2,2,3).
    const diffs = Array.from({ length: count }, (_, i) => (i === 0 ? 1 : i === count - 1 && count > 2 ? 3 : 2));
    const avoid = (Array.isArray(b.avoid) ? b.avoid : []).slice(0, 12).map(s => String(s).slice(0, 120));
    prompt = `Using ONLY the attached slides (lecture ${lecture}), write exactly ${count} quiz questions in C for the sub-level "${String(b.topic).slice(0, 80)}"${b.scope ? ` (it covers: ${String(b.scope).slice(0, 200)})` : ''}.
Difficulties, in order: ${diffs.join(', ')}  (1 = recall, 2 = apply / predict the output, 3 = find the bug / tricky edge case).
Include at least one "mcq" and at least one "gap" when ${count} is 2 or more.
${avoid.length ? `Do NOT repeat or closely paraphrase these existing questions:\n- ${avoid.join('\n- ')}\n` : ''}Return raw JSON only (no markdown fences):
{"questions":[
 {"type":"mcq","difficulty":1,"prompt":"...","code":"optional C snippet or empty string","options":["a","b","c","d"],"answer":0,"explanation":"1-2 sentences"},
 {"type":"gap","difficulty":2,"prompt":"...","code":"C snippet containing ____ where the student types a short token","answer":["accepted answer","alternative spelling"],"explanation":"..."}
]}
Rules: mcq has exactly 4 options and "answer" is the zero-based index of the correct one. A gap blank must have one short, unambiguous answer. Every code snippet must be valid, correct C. Write in ${lang}.`;
    maxTokens = 4000;
  } else return reply(400, { error: 'Unknown action' });
 
  const content = [{ type: 'text', text: prompt }];
  if (b.pdf) {
    content.push({
      type: 'file',
      file: {
        filename: 'lecture.pdf',
        file_data: `data:application/pdf;base64,${b.pdf}`,
      },
    });
  }
 
  const model = process.env.OPENROUTER_MODEL || 'openrouter/free';
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), parseInt(process.env.TIMEOUT_MS, 10) || 8500);
 
  try {
    const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      signal: ctrl.signal,
      headers: {
        'Authorization': `Bearer ${key}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://c-quest.netlify.app',
        'X-Title': 'C Quest',
      },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content }],
        plugins: [{ id: 'file-parser', pdf: { engine: 'cloudflare-ai' } }],
        response_format: { type: 'json_object' },
        max_tokens: maxTokens,
        temperature: 0.7,
      }),
    });
 
    const j = await r.json();
    if (!r.ok) return reply(r.status, { error: (j.error && j.error.message) || 'OpenRouter error' });
    if (j.error) return reply(502, { error: j.error.message || 'OpenRouter error' }); // errors can arrive with HTTP 200
 
    const choice = j.choices?.[0];
    const who = `${j.model || model}, finish: ${choice?.finish_reason || 'unknown'}`;
    const raw = choice?.message?.content;
    if (!raw || !raw.trim())
      return reply(502, { error: `The AI returned an empty answer (${who}). Try again.`, retry: true });
    let parsed;
    try { parsed = extractJSON(raw); }
    catch { return reply(502, { error: `The AI returned incomplete or invalid JSON (${who}). Try again.`, retry: true }); }
 
    if (b.action === 'outline') {
      if (!Array.isArray(parsed.topics) || !parsed.topics.length) throw new Error('The AI returned no sub-levels');
      parsed.topics = parsed.topics.slice(0, MAX_TOPICS).map(t => ({
        name: String(t.name || '').slice(0, 80),
        summary: String(t.summary || '').slice(0, 200),
      })).filter(t => t.name);
    } else if (!Array.isArray(parsed.questions)) {
      throw new Error('The AI returned no questions');
    }
    return reply(200, parsed);
  } catch (e) {
    if (e.name === 'AbortError')
      return reply(504, { error: 'The AI took too long for this step. Try again (the free model is sometimes slow).', retry: true });
    return reply(502, { error: 'Generation failed: ' + e.message });
  } finally {
    clearTimeout(timer);
  }
};
 