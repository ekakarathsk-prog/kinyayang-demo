// Centralized state store + event bus. ทุกส่วน (3D, จอเครื่อง, แอป, LINE) อ่าน state เดียวกันและฟัง event เดียวกัน
import { createInitialState } from '../data/demo.js';

const KEY = 'kinyayang-demo-v3';
const listeners = {};

export const state = createInitialState();
// UI-only state (ไม่บันทึก)
export const ui = { mode: 'exterior', explode: 1, hotspots: true, muted: false, autoRotate: false };
// registry ให้โมดูลต่าง ๆ เรียกหากันโดยไม่ import วน
export const api = {};

export function on(types, fn) {
  (Array.isArray(types) ? types : [types]).forEach((t) => (listeners[t] ??= []).push(fn));
}

export function emit(type, payload = {}) {
  for (const key of [type, '*']) {
    for (const fn of listeners[key] || []) {
      try { fn(payload, type); } catch (e) { console.error('[event]', type, e); }
    }
  }
  scheduleSave();
}

let saveTimer;
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage unavailable */ }
  }, 250);
}

function sanitize() {
  Object.assign(state.device, { dispensing: false, doorOpen: false, locked: true, helpActive: false, flash: null, restarting: false, error: null, screen: 'home' });
  Object.assign(state.camera, { active: false, connecting: false, privacyLight: false, talking: false, pan: 0, tilt: 0, zoom: 1, microphone: false });
  state.refill = { active: false, authPending: false, selected: null, removed: null, done: [] };
}

export function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved && saved.v === state.v) { Object.assign(state, saved); sanitize(); }
  } catch { /* ignore corrupted state */ }
}

export function resetState() {
  const fresh = createInitialState();
  for (const k of Object.keys(state)) delete state[k];
  Object.assign(state, fresh);
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
  emit('RESET');
}

export const toMin = (s) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
export const fmt = (m) => {
  m = ((Math.round(m) % 1440) + 1440) % 1440;
  return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
};
export const uid = () => Math.random().toString(36).slice(2, 9);

// วันที่จำลอง: วันนี้ + offset
export function simDate(off = 0) {
  const d = new Date();
  d.setDate(d.getDate() + off + (state.simulation.day || 0));
  return d;
}
const TH_M = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
export const TH_D = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];
export const thDate = (d) => `${d.getDate()} ${TH_M[d.getMonth()]}`;
