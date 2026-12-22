# C Quest: project layout

```
index.html                    page skeleton + the list of script files (ORDER MATTERS)
css/style.css                 all styling (colours are CSS variables at the top)
js/
  config.js                   settings: Supabase URL and key, adaptive-model constants   <- edit this first
  util.js                     small helpers (DOM lookup, escaping, dates, downloads, participant code)
  state.js                    shared state + the database client
  database.js                 loading the course; syncing progress and answers (local-first)
  adaptive.js                 mastery, unlocking, question choice, grading, Elo update
  student.js                  student screens: lessons > lectures > levels, quiz, participant code
  materials.js                study material viewer (videos, code, links)
  teacher-api.js              calls to the AI function, with retry
  teacher-slides.js           slide text from PDFs, validating AI questions, building levels
  teacher-panel.js            teacher panel, sign-in, answers CSV export
  teacher-lessons.js          choose / create / edit / delete lessons
  teacher-lectures.js         lecture list (reorder, add slides, reset, delete) + material management
  teacher-generate.js         saving lectures; slides > outline > questions > review > publish
  main.js                     startup (must load last)
netlify/functions/generate.js the AI proxy (keeps the OpenRouter key on the server)
sql/                          database setup, run once in Supabase (setup, migrate_lessons, fix_grants)
```

## How the script files work
They are plain scripts, not modules: they all share one scope, like one big file cut into pieces.
`index.html` loads them in the order above, so a file may only *use at load time* things defined in
files listed before it. Functions are only *called* later (after everything has loaded), so they can
use functions from any file. If you add a new file, add its `<script>` line in `index.html` before `main.js`.

## Where to change things
- Database keys, mastery speed (K, MASTER, MIN_N), questions per level: `js/config.js`
- Looks: `css/style.css`
- What students see: `js/student.js`, `js/materials.js`
- Elo / adaptation logic: `js/adaptive.js`
- Teacher tools: `js/teacher-*.js`
- AI prompts and language hints: `netlify/functions/generate.js`

If something breaks after a deploy and the page looks like the old version, hard-refresh
(Ctrl+Shift+R): the browser may have cached old script files.
