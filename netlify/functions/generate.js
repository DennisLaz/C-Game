// Netlify Function: forwards requests to Gemini so the API key never reaches the browser.
// Env vars (Netlify > Site settings > Environment variables):
//   GEMINI_API_KEY  (required)  free key from Google AI Studio
//   GEMINI_MODEL    (optional)  defaults to gemini-2.5-flash, change if Google renames/retires it
//   TEACHER_PASS    (optional)  if set, requests must include the same passcode

const reply = (code, obj) => ({
  statusCode: code,
  headers: { 'Content-Type': 'application/json' },
  body: typeof obj === 'string' ? obj : JSON.stringify(obj),
});

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return reply(405, { error: 'POST only' });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return reply(500, { error: 'GEMINI_API_KEY is not set on the server' });

  
  let b;
  try { b = JSON.parse(event.body || '{}'); } catch { return reply(400, { error: 'Bad JSON' }); }
  if (process.env.TEACHER_PASS && b.pass !== process.env.TEACHER_PASS)
    return reply(401, { error: 'Wrong teacher passcode' });

  const lang = b.lang || 'English';
  let prompt;
  if (b.action === 'outline') {
    prompt = `You are helping build an adaptive introductory programming course in C for first/second-year university students.
Read the attached lecture slides and split their content into exactly ${b.n || 5} sequential topics, from foundational to more advanced.
Return JSON only: {"topics":[{"name":"short topic name"}]}. Write names in ${lang}.`;
  } else if (b.action === 'questions') {
    prompt = `Using ONLY the attached slides, write ${b.count || 8} quiz questions in C for the topic "${b.topic}".
Mix difficulty: 1 = recall, 2 = apply / predict the output, 3 = find the bug / tricky edge cases. Roughly 60% "mcq" and 40% "gap".
Return JSON only:
{"questions":[
 {"type":"mcq","difficulty":1,"prompt":"...","code":"optional C snippet or empty string","options":["a","b","c","d"],"answer":0,"explanation":"1-2 sentences"},
 {"type":"gap","difficulty":2,"prompt":"...","code":"C snippet containing ____ where the student types a short token","answer":["accepted answer","alternative spelling"],"explanation":"..."}
]}
Rules: mcq has exactly 4 options and "answer" is the zero-based index of the correct one. A gap blank must have one short, unambiguous answer. Every code snippet must be valid, correct C. Write in ${lang}.`;
  } else return reply(400, { error: 'Unknown action' });

  const parts = [{ text: prompt }];
  if (b.pdf) parts.unshift({ inlineData: { mimeType: 'application/pdf', data: b.pdf } });

  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.7 },
      }),
    });
    const j = await r.json();
    if (!r.ok) return reply(r.status, { error: (j.error && j.error.message) || 'Gemini error' });
    const text = j.candidates?.[0]?.content?.parts?.[0]?.text || '';
    JSON.parse(text); // make sure it really is JSON before passing it on
    return reply(200, text);
  } catch (e) {
    return reply(502, { error: 'Generation failed: ' + e.message });
  }
};
