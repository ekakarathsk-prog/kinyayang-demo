// Entry point — ประกอบทุกส่วนเข้ากับ state กลาง
import { state, ui, api, on, emit, load } from './core/store.js';
import * as A from './core/actions.js';
import { initAudio, play } from './core/audio.js';
import { initStage } from './three/stage.js';

const $ = (s) => document.querySelector(s);

function bootError(e) {
  console.error(e);
  const el = $('#boot-error');
  el.hidden = false;
  el.textContent = `เกิดข้อผิดพลาดขณะเริ่มระบบ: ${e?.message || e}\n(หากเปิดไฟล์ตรง ๆ ด้วย file:// ให้รันผ่าน serve.ps1 ตาม README)`;
}

let toastTimer;
api.toast = (text) => {
  const t = $('#toast');
  t.textContent = text;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
};

async function boot() {
  load();
  initAudio();
  initStage();
  const [{ initPhone }, { initScenarios }] = await Promise.all([import('./app/phone.js'), import('./core/scenarios.js')]);
  initPhone();
  initScenarios();

  // ---- nav ----
  const setPane = (p) => {
    $('#experience').dataset.pane = p;
    $('#stage').classList.remove('pip-min');
    document.querySelectorAll('.mobile-switch button').forEach((b) => b.classList.toggle('on', b.dataset.pane === p));
    window.dispatchEvent(new Event('resize'));
  };
  api.setPane = setPane;
  if (window.innerWidth <= 600) setPane('app'); // เปิดบนโทรศัพท์: แอปเต็มจอทันที
  $('#pip-expand').addEventListener('click', () => setPane('device'));
  $('#pip-min').addEventListener('click', () => { $('#stage').classList.toggle('pip-min'); window.dispatchEvent(new Event('resize')); });
  document.querySelectorAll('.mobile-switch button').forEach((b) => b.addEventListener('click', () => setPane(b.dataset.pane)));
  document.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => {
    const go = b.dataset.go;
    if (go === 'device') { setPane('device'); api.setMode('exterior'); }
    if (go === 'inside') { setPane('device'); api.setMode('xray'); }
    if (go === 'app') { setPane('app'); api.nav('home'); const p = $('#phone'); p.classList.remove('nudge'); void p.offsetWidth; p.classList.add('nudge'); }
    if (go === 'try') { const s = $('#scenario'); s.classList.remove('nudge'); void s.offsetWidth; s.classList.add('nudge'); api.toast('เลือกสถานการณ์ด้านล่าง แล้วกดเล่น ▶'); }
  }));
  $('#btn-tour').addEventListener('click', () => api.startTour());
  $('#btn-sound').addEventListener('click', () => {
    ui.muted = !ui.muted;
    $('#btn-sound').innerHTML = `<i data-lucide="${ui.muted ? 'volume-x' : 'volume-2'}"></i>`;
    window.lucide?.createIcons();
    if (!ui.muted) play('tap');
  });
  $('#btn-full').addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.().catch(() => api.toast('เบราว์เซอร์นี้ไม่อนุญาตโหมดเต็มจอ'));
  });

  // ---- simulated clock: 1 นาทีจำลองทุก 6 วินาทีจริง (คูณด้วยความเร็ว) ----
  let acc = 0;
  setInterval(() => {
    if (api.runnerPaused?.()) return;
    acc += state.simulation.speed;
    if (acc >= 6) {
      acc = 0;
      if (state.simulation.time < 1439) A.advance(1);
      const dv = state.device;
      if (!dv.charging && dv.battery > 5) { dv.battery -= 1; emit('BATTERY_CHANGED'); }
      else if (dv.charging && dv.battery < 100) { dv.battery += 1; emit('BATTERY_CHANGED'); }
    }
  }, 1000);

  on('CAMERA_FAILED', ({ text }) => api.toast(text));
  window.lucide?.createIcons();
  // เผื่อการทดสอบอัตโนมัติ / ต่อยอด
  window.kinyayang = { state, ui, api, actions: A, emit };
}

boot().catch(bootError);
window.addEventListener('error', (e) => { if (!window.kinyayang) bootError(e.error || e.message); });
