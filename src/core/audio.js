// Web Audio — เสียงสังเคราะห์ทั้งหมด ไม่มีไฟล์เสียงภายนอก
import { state, ui, on } from './store.js';

let ctx = null;
let unlocked = false;
window.addEventListener('pointerdown', () => { unlocked = true; }, { once: true, capture: true });

function ac() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, start, dur, { type = 'sine', gain = 0.18, slide = 0 } = {}) {
  const a = ac();
  const o = a.createOscillator();
  const g = a.createGain();
  const t = a.currentTime + start;
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.05);
}

const REMINDERS = {
  chime: (v) => { [659, 784, 988].forEach((f, i) => tone(f, i * 0.22, 0.5, { gain: 0.22 * v })); [659, 784, 988].forEach((f, i) => tone(f, 1 + i * 0.22, 0.5, { gain: 0.22 * v })); },
  bell: (v) => { [1046, 1318].forEach((f, i) => tone(f, i * 0.35, 0.9, { type: 'triangle', gain: 0.25 * v })); },
  soft: (v) => { [523, 659].forEach((f, i) => tone(f, i * 0.4, 0.7, { gain: 0.2 * v })); },
};

export function play(name) {
  if (ui.muted || !unlocked) return;
  const v = state.device.volume / 100;
  try {
    switch (name) {
      case 'tap': tone(880, 0, 0.07, { gain: 0.08 }); break;
      case 'confirm': tone(784, 0, 0.14, { gain: 0.16 * v }); tone(1175, 0.12, 0.28, { gain: 0.16 * v }); break;
      case 'ready': [784, 988, 1175].forEach((f, i) => tone(f, i * 0.13, 0.35, { gain: 0.18 * v })); break;
      case 'reminder': (REMINDERS[state.device.reminderSound] || REMINDERS.chime)(Math.max(0.05, v)); break;
      case 'alert': for (let i = 0; i < 4; i++) tone(i % 2 ? 740 : 988, i * 0.22, 0.2, { type: 'square', gain: 0.1 * Math.max(0.3, v) }); break;
      case 'error': tone(220, 0, 0.22, { type: 'sawtooth', gain: 0.1 * Math.max(0.3, v) }); tone(180, 0.2, 0.3, { type: 'sawtooth', gain: 0.1 * Math.max(0.3, v) }); break;
      case 'line': tone(1319, 0, 0.12, { gain: 0.12 }); tone(1047, 0.1, 0.25, { gain: 0.12 }); break;
      case 'pill': tone(1800 + Math.random() * 500, 0, 0.05, { type: 'triangle', gain: 0.08 * Math.max(0.3, v) }); break;
      case 'motor': tone(120, 0, 0.5, { type: 'sawtooth', gain: 0.025, slide: 40 }); break;
      case 'lock': tone(300, 0, 0.06, { type: 'square', gain: 0.07 }); tone(200, 0.09, 0.08, { type: 'square', gain: 0.07 }); break;
      case 'shutter': tone(2400, 0, 0.04, { type: 'square', gain: 0.06 }); tone(1600, 0.06, 0.05, { type: 'square', gain: 0.05 }); break;
      case 'voice': for (let i = 0; i < 7; i++) tone(260 + Math.random() * 220, i * 0.16, 0.14, { type: 'triangle', gain: 0.1 * Math.max(0.2, v) }); break;
    }
  } catch { /* audio unavailable */ }
}

export function initAudio() {
  on('MEDICATION_DUE', () => play('reminder'));
  on('DISPENSE_STARTED', () => play('confirm'));
  on('DISPENSE_COMPLETED', () => play('ready'));
  on('DISPENSE_BLOCKED', () => play('error'));
  on('MEDICATION_MISSED', () => play('alert'));
  on('HELP_REQUESTED', () => play('alert'));
  on('REMOTE_ALERT', () => play('reminder'));
  on('VOICE_MESSAGE', () => play('voice'));
  on('MEDICATION_CONFIRMED', () => play('confirm'));
  on(['LOCK_OPENED', 'DOOR_CLOSED'], () => play('lock'));
  on('LINE_NOTIFICATION_CREATED', () => setTimeout(() => play('line'), 350));
}
