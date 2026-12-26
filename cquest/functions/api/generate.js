// Cloudflare Pages Function: POST /api/generate. Forwards requests to OpenRouter so the API key never
// reaches the browser. The browser extracts the slide text itself (pdf.js), so this function never sees a PDF.
//
// Settings (Cloudflare dashboard > your Pages project > Settings > Variables and Secrets):
//   OPENROUTER_API_KEY    (required, store as a Secret)  free key from openrouter.ai/keys
//   OPENROUTER_MODEL      (recommended) ONE fixed free, non-reasoning model, e.g. an id ending in ":free"
//                         from openrouter.ai/models. The default openrouter/free picks a random model.
//   OPENROUTER_FALLBACKS  (optional)  comma-separated model ids to try if the first one is busy
//   SUPABASE_URL, SUPABASE_ANON_KEY   requests must carry a signed-in teacher's token (sign-ups are disabled,
//                         so every valid user is a teacher). If they are missing, TEACHER_PASS is used instead.
//   TEACHER_PASS          (optional)  passcode fallback when Supabase is not configured
//   TIMEOUT_MS            (optional)  how long to wait for the AI, default 80000 (Cloudflare itself has no
//                         limit on how long a request may wait, but its proxy gives up after roughly 100 s)
//
// Requests also carry `language` (e.g. Python) and `notes` from the lesson; they are put into the prompts.
//
// Actions (POST JSON):
//   outline   { lecture, total, text, lang }                        -> { topics: [{ name, summary, from, to }] }  (2-5)
//   questions { lecture, topic, scope, count, avoid, text, lang }   -> { questions: [...] }                       (count max 12)

const MIN_TOPICS = 2, MAX_TOPICS = 5, MAX_COUNT = 12;

const reply = (code, obj) => new Response(typeof obj === 'string' ? obj : JSON.stringify(obj), {
  status: code,
  headers: { 'Content-Type': 'application/json' },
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

// Teacher check: a valid Supabase session token (sign-ups are disabled, so every valid user is the teacher),
// or the shared passcode when no database is configured.
async function authorised(request, env, b) {
  const url = env.SUPABASE_URL, anon = env.SUPABASE_ANON_KEY;
  if (url && anon) {
    const token = String(request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
    if (!token) return false;
    try {
      const r = await fetch(`${url}/auth/v1/user`, { headers: { apikey: anon, Authorization: `Bearer ${token}` } });
      return r.ok;
    } catch { return false; }
  }
  return !env.TEACHER_PASS || b.pass === env.TEACHER_PASS;
}

export async function onRequestPost({ request, env }) {
  const t0 = Date.now();
  const key = env.OPENROUTER_API_KEY;
  if (!key) return reply(500, { error: 'OPENROUTER_API_KEY is not set on the server' });

  let b;
  try { b = await request.json(); } catch { return reply(400, { error: 'Bad JSON' }); }
  if (!(await authorised(request, env, b))) return reply(401, { error: 'Not authorised (sign in as the teacher, or wrong passcode).' });

  const lang = b.lang || 'English';
  // The lesson's language and the teacher's notes shape every prompt.
  const language = String(b.language || 'C').replace(/[^\w+#. -]/g, '').slice(0, 40) || 'C';
  const HINTS = {
    'C': 'Use standard C (C99/C11) and the standard library only.',
    'C++': 'Use C++17 and the standard library only.',
    'Python': 'Use Python 3. Indentation is significant, so never make whitespace the blank in a gap question: a gap should be a keyword, name, operator or literal.',
    'Java': 'Use Java 17. Show fragments as they would appear inside main unless a class or method is the point.',
    'JavaScript': 'Use modern JavaScript (ES2022), run with Node.js.',
  };
  const extra = [HINTS[language], b.notes ? `Teacher notes: ${String(b.notes).slice(0, 300)}` : ''].filter(Boolean).join(' ');
  const lecture = b.lecture ? `"${String(b.lecture).slice(0, 80)}"` : 'this lecture';
  const slides = String(b.text || '').slice(0, 20000);
  if (!slides) return reply(400, { error: 'Missing slide text' });
  let prompt, maxTokens;

  if (b.action === 'outline') {
    const total = clamp(parseInt(b.total, 10) || 1, 1, 500);
    prompt = `You are helping build an adaptive introductory programming course in ${language} for first/second-year university students. ${extra}
Below is the extracted text of the slides of the lecture ${lecture} (${total} slides, each marked [Slide n]; long slides are shortened). Analyse how much material it contains and how many distinct concepts it introduces, then split it into between ${MIN_TOPICS} and ${MAX_TOPICS} sequential sub-levels, from foundational to more advanced.
Guidance: a short or light lecture should get ${MIN_TOPICS} sub-levels; a dense lecture with many separate concepts should get 4 or ${MAX_TOPICS}. Never split one concept across two sub-levels, and never invent sub-levels the slides do not support.
For each sub-level give the slides it is based on as "from" and "to" (whole numbers between 1 and ${total}). Ranges must be in order and must not overlap. Skip title, agenda and thank-you slides.
Return raw JSON only (no markdown fences):
{"topics":[{"name":"short sub-level title","summary":"one sentence naming the content this sub-level covers","from":1,"to":6}]}
Write in ${lang}.

SLIDES:
${slides}`;
    maxTokens = 2000;
  } else if (b.action === 'questions') {
    if (!b.topic) return reply(400, { error: 'Missing topic' });
    const count = clamp(parseInt(b.count, 10) || 4, 1, MAX_COUNT);
    // Spread difficulty inside every batch: about 30% easy, 50% medium, 20% hard, in that order (4 -> 1,2,2,3; 8 -> 1,1,1,2,2,2,3,3).
    const diffs = Array.from({ length: count }, (_, i) => { const f = count > 1 ? i / (count - 1) : 0; return f < 0.3 ? 1 : f < 0.8 ? 2 : 3; });
    const avoid = (Array.isArray(b.avoid) ? b.avoid : []).slice(0, 12).map(s => String(s).slice(0, 120));
    prompt = `Using ONLY the slide text below (lecture ${lecture}), write exactly ${count} quiz questions in ${language} for the sub-level "${String(b.topic).slice(0, 80)}"${b.scope ? ` (it covers: ${String(b.scope).slice(0, 200)})` : ''}.
Difficulties, in order: ${diffs.join(', ')}  (1 = recall, 2 = apply / predict the output, 3 = find the bug / tricky edge case).
Include at least one "mcq" and at least one "gap" when ${count} is 2 or more.
${avoid.length ? `Do NOT repeat or closely paraphrase these existing questions:\n- ${avoid.join('\n- ')}\n` : ''}Return raw JSON only (no markdown fences):
{"questions":[
 {"type":"mcq","difficulty":1,"prompt":"...","code":"optional C snippet or empty string","options":["a","b","c","d"],"answer":0,"explanation":"1-2 sentences"},
 {"type":"gap","difficulty":2,"prompt":"...","code":"C snippet containing ____ where the student types a short token","answer":["accepted answer","alternative spelling"],"explanation":"..."}
]}
Rules: mcq has exactly 4 options and "answer" is the zero-based index of the correct one. A gap blank must have one short, unambiguous answer. Every code snippet must be valid, correct ${language}. ${extra}
Code layout: put every code snippet ONLY in the \"code\" field, never inside \"prompt\" or \"options\". Lay it out as in a code editor: real line breaks (\\n inside the JSON string), one statement per line, 4-space indentation, opening braces at the end of the line. Never repeat the code inside the prompt, not even in \`\`\` fences: it must appear once, in the \"code\" field. Never put a whole program or several statements on one line. A very short expression (for example x % 3) may stay in the prompt inside backticks. Write in ${lang}.

SLIDES:
${slides}`;
    maxTokens = Math.min(8000, 800 + count * 800); // room for the questions, with a ceiling
  } else return reply(400, { error: 'Unknown action' });

  const model = env.OPENROUTER_MODEL || 'openrouter/free';
  const fallbacks = (env.OPENROUTER_FALLBACKS || '').split(',').map(s => s.trim()).filter(Boolean);
  const ctrl = new AbortController();
  const limit = parseInt(env.TIMEOUT_MS, 10) || 80000;
  const timer = setTimeout(() => ctrl.abort(), Math.max(1500, limit - (Date.now() - t0))); // the sign-in check counts against the limit

  try {
    const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      signal: ctrl.signal,
      headers: {
        'Authorization': `Bearer ${key}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': new URL(request.url).origin,
        'X-Title': 'C Quest',
      },
      body: JSON.stringify({
        ...(fallbacks.length ? { models: [model, ...fallbacks] } : { model }),
        messages: [{ role: 'user', content: prompt }],
        response_format: { type: 'json_object' },
        reasoning: { enabled: false }, // best effort: models without a thinking mode ignore it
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
      return reply(502, { error: `The AI returned an empty answer (${who}).` });
    let parsed;
    try { parsed = extractJSON(raw); }
    catch { return reply(502, { error: `The AI returned incomplete or invalid JSON (${who}).` }); }

    if (b.action === 'outline') {
      if (!Array.isArray(parsed.topics) || !parsed.topics.length) return reply(502, { error: 'The AI returned no sub-levels.' });
      parsed.topics = parsed.topics.slice(0, MAX_TOPICS).map(t => ({
        name: String(t.name || '').slice(0, 80),
        summary: String(t.summary || '').slice(0, 200),
        from: parseInt(t.from, 10) || 0,
        to: parseInt(t.to, 10) || 0,
      })).filter(t => t.name);
    } else if (!Array.isArray(parsed.questions)) {
      return reply(502, { error: 'The AI returned no questions.' });
    }
    return reply(200, parsed);
  } catch (e) {
    if (e.name === 'AbortError')
      return reply(504, { error: `The AI (${model}) did not answer within ${limit / 1000}s.` });
    return reply(502, { error: 'Generation failed: ' + e.message });
  } finally {
    clearTimeout(timer);
  }
}
