// C Quest · js/format.js
// How code and text are presented: lays out one-line code snippets over several lines, pulls code out of
// question text into its own frame, and renders `inline code` and ``` code blocks ```.
// Plain script 3 of 15. Scripts share one scope and are loaded by index.html in this order,
// so this file may rely on the files before it. See README.md.

const BRACE_LANGS = ['C', 'C++', 'Java', 'JavaScript'];

// Index of the "}" that closes the "{" at position i (strings are skipped).
function closeOf(s, i) {
  let d = 0, q = '';
  for (let k = i; k < s.length; k++) {
    const ch = s[k];
    if (q) { if (ch === '\\') k++; else if (ch === q) q = ''; }
    else if (ch === '"' || ch === "'") q = ch;
    else if (ch === '{') d++;
    else if (ch === '}' && --d === 0) return k;
  }
  return s.length - 1;
}

// Lays out a snippet that was written on ONE line (C, C++, Java, JavaScript). Code that already has line
// breaks, other languages (Python depends on its own line breaks) and code with // comments are left alone.
function prettyCode(code, language) {
  if (!BRACE_LANGS.includes(language) || code.includes('\n') || !/[;{}]/.test(code) || code.includes('//')) return code;
  const IND = '    ', n = code.length, blocks = [];
  let out = '', line = '', lineIndent = 0, paren = 0, quote = '', i = 0;
  const ind = () => { const top = blocks[blocks.length - 1]; return blocks.length + (top && top.lab ? 1 : 0); };
  const add = s => { if (!line && !/\S/.test(s)) return; if (!line) lineIndent = ind(); line += s; };
  const nl = () => { const t = line.trim(); if (t) out += IND.repeat(lineIndent) + t + '\n'; line = ''; };
  while (i < n) {
    const c = code[i];
    if (quote) { add(c); if (c === '\\' && i + 1 < n) add(code[++i]); else if (c === quote) quote = ''; i++; continue; }
    if (c === '"' || c === "'") { quote = c; add(c); i++; continue; }
    if (c === '/' && code[i + 1] === '*') { const e = code.indexOf('*/', i + 2), end = e < 0 ? n : e + 2; add(code.slice(i, end)); i = end; continue; }
    if (c === '#' && !line.trim()) {
      const m = code.slice(i).match(/^#\s*include\s*(<[^>]*>|"[^"]*")/);
      if (m) { add(m[0]); i += m[0].length; nl(); continue; }
    }
    if (/\s/.test(c)) { if (line && !line.endsWith(' ')) add(' '); i++; continue; }
    if (c === '(') paren++; else if (c === ')') paren = Math.max(0, paren - 1);
    if (paren > 0) { add(c); i++; continue; }              // never break inside ( ... ), e.g. for (a; b; c)
    const top = blocks[blocks.length - 1];
    if (!line.trim() && top && top.sw) {                    // case X: / default:
      const m = code.slice(i).match(/^(case\b[^:;{}]*?|default)\s*:(?!:)/);
      if (m) { top.lab = false; add(m[0].replace(/\s+/g, ' ')); nl(); top.lab = true; i += m[0].length; continue; }
    }
    if (c === ';') { add(';'); nl(); i++; continue; }
    if (c === '{') {
      if (line.trimEnd().endsWith('=')) { const e = closeOf(code, i); add(code.slice(i, e + 1).replace(/\s+/g, ' ')); i = e + 1; continue; } // = { 1, 2, 3 }
      const sw = /\bswitch\s*\(.*\)\s*$/.test(line);
      add((line && !line.endsWith(' ') ? ' ' : '') + '{'); nl(); blocks.push({sw, lab: false}); i++; continue;
    }
    if (c === '}') {
      nl(); blocks.pop(); add('}');
      const rest = code.slice(i + 1).trimStart();
      if (/^(else\b|while\s*\([^;{]*\)\s*;|;|,|\))/.test(rest)) { if (/^(else|while)/.test(rest)) add(' '); i++; continue; } // "} else", "} while (x);", "};"
      nl(); i++; continue;
    }
    add(c); i++;
  }
  nl();
  return out.trimEnd();
}

// Code the AI wrote inside the question text, e.g. "What does this print? int x = 5; if (...) {...}".
// Only matches when the code runs to the very end of the text; anything less clear-cut is left alone.
const INLINE_CODE = /^([\s\S]*?[?:.])\s+((?:#include|int|long|short|char|float|double|void|unsigned|const|if|for|while|do|switch|return|printf|scanf)\b[\s\S]*[;}])\s*$/;

// One place that tidies a question's prompt and code before it is stored or shown.
const FENCE = /```[\w+#-]*\n?([\s\S]*?)```/g;
const squash = x => x.replace(/\s+/g, '');
// Finds `code` at the very END of some text, however its spaces and line breaks were laid out.
const trailingCopy = code => new RegExp('\\s*' + [...squash(code)].map(ch => ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s*') + '\\s*$');

function normQ(prompt, code, language) {
  prompt = String(prompt || ''); code = String(code || '');
  // models sometimes double-escape line breaks, so they arrive as the two characters \ and n
  if (!code.includes('\n') && code.includes('\\n')) code = code.replace(/\\n/g, '\n').replace(/\\t/g, '    ');
  // code written inside the question text (usually in ``` fences): it belongs in the code frame, shown once
  const fences = [...prompt.matchAll(FENCE)];
  if (!code.trim() && fences.length) code = fences[0][1].trim();
  if (code.trim()) {
    prompt = prompt.replace(FENCE, (m, c) => squash(c) === squash(code) ? '' : m);                      // a fenced copy of the code
    if (code.includes('\n') || (code.length > 30 && /[;{]/.test(code))) prompt = prompt.replace(trailingCopy(code), ''); // a plain copy at the end
  }
  prompt = prompt.replace(/\n{3,}/g, '\n\n').trim();
  if (!code.trim() && BRACE_LANGS.includes(language)) {
    const m = prompt.match(INLINE_CODE);
    if (m && /[;{]/.test(m[2])) { prompt = m[1].trim(); code = m[2].trim(); }
  }
  return {prompt, code: prettyCode(code.trim(), language)};
}

// Text from the AI or a teacher: escaped, with `inline code` and ``` fenced code blocks ``` shown properly.
function rich(s) {
  return esc(s)
    .replace(/```[\w+#-]*\n?([\s\S]*?)```/g, (_, c) => `<pre>${c.replace(/\n+$/, '')}</pre>`)
    .replace(/`([^`\n]+)`/g, '<code>$1</code>');
}
