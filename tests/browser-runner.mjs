// Runs the same suite in a browser with a tiny assert shim. verify_static.py drives this headlessly.
import { defineTests } from './suite.mjs';

class AssertionError extends Error {}
const fmt = (v) => { try { return JSON.stringify(v); } catch { return String(v); } };
const deepEq = (a, b) => {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => deepEq(a[k], b[k]));
};
const assert = {
  ok: (v, msg) => { if (!v) throw new AssertionError(msg || `expected truthy, got ${fmt(v)}`); },
  equal: (a, b, msg) => { if (!Object.is(a, b)) throw new AssertionError(msg || `expected ${fmt(b)}, got ${fmt(a)}`); },
  deepEqual: (a, b, msg) => { if (!deepEq(a, b)) throw new AssertionError(msg || `expected ${fmt(b)}, got ${fmt(a)}`); },
  match: (s, re, msg) => { if (!re.test(s)) throw new AssertionError(msg || `${fmt(s)} does not match ${re}`); },
};

const tests = [];
defineTests((name, fn) => tests.push({ name, fn }), assert);

const list = document.getElementById('results');
let pass = 0, fail = 0;
for (const t of tests) {
  const li = document.createElement('li');
  try { await t.fn(); pass++; li.className = 'pass'; li.textContent = `PASS ${t.name}`; }
  catch (e) { fail++; li.className = 'fail'; li.textContent = `FAIL ${t.name}\n  ${e && e.stack ? e.stack : e}`; }
  list.appendChild(li);
}
const summary = document.getElementById('summary');
summary.textContent = `RESULT pass=${pass} fail=${fail} total=${tests.length}`;
document.documentElement.dataset.done = fail ? 'fail' : 'pass';
