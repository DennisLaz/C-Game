// C Quest · js/materials.js
// Study material as students see it (video player, code viewer, links).
// Plain script 8 of 15. Scripts share one scope and are loaded by index.html in this order,
// so this file may rely on the files before it. See README.md.

/* ============ study material (student side) ============ */
const CODE_EXT = /\.(c|h|cpp|hpp|cc|py|java|js|ts|cs|go|rs|rb|php|sh|sql|html|css|json|xml|txt|md)$/i;
const safeUrl = u => /^https?:\/\//i.test(u || '') ? u : '#';
const fileUrl = m => db.storage.from('materials').getPublicUrl(m.path).data.publicUrl;
// Turn a YouTube or Vimeo address into an embeddable player address (null if it is neither).
function embedUrl(u) {
  let m = String(u).match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/);
  if (m) return 'https://www.youtube-nocookie.com/embed/' + m[1];
  m = String(u).match(/vimeo\.com\/(?:video\/)?(\d+)/);
  return m ? 'https://player.vimeo.com/video/' + m[1] : null;
}
const icon = m => m.kind === 'video' ? '🎬' : m.kind === 'link' ? '🔗' : /pdf/i.test(m.mime || m.path || '') ? '📄' : CODE_EXT.test(m.path || '') ? '💻' : '📎';

function materialsView(lec, back) {
  app.innerHTML = `<div class="card"><b>Study material · ${esc(lec.name)}</b>
    ${lec.materials.map((m, i) => `<div class="rv"><button class="p" data-i="${i}">${icon(m)} Open</button><span class="grow">${esc(m.title)}</span></div>`).join('')}
    <div class="row"><button id="mback">Back</button></div></div><div id="mview"></div>`;
  $('#mback').onclick = back;
  app.querySelectorAll('[data-i]').forEach(b => b.onclick = () => openMaterial(lec.materials[+b.dataset.i]));
}

// Videos play in the page, code files are shown in the page, everything else opens in a new tab.
async function openMaterial(m) {
  const box = $('#mview'), url = safeUrl(m.kind === 'file' ? fileUrl(m) : m.url);
  const open = `<a class="btn" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Open in a new tab ↗</a>`;
  const embed = m.kind === 'video' ? embedUrl(m.url) : null;
  if (embed) box.innerHTML = `<div class="card"><b>${esc(m.title)}</b><br><br><iframe src="${esc(embed)}" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" style="width:100%;aspect-ratio:16/9;border:0;border-radius:8px"></iframe><div class="row">${open}</div></div>`;
  else if (m.kind === 'file' && CODE_EXT.test(m.path) && (m.size || 0) < 300000) {
    box.innerHTML = `<div class="card"><b>${esc(m.title)}</b><p class="mute">Loading...</p></div>`;
    try {
      const txt = await (await fetch(url)).text();
      box.innerHTML = `<div class="card"><b>${esc(m.title)}</b><pre>${esc(txt)}</pre><div class="row">${open}</div></div>`;
    } catch { box.innerHTML = `<div class="card"><b>${esc(m.title)}</b><div class="row">${open}</div></div>`; }
  } else box.innerHTML = `<div class="card"><b>${esc(m.title)}</b><p class="mute">${m.kind === 'link' ? 'This opens in a new tab.' : 'PDFs and other files open in a new tab.'}</p><div class="row">${open}</div></div>`;
  box.scrollIntoView({behavior: 'smooth'});
}
