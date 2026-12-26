// C Quest · js/config.js
// Settings. The only file you normally edit to configure the app (database keys, adaptive-model constants).
// Plain script 1 of 15. Scripts share one scope and are loaded by index.html in this order,
// so this file may rely on the files before it. See README.md.

/* ============ CONFIG: tune the adaptive model and generation here ============ */
const CFG = {
  START: 1000,                 // starting rating for every level
  K: 64,                       // how fast ratings move (high on purpose: a level only has a few questions)
  DR: {1: 900, 2: 1100, 3: 1300}, // difficulty -> question rating (easy / medium / hard)
  MASTER: 1100,                // rating needed to master a level (= comfortable with medium questions)
  MIN_N: 6,                    // minimum answers in a level before it can count as mastered
  XP: {1: 10, 2: 20, 3: 30},   // XP for a correct answer by difficulty
  PER_LEVEL: 12,               // questions to generate per level
  BATCH: 6,                    // questions per AI request (the server allows up to 12). Bigger = fewer requests (saves OpenRouter's daily quota) but slower each; lower it if you see timeouts
  RETRIES: 3,                  // attempts per AI request
  LANG: 'English',             // language requested from the AI
  SUPABASE_URL: 'https://gfpjampohdicxzotwyom.supabase.co',            
  SUPABASE_KEY: 'sb_publishable_RR6SyFCiCXVOodnRCfEV6Q_ripXbC1b',
  API: '/api/generate',
  KEY: 'cquest.v1',
  DRAFT: 'cquest.draft'
};
 
