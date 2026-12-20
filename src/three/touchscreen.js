// จอสัมผัสวงรี: วาดบน CanvasTexture และรับการแตะผ่าน Raycaster + UV
import * as THREE from 'three';
import { state, fmt } from '../core/store.js';
import * as A from '../core/actions.js';
import { play } from '../core/audio.js';

const W = 640, H = 800, CX = 320;
const C = { cyan: '#00F5E1', ivory: '#FAF8F0', dim: '#8fa5a0', gold: '#D4AA54', red: '#ff6b61', green: '#6fd39a', bg: '#020607' };
const FONT = '"IBM Plex Sans Thai","Noto Sans Thai",Inter,sans-serif';
const seg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('th', { granularity: 'word' }) : null;
const SHORT = { pending: 'รอ', due: 'ถึงเวลา', dispensed: 'จ่ายแล้ว', picked: 'หยิบแล้ว', confirmed: 'ทานแล้ว', missed: 'ยังไม่รับ' };

export function screenMode() {
  const dv = state.device;
  if (dv.restarting) return 'restart';
  if (dv.helpActive) return 'help';
  if (dv.doorOpen) return 'door';
  if (dv.dispensing) return 'dispensing';
  if (state.camera.talking) return 'talk';
  const d = A.curDose();
  if (d?.status === 'dispensed') return 'ready';
  if (d?.status === 'picked') return 'confirm';
  if (!dv.cupPresent) return 'nocup';
  if (d?.status === 'due') return 'due';
  if (state.medication.schedule.some((x) => x.status === 'missed')) return 'missed';
  if (dv.error) return 'error';
  return 'standby';
}

export function createTouchscreen() {
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  let regions = [];
  let ripple = null;

  const text = (s, x, y, size, color = C.ivory, weight = 500, align = 'center') => {
    g.font = `${weight} ${size}px ${FONT}`;
    g.fillStyle = color; g.textAlign = align; g.textBaseline = 'middle';
    g.fillText(s, x, y);
  };
  const wrap = (s, maxW, size, weight = 600) => {
    g.font = `${weight} ${size}px ${FONT}`;
    const words = seg ? [...seg.segment(s)].map((x) => x.segment) : s.split(/(\s+)/);
    const lines = []; let cur = '';
    for (const w of words) {
      if (g.measureText(cur + w).width > maxW && cur) { lines.push(cur.trim()); cur = w; } else cur += w;
    }
    if (cur.trim()) lines.push(cur.trim());
    return lines;
  };
  const rrect = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
  const button = (label, x, y, w, h, act, arg, { fill = 'rgba(0,245,225,0.1)', stroke = 'rgba(0,245,225,0.55)', color = C.ivory, size = 30 } = {}) => {
    rrect(x, y, w, h, Math.min(h / 2, 26));
    g.fillStyle = fill; g.fill();
    g.strokeStyle = stroke; g.lineWidth = 2.5; g.stroke();
    text(label, x + w / 2, y + h / 2 + 2, size, color, 600);
    regions.push({ x, y, w, h, act, arg });
  };

  function statusBar() {
    const dv = state.device;
    // wifi
    g.lineWidth = 4; g.lineCap = 'round';
    g.strokeStyle = dv.online ? C.ivory : C.red;
    for (let i = 1; i <= 3; i++) { g.beginPath(); g.arc(238, 132, i * 9, -Math.PI * 0.75, -Math.PI * 0.25); g.stroke(); }
    if (!dv.online) { g.beginPath(); g.moveTo(218, 100); g.lineTo(258, 136); g.stroke(); }
    // battery
    g.strokeStyle = C.ivory; g.lineWidth = 3;
    rrect(368, 108, 46, 24, 5); g.stroke();
    g.fillStyle = C.ivory; g.fillRect(416, 115, 4, 10);
    g.fillStyle = dv.battery < 25 ? C.red : dv.charging ? C.green : C.gold;
    g.fillRect(372, 112, 38 * (dv.battery / 100), 16);
    text(`${dv.battery}%`, 330, 121, 24, C.dim, 500);
    if (state.camera.active) { g.fillStyle = '#ff3b30'; g.beginPath(); g.arc(282, 121, 7, 0, 7); g.fill(); }
  }

  function home(t) {
    const m = screenMode();
    const dv = state.device;
    const d = A.curDose(), nx = A.nextDose();
    const missed = state.medication.schedule.find((x) => x.status === 'missed');
    const cfg = {
      standby: { msg: nx ? `มื้อถัดไป ${nx.label} ${nx.time} น.` : 'วันนี้รับยาครบทุกมื้อแล้ว', label: 'แตะรับยา', color: '#cfd8d6', act: 'dispense' },
      due: { msg: 'ถึงเวลารับยาแล้วค่ะ', sub: d && `มื้อ${d.label} • ${A.doseItems(d.id).reduce((n, s) => n + Math.min(s.perDose, s.qty), 0)} เม็ด`, label: 'แตะรับยา', color: '#ffffff', pulse: true, act: 'dispense' },
      dispensing: { msg: 'กำลังจัดยา', sub: 'กรุณารอสักครู่', label: '', color: C.cyan, spin: true },
      ready: { msg: 'ยาพร้อมแล้ว', sub: 'กรุณาหยิบถ้วยยา', label: 'ยาพร้อม', color: C.gold, pulse: true, act: 'cup' },
      nocup: { msg: 'กรุณาวางถ้วยยา', sub: 'ยังไม่พบถ้วยยาในช่องรับยา', label: 'วางถ้วย', color: C.red, act: 'cup' },
      confirm: { msg: 'รับถ้วยยาแล้ว', sub: dv.cupPresent ? 'ทานยาแล้วใช่ไหมคะ' : 'ทานยาแล้วกดยืนยัน แล้ววางถ้วยคืนนะคะ', label: 'ทานยาแล้ว', color: C.green, pulse: true, act: 'confirm' },
      missed: { msg: missed ? `เลยเวลายามื้อ${missed.label}แล้วค่ะ` : '', sub: 'แตะเพื่อรับยาตอนนี้', label: 'แตะรับยา', color: C.red, pulse: true, act: 'dispense' },
      door: { msg: 'กรุณาปิดฝาเติมยา', sub: 'ฝาเติมยาเปิดอยู่ หยุดจ่ายยาชั่วคราว', label: 'ฝาเปิดอยู่', color: C.gold, act: 'dispense' },
      help: { msg: 'ขอความช่วยเหลือแล้ว', sub: 'กำลังแจ้งลูก… (สาธิต)', label: 'ยกเลิก', color: C.red, pulse: true, act: 'helpCancel' },
      talk: { msg: 'ลูกกำลังพูดกับแม่', sub: 'ฟังเสียงจากลำโพงได้เลยค่ะ', label: '', color: C.cyan, wave: true },
      restart: { msg: 'กำลังเริ่มระบบใหม่', sub: 'กรุณารอสักครู่', label: '', color: C.dim, spin: true },
      error: { msg: dv.error || 'เกิดข้อผิดพลาด', sub: 'กรุณาแจ้งผู้ดูแล', label: 'ลองใหม่', color: C.red, act: 'dispense' },
    }[m];
    statusBar();
    text(fmt(state.simulation.time), CX, 205, 92, C.ivory, 300);
    const lines = wrap(cfg.msg, 470, 34);
    lines.slice(0, 2).forEach((l, i) => text(l, CX, 278 + i * 40, 34, m === 'missed' || m === 'help' || m === 'nocup' ? C.red : C.ivory, 600));
    if (cfg.sub && lines.length < 2) text(cfg.sub, CX, 320, 24, C.dim, 400);
    // central button
    const cy = 490, pulse = cfg.pulse ? 0.5 + 0.5 * Math.sin(t * 3.2) : 0;
    const r = 128 + pulse * 6;
    g.save();
    g.shadowColor = cfg.color; g.shadowBlur = 18 + pulse * 36;
    g.strokeStyle = cfg.color; g.lineWidth = 7;
    g.beginPath(); g.arc(CX, cy, r, 0, 7); g.stroke();
    g.restore();
    const grad = g.createRadialGradient(CX, cy, 20, CX, cy, r);
    grad.addColorStop(0, 'rgba(255,255,255,0.01)');
    grad.addColorStop(1, `rgba(255,255,255,${0.03 + pulse * 0.08})`);
    g.fillStyle = grad; g.beginPath(); g.arc(CX, cy, r - 4, 0, 7); g.fill();
    if (cfg.spin) {
      g.strokeStyle = C.ivory; g.lineWidth = 9; g.lineCap = 'round';
      g.beginPath(); g.arc(CX, cy, 78, t * 4, t * 4 + 1.6); g.stroke();
      g.beginPath(); g.arc(CX, cy, 78, t * 4 + Math.PI, t * 4 + Math.PI + 1.6); g.stroke();
    } else if (cfg.wave) {
      for (let i = -4; i <= 4; i++) { const h = 22 + 50 * Math.abs(Math.sin(t * 7 + i * 0.9)); g.fillStyle = C.cyan; rrect(CX + i * 24 - 6, cy - h / 2, 12, h, 6); g.fill(); }
    } else text(cfg.label, CX, cy + 2, 46, C.ivory, 600);
    if (cfg.act) regions.push({ x: CX - 135, y: cy - 135, w: 270, h: 270, act: cfg.act });
    // bottom
    const low = A.lowSlots()[0];
    if (!dv.online) text('ออฟไลน์ • เตือนตามเวลาได้ปกติ', CX, 650, 22, C.red, 500);
    else if (low) text(`ยาคงเหลือใกล้หมด (ช่อง ${low.slot})`, CX, 650, 22, C.gold, 500);
    else if (state.camera.active) text('กล้องเปิดอยู่ • ลูกกำลังดูอยู่', CX, 650, 22, '#ff8a80', 500);
    button('เมนู', CX - 90, 676, 180, 60, 'page', 'menu', { size: 28 });
  }

  const MENU = [['แตะรับยา', 'home'], ['ตารางยา', 'schedule'], ['ยามื้อถัดไป', 'next'], ['ประวัติ', 'history'], ['ระดับเสียง', 'volume'], ['ความสว่าง', 'brightness'], ['Wi-Fi', 'wifi'], ['แบตเตอรี่', 'battery'], ['ขอความช่วยเหลือ', 'help'], ['ตั้งค่า', 'settings']];

  function page(name) {
    const dv = state.device;
    const title = (s) => text(s, CX, 150, 40, C.cyan, 600);
    const back = () => button('กลับ', CX - 90, 676, 180, 60, 'page', name === 'menu' ? 'home' : 'menu', { size: 28 });
    if (name === 'menu') {
      text('เมนู', CX, 118, 34, C.cyan, 600);
      MENU.forEach(([label, p], i) => {
        const col = i % 2, row = Math.floor(i / 2);
        const help = p === 'help';
        button(label, col ? CX + 8 : CX - 238, 160 + row * 98, 230, 82, 'page', p, { size: label.length > 10 ? 24 : 28, fill: help ? 'rgba(217,83,79,0.25)' : undefined, stroke: help ? C.red : undefined });
      });
      return back();
    }
    if (name === 'schedule') {
      title('ตารางยาวันนี้');
      state.medication.schedule.forEach((d, i) => {
        const y = 240 + i * 96;
        const col = d.status === 'missed' ? C.red : d.status === 'confirmed' ? C.green : d.status === 'due' ? C.cyan : C.ivory;
        text(d.time, 150, y, 44, col, 500, 'left');
        text(`มื้อ${d.label}`, 290, y - 14, 30, C.ivory, 600, 'left');
        text(`${A.doseItems(d.id).reduce((n, s) => n + s.perDose, 0)} เม็ด • ${SHORT[d.status]}`, 290, y + 22, 22, C.dim, 400, 'left');
      });
    } else if (name === 'next') {
      title('ยามื้อถัดไป');
      const d = A.curDose() || A.nextDose();
      if (d) {
        text(`มื้อ${d.label}`, CX, 270, 48, C.ivory, 600);
        text(d.time, CX, 370, 110, C.cyan, 300);
        A.doseItems(d.id).slice(0, 4).forEach((s, i) => text(`${s.name} × ${s.perDose}`, CX, 470 + i * 44, 28, C.dim, 500));
      } else text('วันนี้ไม่มีมื้อยาเหลือแล้ว', CX, 380, 32);
    } else if (name === 'history') {
      title('ประวัติการรับยา');
      state.log.filter((l) => ['dispensed', 'picked', 'confirmed', 'missed', 'due'].includes(l.type)).slice(0, 7).forEach((l, i) => {
        text(l.time, 118, 230 + i * 62, 26, C.cyan, 500, 'left');
        text(wrap(l.text, 330, 24)[0], 205, 230 + i * 62, 24, C.ivory, 400, 'left');
      });
    } else if (name === 'volume' || name === 'brightness') {
      const key = name, val = dv[key];
      title(name === 'volume' ? 'ระดับเสียง' : 'ความสว่าง');
      text(`${val}`, CX, 330, 130, C.ivory, 300);
      g.fillStyle = 'rgba(255,255,255,0.12)'; rrect(150, 430, 340, 16, 8); g.fill();
      g.fillStyle = C.cyan; rrect(150, 430, 340 * (val / 100), 16, 8); g.fill();
      button('−', 140, 490, 160, 110, 'adjust', [key, -10], { size: 70 });
      button('+', 340, 490, 160, 110, 'adjust', [key, 10], { size: 70 });
    } else if (name === 'wifi') {
      title('สถานะ Wi-Fi');
      text(dv.online ? 'เชื่อมต่อแล้ว' : 'ไม่ได้เชื่อมต่อ', CX, 320, 52, dv.online ? C.green : C.red, 600);
      text(state.settings.wifi, CX, 400, 32, C.ivory, 500);
      text(dv.online ? 'สัญญาณดี • ส่งข้อมูลให้ลูกได้' : `เก็บเหตุการณ์รอส่ง ${state.queue.length} รายการ`, CX, 470, 26, C.dim, 400);
    } else if (name === 'battery') {
      title('สถานะแบตเตอรี่');
      text(`${dv.battery}%`, CX, 330, 130, dv.battery < 25 ? C.red : C.ivory, 300);
      text(dv.charging ? 'เสียบปลั๊กอยู่ • กำลังชาร์จ' : 'ไฟดับ • ใช้แบตเตอรี่สำรอง', CX, 450, 30, dv.charging ? C.green : C.gold, 500);
      text('แบตสำรองใช้งานได้ประมาณ 12 ชั่วโมง', CX, 510, 24, C.dim, 400);
    } else if (name === 'help') {
      title('ขอความช่วยเหลือ');
      text('กดปุ่มนี้เพื่อแจ้งลูกทันที', CX, 230, 28, C.dim, 400);
      button('ขอความช่วยเหลือ', 120, 300, 400, 220, 'help', null, { fill: 'rgba(217,83,79,0.35)', stroke: C.red, size: 42 });
      text('โหมดสาธิต: ไม่มีการโทรฉุกเฉินจริง', CX, 580, 22, C.dim, 400);
    } else if (name === 'settings') {
      title('ตั้งค่า');
      text(dv.name, CX, 220, 28, C.dim, 500);
      button('ทดสอบเสียงเตือน', 130, 270, 380, 86, 'testSound');
      button('เริ่มระบบใหม่', 130, 380, 380, 86, 'restart');
      button('เติมยา (ผู้ดูแล)', 130, 490, 380, 86, 'refill');
    }
    back();
  }

  function draw(t) {
    regions = [];
    g.fillStyle = C.bg; g.fillRect(0, 0, W, H);
    const bgGrad = g.createRadialGradient(CX, 420, 60, CX, 420, 460);
    bgGrad.addColorStop(0, '#06211f'); bgGrad.addColorStop(1, C.bg);
    g.fillStyle = bgGrad; g.fillRect(0, 0, W, H);
    const dv = state.device;
    const forced = ['restart', 'help', 'dispensing'].includes(screenMode());
    if (dv.screen === 'home' || forced) home(t); else page(dv.screen);
    const f = dv.flash;
    if (f && Date.now() < f.until) {
      const lines = wrap(f.text, 420, 30);
      const hh = 44 + lines.length * 40;
      const col = f.tone === 'ok' ? C.green : f.tone === 'warn' ? C.red : C.cyan;
      rrect(90, 232, 460, hh, 26);
      g.fillStyle = 'rgba(4,16,16,0.96)'; g.fill();
      g.strokeStyle = col; g.lineWidth = 3; g.stroke();
      lines.forEach((l, i) => text(l, CX, 232 + 42 + i * 40, 30, col, 600));
    }
    if (ripple) {
      const k = (performance.now() - ripple.t) / 450;
      if (k < 1) { g.strokeStyle = `rgba(0,245,225,${1 - k})`; g.lineWidth = 5; g.beginPath(); g.arc(ripple.x, ripple.y, 12 + k * 70, 0, 7); g.stroke(); } else ripple = null;
    }
    texture.needsUpdate = true;
  }

  function touch(u, v) {
    const x = u * W, y = (1 - v) * H;
    ripple = { x, y, t: performance.now() };
    const r = [...regions].reverse().find((q) => x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h);
    if (!r) return;
    play('tap');
    const dv = state.device;
    switch (r.act) {
      case 'dispense': A.requestDispense('device'); break;
      case 'cup': A.toggleCup(); break;
      case 'confirm': A.confirmTaken('elder'); break;
      case 'helpCancel': A.ackHelp(); break;
      case 'page': A.deviceScreen(r.arg); break;
      case 'adjust': A.setDevice(r.arg[0], Math.max(r.arg[0] === 'brightness' ? 20 : 0, Math.min(100, dv[r.arg[0]] + r.arg[1]))); if (r.arg[0] === 'volume') play('confirm'); break;
      case 'help': A.requestHelp(); break;
      case 'testSound': play('reminder'); break;
      case 'restart': A.restartDevice(); break;
      case 'refill': A.requestRefill('device'); A.deviceScreen('home'); break;
    }
  }

  return { texture, draw, touch, canvas };
}
