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

/** Collect the readable text inside an element: headings, paragraphs, labels, list items, marked lines. */
export function readableText(el) {
  const parts = [];
  const sel = '[data-say], h1, h2, h3, p, li, legend, label, .term';
  el.querySelectorAll(sel).forEach((n) => {
    if (n.closest('[data-nosay]')) return;
    const outer = n.parentElement && n.parentElement.closest(sel);
    if (outer && el.contains(outer)) return; // already read as part of a bigger line
    const t = (n.getAttribute('data-say') || n.textContent || '').trim();
    if (t) parts.push(t);
  });
  return parts.join('. ').replace(/\.\s*\./g, '.');
}
