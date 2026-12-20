// Read-aloud with the Web Speech API. Quietly does nothing when it isn't available.
export const speechSupported = () => typeof window !== 'undefined' && 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function';

export function speak(text) {
  if (!speechSupported() || !text) return false;
  window.speechSynthesis.cancel();
  const u = new window.SpeechSynthesisUtterance(String(text).replace(/\s+/g, ' ').trim());
  u.rate = 0.95;
  u.pitch = 1.05;
  window.speechSynthesis.speak(u);
  return true;
}

export function stopSpeaking() {
  if (speechSupported()) window.speechSynthesis.cancel();
}

/**
 * Collect the readable text inside an element: headings, paragraphs, labels, list items, marked lines,
 * and the words on choice buttons (game types, chips, checkboxes), so every choice can be heard too.
 */
export function readableText(el) {
  const parts = [];
  const sel = '[data-say], h1, h2, h3, h4, p, li, legend, label, dt, dd, figcaption, .term, button';
  el.querySelectorAll(sel).forEach((n) => {
    if (n.closest('[data-nosay]')) return;
    if (n.matches('button') && (n.dataset.act === 'say' || n.closest('[aria-hidden="true"]'))) return;
    const outer = n.parentElement && n.parentElement.closest(sel);
    if (outer && el.contains(outer)) return; // already read as part of a bigger line
    let t = (n.getAttribute('data-say') || spokenText(n) || '').trim();
    // Icon-only buttons (arrows, symbols) read their label instead.
    if (n.matches('button') && n.getAttribute('aria-label') && !/\p{L}/u.test(t)) t = n.getAttribute('aria-label');
    if (t) parts.push(t);
  });
  return parts.join('. ').replace(/\s+/g, ' ').replace(/([.!?:])\s*\./g, '$1').trim();
}

/** Text of a node with a pause between its parts, so "<b>Runner</b><span>Your hero…</span>" reads "Runner. Your hero…". */
export function spokenText(n) {
  const out = [];
  const walk = (node) => {
    for (const c of node.childNodes) {
      if (c.nodeType === 3) { const t = c.nodeValue.trim(); if (t) out.push({ t, block: false }); }
      else if (c.nodeType === 1) {
        if (c.getAttribute('aria-hidden') === 'true' || c.classList.contains('sr')) continue;
        const start = out.length;
        walk(c);
        if (out.length > start && /^(B|SPAN|SMALL|BR|EM|STRONG)$/.test(c.tagName)) out[out.length - 1].block = true;
      }
    }
  };
  walk(n);
  let s = '';
  out.forEach((x, i) => {
    s += x.t;
    if (i < out.length - 1) s += x.block && !/[.!?:,]$/.test(x.t) ? '. ' : ' ';
  });
  return s;
}
