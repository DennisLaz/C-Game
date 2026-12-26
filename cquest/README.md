# C Quest: project layout (Cloudflare Pages)

```
public/                       the website itself (this folder is what Cloudflare serves)
  index.html                  page skeleton + the list of script files (ORDER MATTERS)
  css/style.css               all styling (colours are CSS variables at the top)
  js/
    config.js                   settings: Supabase URL and key, adaptive-model constants   <- edit this first
    util.js                     small helpers (DOM lookup, escaping, dates, downloads, participant code)
  format.js                   how code and text are shown: one-line code laid out over lines, `inline code`, code frames
    state.js                    shared state + the database client
    database.js                 loading the course; syncing progress and answers (local-first)
    adaptive.js                 mastery, unlocking, question choice, grading, Elo update
    student.js                  student screens: lessons > lectures > levels, quiz, participant code
    materials.js                study material viewer (videos, code, links)
    teacher-api.js              calls to the AI function, with retry
    teacher-slides.js           slide text from PDFs, validating AI questions, building levels
    teacher-panel.js            teacher panel (Lesson / Lectures / Data sections), the full pages for each task, sign-in, answers CSV
    teacher-lessons.js          choose / create / edit / delete lessons
    teacher-lectures.js         lecture list (drag to reorder, ••• menu), study-material page, levels & questions page
    teacher-generate.js         saving lectures; slides > outline > questions > review > publish
    main.js                     startup (must load last)
public/_routes.json           tells Cloudflare to run the function ONLY for /api/*, so student page loads stay free and unmetered
functions/api/generate.js    the AI proxy, served at /api/generate (keeps the OpenRouter key on the server)
sql/                          database setup, run once in Supabase (setup, migrate_lessons, fix_grants)
```

## How the script files work
They are plain scripts, not modules: they all share one scope, like one big file cut into pieces.
`index.html` loads them in the order above, so a file may only *use at load time* things defined in
files listed before it. Functions are only *called* later (after everything has loaded), so they can
use functions from any file. If you add a new file, add its `<script>` line in `index.html` before `main.js`.

## Where to change things
- Database keys, mastery speed (K, MASTER, MIN_N), questions per level (PER_LEVEL) and per AI request (BATCH): `public/js/config.js`
- Looks: `public/css/style.css`
- What students see: `public/js/student.js`, `public/js/materials.js`
- Elo / adaptation logic: `public/js/adaptive.js`
- Teacher tools: `public/js/teacher-*.js`
- AI prompts and language hints: `functions/api/generate.js`

If something breaks after a deploy and the page looks like the old version, hard-refresh
(Ctrl+Shift+R): the browser may have cached old script files.

## Deploying on Cloudflare Pages (free)
1. Put this folder's contents in your GitHub repository (replace the old files; delete the old `netlify/` folder).
2. Cloudflare dashboard > Workers & Pages > Create > Pages > Connect to Git > pick the repository.
3. Build settings: framework preset **None**, build command **empty**, build output directory **public**.
4. After the project exists: Settings > Variables and Secrets > add (Production):
   `OPENROUTER_API_KEY` (as a Secret), `OPENROUTER_MODEL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`,
   optionally `OPENROUTER_FALLBACKS` and `TIMEOUT_MS` (default 80000 ms). Then redeploy (Deployments > the latest > Retry),
   because variables only apply to new deployments.
5. Open the `*.pages.dev` address and test: sign in as teacher, analyse a PDF, generate questions.
