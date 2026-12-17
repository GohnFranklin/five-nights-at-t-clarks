const PROGRESS_KEY = "tclarks.progress.v1";
const SETTINGS_KEY = "tclarks.settings.v1";
const memoryStorage = new Map();
export const DEFAULT_SETTINGS = {
  master: .8, voice: .78, sfx: .76, ambient: .22, brightness: 1, fullscreen: false, reduceFlashing: true,
  customNight: { tclark: 6, tack: 6, kelly: 6, bonomi: 6 }
};
export const DEFAULT_PROGRESS = { hasSave: false, completedNight: 0, unlockedNight: 1, currentNight: 1, finalComplete: false, introSeen: false };
export const SAVE_FORMAT = "five-nights-at-tclarks-save";

function readStored(key) {
  try {
    const value = window.localStorage.getItem(key);
    if (value !== null) memoryStorage.set(key, value);
    return value ?? memoryStorage.get(key) ?? null;
  } catch {
    return memoryStorage.get(key) ?? null;
  }
}

function writeStored(key, value) {
  const serialized = JSON.stringify(value);
  memoryStorage.set(key, serialized);
  try { window.localStorage.setItem(key, serialized); } catch {}
}

const clamp = (value, min, max, fallback) => Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;

export function sanitizeSettings(value = {}) {
  const custom = value.customNight && typeof value.customNight === "object" ? value.customNight : {};
  return {
    master: clamp(value.master, 0, 1, DEFAULT_SETTINGS.master),
    voice: clamp(value.voice, 0, 1, DEFAULT_SETTINGS.voice),
    sfx: clamp(value.sfx, 0, 1, DEFAULT_SETTINGS.sfx),
    ambient: clamp(value.ambient, 0, 1, DEFAULT_SETTINGS.ambient),
    brightness: clamp(value.brightness, .65, 1.2, DEFAULT_SETTINGS.brightness),
    fullscreen: value.fullscreen === true,
    reduceFlashing: value.reduceFlashing !== false,
    customNight: {
      tclark: Math.round(clamp(custom.tclark, 0, 20, DEFAULT_SETTINGS.customNight.tclark)),
      tack: Math.round(clamp(custom.tack, 0, 20, DEFAULT_SETTINGS.customNight.tack)),
      kelly: Math.round(clamp(custom.kelly, 0, 20, DEFAULT_SETTINGS.customNight.kelly)),
      bonomi: Math.round(clamp(custom.bonomi, 0, 20, DEFAULT_SETTINGS.customNight.bonomi))
    }
  };
}

export function sanitizeProgress(value = {}) {
  const completedNight = Number.isInteger(value.completedNight) ? Math.min(5, Math.max(0, value.completedNight)) : 0;
  const finalComplete = value.finalComplete === true && completedNight >= 5;
  return {
    hasSave: value.hasSave === true,
    completedNight,
    unlockedNight: Math.min(5, Math.max(1, Number.isInteger(value.unlockedNight) ? value.unlockedNight : 1)),
    currentNight: Math.min(5, Math.max(1, Number.isInteger(value.currentNight) ? value.currentNight : 1)),
    finalComplete,
    introSeen: value.introSeen === true
  };
}

export function loadSettings() {
  try { return sanitizeSettings(JSON.parse(readStored(SETTINGS_KEY) || "{}")); }
  catch { return { ...DEFAULT_SETTINGS }; }
}

export function saveSettings(value) { writeStored(SETTINGS_KEY, sanitizeSettings(value)); }

export function loadProgress() {
  try {
    const value = JSON.parse(readStored(PROGRESS_KEY) || "null");
    return value?.hasSave ? sanitizeProgress(value) : { ...DEFAULT_PROGRESS };
  } catch { return { ...DEFAULT_PROGRESS }; }
}

export function saveProgress(value) { writeStored(PROGRESS_KEY, sanitizeProgress(value)); }

export function freshProgress() {
  return { hasSave: true, completedNight: 0, unlockedNight: 1, currentNight: 1, finalComplete: false, introSeen: false };
}

export function makeSaveBundle(progress, settings) {
  return {
    format: SAVE_FORMAT,
    version: 1,
    exportedAt: new Date().toISOString(),
    progress: sanitizeProgress(progress),
    settings: sanitizeSettings(settings)
  };
}

export function validateSaveBundle(value) {
  if (!value || typeof value !== "object" || value.format !== SAVE_FORMAT || value.version !== 1) return null;
  if (!value.progress || typeof value.progress !== "object" || !value.settings || typeof value.settings !== "object") return null;
  const p = value.progress;
  if (typeof p.hasSave !== "boolean" || !Number.isInteger(p.completedNight) || p.completedNight < 0 || p.completedNight > 5
      || !Number.isInteger(p.unlockedNight) || p.unlockedNight < 1 || p.unlockedNight > 5
      || !Number.isInteger(p.currentNight) || p.currentNight < 1 || p.currentNight > 5
      || typeof p.finalComplete !== "boolean" || typeof p.introSeen !== "boolean") return null;
  const s = value.settings;
  for (const key of ["master", "voice", "sfx", "ambient", "brightness"]) {
    if (typeof s[key] !== "number" || !Number.isFinite(s[key])) return null;
  }
  if (typeof s.fullscreen !== "boolean") return null;
  if (s.reduceFlashing !== undefined && typeof s.reduceFlashing !== "boolean") return null;
  if (s.customNight !== undefined) {
    if (!s.customNight || typeof s.customNight !== "object") return null;
    for (const key of ["tclark", "tack", "kelly", "bonomi"]) {
      if (typeof s.customNight[key] !== "number" || !Number.isFinite(s.customNight[key]) || s.customNight[key] < 0 || s.customNight[key] > 20) return null;
    }
  }
  return { progress: sanitizeProgress(p), settings: sanitizeSettings(s) };
}
