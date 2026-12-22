// C Quest · js/util.js
// Small helpers used everywhere: DOM lookup, escaping, dates, downloads, participant codes.
// Plain script 2 of 14. Scripts share one scope and are loaded by index.html in this order,
// so this file may rely on the files before it. See README.md.

/* ============ helpers ============ */
const $ = s => document.querySelector(s), app = $('#app');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const day = off => { const d = new Date(); d.setDate(d.getDate() + off); return d.toLocaleDateString('en-CA'); };
const say = s => { const e = $('#msg'); if (e) e.textContent = s; };
const dl = (name, text, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], {type})); a.download = name; a.click(); };
// Pseudonymous participant code: 12 random characters, no personal data.
const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => ALPHA[b % ALPHA.length]).join('');
const fmt = c => c.replace(/(.{4})(?=.)/g, '$1-');
 
