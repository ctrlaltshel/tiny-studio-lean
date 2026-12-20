// One saved project at a time, in localStorage. Works with any Storage-like object for tests.
import { createProject, VERSION, reconcile } from './state.js';

export const STORAGE_KEY = 'tiny-studio-project-v1';
/** Test runs (?smoke=… in the URL) use their own key, so they can never erase a kid's saved project. */
export const SMOKE_KEY = `${STORAGE_KEY}-smoke`;
export const storageKeyFor = (search = '') => (new URLSearchParams(search).has('smoke') ? SMOKE_KEY : STORAGE_KEY);

export function serialize(project) {
  return JSON.stringify({ app: 'tiny-studio', version: VERSION, project });
}

function merge(base, saved) {
  if (Array.isArray(base)) return Array.isArray(saved) ? saved : base;
  if (base && typeof base === 'object') {
    const out = { ...base };
    if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
      for (const k of Object.keys(saved)) out[k] = k in base ? merge(base[k], saved[k]) : saved[k];
    }
    return out;
  }
  return saved === undefined ? base : saved;
}

/** Parse saved text back into a project, filling in anything missing. Returns null if unusable. */
export function deserialize(text) {
  try {
    const data = JSON.parse(text);
    if (!data || data.app !== 'tiny-studio' || data.version !== VERSION || typeof data.project !== 'object') return null;
    const p = merge(createProject(), data.project);
    if (!Array.isArray(p.levels) || p.levels.length !== 3) p.levels = createProject().levels;
    return reconcile(p);
  } catch {
    return null;
  }
}

export function saveProject(storage, project, key = STORAGE_KEY) {
  try { storage.setItem(key, serialize(project)); return true; } catch { return false; }
}
export function loadProject(storage, key = STORAGE_KEY) {
  try {
    const text = storage.getItem(key);
    return text ? deserialize(text) : null;
  } catch { return null; }
}
export function clearProject(storage, key = STORAGE_KEY) {
  try { storage.removeItem(key); } catch { /* ignore */ }
}
