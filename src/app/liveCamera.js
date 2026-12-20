// กล้องสดจำลอง: ฉากบ้านวาดด้วย Canvas (ภาพจำลอง) + Pan/Tilt/Zoom + AI overlay + เสียงสองทาง
import { state, on, emit, fmt, simDate } from '../core/store.js';
import * as A from '../core/actions.js';
import { play } from '../core/audio.js';

const SW = 1280, SH = 800, VW = 800, VH = 520;
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);
const view = { pan: 0, tilt: 0, zoom: 1 };
const trail = [];
export const aiEvents = [];
export const snapshots = [];
let lastPhase = '';
let micStream = null, analyser = null, micData = null;

function handState(time) {
  const T = 14, c = time % T;
  let k = 0, phase = 'rest';
  if (c > 3 && c <= 4.5) phase = 'grasp';
  else if (c > 4.5 && c <= 6.5) { phase = 'raise'; k = ease((c - 4.5) / 2); }
  else if (c > 6.5 && c <= 8) { phase = 'hold'; k = 1; }
  else if (c > 8 && c <= 10) { phase = 'lower'; k = 1 - ease((c - 8) / 2); }
  const rest = { x: 852, y: 588 }, mouth = { x: 748, y: 398 };
  const g = phase === 'grasp' ? ease(Math.min(1, (c - 3) / 0.8)) : phase === 'rest' ? 0 : 1;
  const base = { x: lerp(rest.x + 40, rest.x, g), y: lerp(rest.y + 8, rest.y, g) };
  const H = { x: lerp(base.x, mouth.x, k) + Math.sin(k * Math.PI) * 30, y: lerp(base.y, mouth.y, k) };
  return { H, k, phase, holding: phase !== 'rest' && g > 0.9 };
}

function drawCup(g, x, y, rot = 0, pills = true) {
  g.save(); g.translate(x, y); g.rotate(rot);
  g.fillStyle = '#f7f1e4'; g.strokeStyle = '#d9cfbb'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(-26, -40); g.lineTo(26, -40); g.lineTo(18, 10); g.lineTo(-18, 10); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#e9e0cc'; g.beginPath(); g.ellipse(0, -40, 26, 7, 0, 0, 7); g.fill();
  if (pills) { g.fillStyle = '#f2c94c'; g.beginPath(); g.arc(-7, -41, 5, 0, 7); g.fill(); g.fillStyle = '#f29bb0'; g.beginPath(); g.arc(6, -40, 5, 0, 7); g.fill(); }
  g.restore();
}

function drawScene(g, time, ai) {
  // wall
  const wall = g.createLinearGradient(0, 0, SW, SH);
  wall.addColorStop(0, '#f3e7d2'); wall.addColorStop(1, '#e2cfb3');
  g.fillStyle = wall; g.fillRect(0, 0, SW, SH);
  // window with daylight
  g.fillStyle = '#fff'; g.fillRect(70, 70, 380, 380);
  const sky = g.createLinearGradient(0, 90, 0, 430);
  sky.addColorStop(0, '#cfeaf7'); sky.addColorStop(1, '#f4f9e8');
  g.fillStyle = sky; g.fillRect(90, 90, 340, 340);
  g.fillStyle = '#8dbf7a'; [[140, 400, 80], [250, 420, 95], [370, 395, 85]].forEach(([x, y, r]) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); });
  g.fillStyle = '#6ea65d'; [[200, 430, 60], [330, 440, 70]].forEach(([x, y, r]) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); });
  g.fillStyle = '#fff'; g.fillRect(254, 90, 12, 340); g.fillRect(90, 250, 340, 12);
  g.fillStyle = '#efe0c4'; g.fillRect(60, 430, 400, 22);
  g.fillStyle = 'rgba(240,226,200,0.92)';
  g.beginPath(); g.moveTo(60, 60); g.lineTo(150, 60); g.quadraticCurveTo(120, 260, 75, 450); g.lineTo(60, 450); g.fill();
  g.beginPath(); g.moveTo(460, 60); g.lineTo(370, 60); g.quadraticCurveTo(400, 260, 445, 450); g.lineTo(460, 450); g.fill();
  g.fillStyle = '#b08a5a'; g.fillRect(50, 50, 420, 12);
  // sun rays
  const ray = g.createLinearGradient(260, 250, 760, 700);
  ray.addColorStop(0, 'rgba(255,244,200,0.35)'); ray.addColorStop(1, 'rgba(255,244,200,0)');
  g.fillStyle = ray; g.beginPath(); g.moveTo(90, 90); g.lineTo(430, 90); g.lineTo(980, 800); g.lineTo(240, 800); g.fill();
  // calendar + clock
  g.fillStyle = '#fff'; g.fillRect(540, 110, 90, 110); g.fillStyle = '#c0392b'; g.fillRect(540, 110, 90, 26);
  g.fillStyle = '#333'; g.font = '700 44px Inter'; g.textAlign = 'center'; g.fillText(String(simDate().getDate()), 585, 195);
  g.fillStyle = '#fff'; g.strokeStyle = '#7a5a3a'; g.lineWidth = 6; g.beginPath(); g.arc(1010, 120, 44, 0, 7); g.fill(); g.stroke();
  const tm = state.simulation.time; g.strokeStyle = '#333'; g.lineWidth = 4; g.lineCap = 'round';
  const ha = ((tm / 60) % 12) / 12 * Math.PI * 2 - Math.PI / 2, ma = (tm % 60) / 60 * Math.PI * 2 - Math.PI / 2;
  g.beginPath(); g.moveTo(1010, 120); g.lineTo(1010 + Math.cos(ha) * 22, 120 + Math.sin(ha) * 22); g.stroke();
  g.beginPath(); g.moveTo(1010, 120); g.lineTo(1010 + Math.cos(ma) * 32, 120 + Math.sin(ma) * 32); g.stroke();
  // shelf
  g.fillStyle = '#9a7248'; g.fillRect(900, 330, 340, 16);
  g.fillStyle = '#7d1f1f'; g.beginPath(); g.roundRect(930, 236, 54, 94, 10); g.fill(); g.fillStyle = '#222'; g.fillRect(940, 224, 34, 16);
  g.fillStyle = '#c9c9c9'; g.beginPath(); g.roundRect(1010, 270, 90, 60, 8); g.fill(); g.fillStyle = '#aaa'; g.fillRect(1000, 266, 110, 8);
  g.fillStyle = '#d9a441'; g.beginPath(); g.roundRect(1126, 282, 40, 48, 6); g.fill();
  g.fillStyle = '#b5651d'; g.beginPath(); g.roundRect(1180, 292, 40, 38, 5); g.fill(); g.fillStyle = '#5d9a57'; g.beginPath(); g.arc(1200, 276, 22, 0, 7); g.fill();
  // chair back
  g.fillStyle = '#8a623c'; g.beginPath(); g.roundRect(600, 380, 250, 260, 26); g.fill();
  // ---- woman ----
  const { H, k, phase, holding } = handState(time);
  const blouse = '#9c8fc4';
  g.fillStyle = blouse; g.beginPath(); g.moveTo(590, 640); g.quadraticCurveTo(600, 470, 690, 452); g.lineTo(764, 452); g.quadraticCurveTo(850, 470, 862, 640); g.closePath(); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.5)';
  for (let i = 0; i < 26; i++) { g.beginPath(); g.arc(610 + ((i * 97) % 240), 480 + ((i * 61) % 150), 4, 0, 7); g.fill(); }
  g.fillStyle = '#e3b089'; g.fillRect(704, 404, 46, 56);
  // head
  g.fillStyle = '#dcdcdc'; g.beginPath(); g.arc(727, 300, 88, 0, 7); g.fill();
  g.beginPath(); g.arc(727, 222, 34, 0, 7); g.fill();
  g.fillStyle = '#ebbf98'; g.beginPath(); g.ellipse(727, 340, 72, 84, 0, 0, 7); g.fill();
  g.fillStyle = '#dcdcdc'; g.beginPath(); g.ellipse(727, 276, 74, 36, 0, Math.PI, 0); g.fill();
  g.fillStyle = 'rgba(226,140,120,0.35)'; g.beginPath(); g.arc(685, 368, 15, 0, 7); g.fill(); g.beginPath(); g.arc(769, 368, 15, 0, 7); g.fill();
  const blink = (time % 4.2) < 0.14;
  g.strokeStyle = '#4a3a30'; g.lineWidth = 4; g.lineCap = 'round';
  if (blink) { g.beginPath(); g.moveTo(690, 334); g.lineTo(708, 334); g.moveTo(746, 334); g.lineTo(764, 334); g.stroke(); }
  else { g.fillStyle = '#3b2c24'; g.beginPath(); g.arc(699, 334, 6, 0, 7); g.fill(); g.beginPath(); g.arc(755, 334, 6, 0, 7); g.fill(); }
  g.strokeStyle = '#6b5a4c'; g.lineWidth = 3;
  g.beginPath(); g.roundRect(676, 316, 44, 34, 12); g.stroke(); g.beginPath(); g.roundRect(734, 316, 44, 34, 12); g.stroke();
  g.beginPath(); g.moveTo(720, 330); g.lineTo(734, 330); g.stroke();
  g.strokeStyle = '#a2523f'; g.lineWidth = 4;
  g.beginPath();
  if (phase === 'hold') g.ellipse(727, 388, 12, 9, 0, 0, 7); else g.arc(727, 376, 22, 0.2 * Math.PI, 0.8 * Math.PI);
  g.stroke();
  // table
  const tb = g.createLinearGradient(0, 600, 0, 800);
  tb.addColorStop(0, '#c0915f'); tb.addColorStop(1, '#a3744a');
  g.fillStyle = tb; g.fillRect(0, 618, SW, 190);
  g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(0, 618, SW, 6);
  // left arm resting
  g.strokeStyle = blouse; g.lineWidth = 46; g.beginPath(); g.moveTo(628, 500); g.lineTo(600, 600); g.stroke();
  g.strokeStyle = '#e3b089'; g.lineWidth = 34; g.beginPath(); g.moveTo(600, 606); g.lineTo(660, 636); g.stroke();
  // glass of water
  g.fillStyle = 'rgba(190,225,245,0.55)'; g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(498, 560); g.lineTo(560, 560); g.lineTo(552, 660); g.lineTo(506, 660); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = 'rgba(120,190,235,0.6)'; g.beginPath(); g.moveTo(501, 596); g.lineTo(557, 596); g.lineTo(552, 658); g.lineTo(506, 658); g.fill();
  // pill dispenser hint (edge of frame) + cup
  const cupPos = holding ? { x: H.x - 4, y: H.y + 26 } : { x: 848, y: 650 };
  // right arm
  const Sx = 836, Sy = 492, Ex = (Sx + H.x) / 2 + 66, Ey = (Sy + H.y) / 2 + 56 - k * 20;
  g.strokeStyle = blouse; g.lineWidth = 46; g.beginPath(); g.moveTo(Sx, Sy); g.lineTo(Ex, Ey); g.stroke();
  g.strokeStyle = '#e3b089'; g.lineWidth = 32; g.beginPath(); g.moveTo(Ex, Ey); g.lineTo(H.x + 8, H.y + 10); g.stroke();
  drawCup(g, cupPos.x, cupPos.y, holding ? -k * 0.9 : 0, !(phase === 'lower' || (phase === 'rest' && (time % 14) > 10)));
  g.fillStyle = '#e3b089'; g.beginPath(); g.arc(H.x + 10, H.y + 6, 24, 0, 7); g.fill();
  // ---- AI overlay (สาธิต) ----
  trail.push({ x: H.x, y: H.y }); if (trail.length > 36) trail.shift();
  if (ai) {
    g.font = '600 18px Inter, sans-serif'; g.textAlign = 'left'; g.lineWidth = 3;
    const box = (x, y, w, h, label, col = '#3cff8f') => { g.strokeStyle = col; g.strokeRect(x, y, w, h); g.fillStyle = col; g.fillRect(x, y - 24, g.measureText(label).width + 12, 24); g.fillStyle = '#062'; g.fillText(label, x + 6, y - 6); };
    g.strokeStyle = 'rgba(60,255,143,0.75)'; g.setLineDash([7, 7]); g.beginPath(); trail.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.stroke(); g.setLineDash([]);
    box(H.x - 34, H.y - 40, 92, 92, 'มือ 0.97');
    box(690, 362, 74, 44, 'ปาก 0.93', '#ffe066');
    box(cupPos.x - 34, cupPos.y - 54, 68, 72, 'ถ้วยยา 0.95', '#66d9ff');
    g.fillStyle = '#fff'; g.strokeStyle = '#1a8f4f'; g.lineWidth = 2;
    [[Ex * 0.25 + H.x * 0.75, Ey * 0.25 + H.y * 0.75], [H.x - 8, H.y - 14], [H.x + 8, H.y - 20], [H.x + 24, H.y - 16], [H.x + 34, H.y - 2]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); g.stroke(); });
    if (k > 0.75) { g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(690, 420, 190, 28); g.fillStyle = '#ffe066'; g.fillText('มือเข้าใกล้ปาก', 698, 440); }
  }
  // timeline events
  if (phase !== lastPhase) {
    lastPhase = phase;
    const msg = { grasp: 'ตรวจพบการหยิบถ้วยยา', raise: 'ตรวจพบการยกมือเข้าใกล้ปาก', hold: 'ตรวจพบกิจกรรมที่อาจเป็นการรับประทานยา', lower: 'รอผู้ดูแลตรวจสอบ' }[phase];
    if (msg && ai) { aiEvents.unshift({ t: fmt(state.simulation.time), text: msg }); if (aiEvents.length > 5) aiEvents.pop(); renderAiList(); }
  }
}

function renderAiList() {
  const el = document.getElementById('ai-events');
  if (el) el.innerHTML = aiEvents.length ? aiEvents.map((e) => `<li><b>${e.t}</b> ${e.text}</li>`).join('') : '<li class="muted">ยังไม่มีเหตุการณ์ — เปิด AI overlay แล้วรอสักครู่</li>';
}

export function drawFrame(canvas, time, { pan = 0, tilt = 0, zoom = 1, ai = false } = {}) {
  const g = canvas.getContext('2d');
  const vw = VW / zoom, vh = VH / zoom;
  const cx = Math.max(vw / 2, Math.min(SW - vw / 2, 660 + pan * 6));
  const cy = Math.max(vh / 2, Math.min(SH - vh / 2, 420 - tilt * 7));
  const s = canvas.width / vw;
  g.setTransform(s, 0, 0, s, -(cx - vw / 2) * s, -(cy - vh / 2) * s);
  drawScene(g, time, ai);
  g.setTransform(1, 0, 0, 1, 0, 0);
  // เลนส์: ขอบมืดเล็กน้อย
  const vg = g.createRadialGradient(canvas.width / 2, canvas.height / 2, canvas.height * 0.45, canvas.width / 2, canvas.height / 2, canvas.height * 0.95);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.35)');
  g.fillStyle = vg; g.fillRect(0, 0, canvas.width, canvas.height);
}

export const drawStill = (canvas) => drawFrame(canvas, 1.2, { zoom: 1.25, pan: 8, tilt: 4 });

const ic = (n) => `<i data-lucide="${n}"></i>`;

export function renderCamera(p = {}) {
  const c = state.camera, dv = state.device;
  const d = simDate();
  const stamp = `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()} ${fmt(state.simulation.time)}`;
  const live = c.active && !p.clip;
  let stageHtml;
  if (p.clip) {
    stageHtml = `<canvas id="cam-canvas" width="${VW}" height="${VH}"></canvas><span class="cam-badge rec">${ic('history')} คลิปบันทึก</span><span class="cam-stamp">${p.clip}</span><span class="cam-sim">ภาพจำลอง</span>`;
  } else if (live) {
    stageHtml = `<canvas id="cam-canvas" width="${VW}" height="${VH}"></canvas>
      <span class="cam-badge live"><i></i>สด</span><span class="cam-stamp">${stamp}</span><span class="cam-sim">ภาพจำลอง</span>
      <button class="ptz l" data-hold="pan" data-arg="-1" aria-label="หมุนซ้าย">${ic('chevron-left')}</button>
      <button class="ptz r" data-hold="pan" data-arg="1" aria-label="หมุนขวา">${ic('chevron-right')}</button>
      <button class="ptz u" data-hold="tilt" data-arg="1" aria-label="เงยขึ้น">${ic('chevron-up')}</button>
      <button class="ptz d" data-hold="tilt" data-arg="-1" aria-label="ก้มลง">${ic('chevron-down')}</button>
      <div class="cam-pos" id="cam-pos"></div>`;
  } else if (c.connecting) {
    stageHtml = `<div class="cam-wait"><div class="spinner"></div><b>กำลังเชื่อมต่อกล้องของกล่องยา…</b><small>ไฟแดงที่เครื่องจะติดเมื่อกล้องเริ่มทำงาน</small></div>`;
  } else {
    const why = !dv.online ? 'กล่องยาออฟไลน์อยู่ เปิดกล้องสดไม่ได้' : !c.allowed ? 'ปิดสิทธิ์การใช้กล้องไว้ในตั้งค่า' : c.privacyMode ? 'เปิดโหมดความเป็นส่วนตัวอยู่' : 'กล้องปิดอยู่ ไฟแสดงความเป็นส่วนตัวดับ';
    stageHtml = `<div class="cam-wait">${ic('video-off')}<b>${why}</b><button class="p-btn" data-act="cam-connect">เชื่อมต่อกล้องสด</button></div>`;
  }
  const tools = live ? `<div class="cam-tools">
      <button data-hold="zoom" data-arg="-1" aria-label="ซูมออก">${ic('zoom-out')}</button><button data-hold="zoom" data-arg="1" aria-label="ซูมเข้า">${ic('zoom-in')}</button>
      <button data-act="cam-reset" aria-label="รีเซ็ตมุมกล้อง">${ic('locate-fixed')}</button><button data-act="cam-snap" aria-label="ถ่ายภาพ">${ic('camera')}</button>
      <button data-act="cam-full" aria-label="เต็มจอ">${ic('maximize')}</button>
      <button data-act="cam-ai" class="${c.aiOverlay ? 'on' : ''}">${ic('scan-eye')}<span>AI</span></button>
      <button data-act="cam-off" class="danger">${ic('power')}<span>ปิดกล้อง</span></button></div>` : p.clip ? `<div class="cam-tools"><button data-act="nav" data-arg="camera">${ic('video')}<span>กลับไปกล้องสด</span></button><button data-act="cam-ai" class="${c.aiOverlay ? 'on' : ''}">${ic('scan-eye')}<span>AI</span></button></div>` : '';
  const clips = clipList();
  return `<header class="hd"><button class="hd-back" data-act="nav" data-arg="home" aria-label="กลับ">${ic('chevron-left')}</button>
      <div><h2>กล้องบ้านแม่</h2><small><i class="st ${live ? 'on' : ''}"></i>${live ? 'เชื่อมต่ออยู่ • ไฟแดงที่เครื่องติด' : c.connecting ? 'กำลังเชื่อมต่อ…' : 'ไม่ได้เชื่อมต่อ'}</small></div>
      <div class="avatar sm">ส</div></header>
    <div class="bd cam">
      <div class="cam-stage" id="cam-stage">${stageHtml}</div>${tools}
      ${live ? `<div class="privacy-note">${ic('eye')}<div><b>จอกล่องบอกแม่ว่ากำลังถูกดูอยู่</b><small>ไฟแดงข้างกล้องติดตลอดเวลาที่กล้องทำงาน • ปิดกล้องแล้วเลนส์จะกลับตำแหน่งเดิม</small></div></div>` : ''}
      <div class="card audio">
        <div class="audio-row">
          <button class="rb" data-act="cam-mute">${ic(c.muted ? 'volume-x' : 'volume-2')}<span>เสียงบ้านแม่${c.muted ? 'ปิด' : 'เปิด'}</span></button>
          <button class="mic ${c.talking ? 'on' : ''}" data-hold="talk" aria-label="กดค้างเพื่อพูด">${ic('mic')}</button>
          <button class="rb" data-act="remote-alert">${ic('bell-ring')}<span>เล่นเสียงเตือน</span></button>
        </div>
        <div class="talk-label ${c.talking ? 'on' : ''}">${c.talking ? '<span class="wave"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span> กำลังพูดกับแม่' : 'กดค้างเพื่อพูดกับแม่'}</div>
        <label class="slider">${ic('volume-1')}<span>ลำโพงกล่อง</span><input type="range" min="0" max="100" step="5" value="${dv.volume}" data-input="device.volume"><b>${dv.volume}%</b></label>
        <div class="voice"><button class="play" data-act="voice-play" aria-label="เล่นเสียงที่บันทึกไว้">${ic('play')}</button><div><b>เสียงที่บันทึกไว้</b><small>“แม่ กินยาหรือยังคะ”</small></div><button class="p-btn sm" data-act="voice-send">ส่งให้แม่</button></div>
        <button class="linkrow" data-act="mic-real">${ic('mic')}<span>${c.microphone ? 'กำลังใช้ไมโครโฟนจริง (แตะเพื่อปิด)' : 'ใช้ไมโครโฟนจริง (ทางเลือก ต้องอนุญาตก่อน)'}</span></button>
      </div>
      <div class="card"><h4>${ic('scan-eye')} AI ตรวจจับกิจกรรม <span class="tag">สาธิต</span></h4><ul class="ai-list" id="ai-events"></ul>
        <small class="muted">การตรวจจับเป็นเพียงสัญญาณช่วยสังเกต ไม่ได้พิสูจน์ว่ากลืนยาแล้ว ต้องให้ผู้ดูแลตรวจสอบเสมอ</small></div>
      <div class="card"><h4>${ic('film')} คลิปย้อนหลังวันนี้</h4><div class="clips">${clips.map((cl) => `<button class="clip" data-act="clip" data-arg="${cl.label}"><span class="thumb">${ic('play')}</span><span><b>${cl.label}</b><small>${cl.note}</small></span></button>`).join('')}</div></div>
    </div>`;
}

export function clipList() {
  const list = state.medication.schedule.filter((d) => d.pickedAt).map((d) => ({ label: `${d.label} ${d.pickedAt}`, note: d.status === 'confirmed' ? 'หยิบถ้วย • ผู้ใช้ยืนยันแล้ว' : 'หยิบถ้วย • รอตรวจสอบ' }));
  return list.concat([{ label: 'เมื่อวาน ก่อนนอน 21:04', note: 'หยิบถ้วย • รอตรวจสอบ' }, { label: 'เมื่อวาน เย็น 18:02', note: 'เห็นยกมือเข้าปาก' }]);
}

let raf = 0, holdTimer = null;
function loop() {
  raf = requestAnimationFrame(loop);
  const canvas = document.getElementById('cam-canvas');
  if (!canvas) return;
  const c = state.camera;
  const clip = canvas.dataset.clip === '1';
  view.pan += ((clip ? 0 : c.pan) - view.pan) * 0.14;
  view.tilt += ((clip ? 0 : c.tilt) - view.tilt) * 0.14;
  view.zoom += ((clip ? 1.15 : c.zoom) - view.zoom) * 0.14;
  drawFrame(canvas, performance.now() / 1000 + (clip ? 3 : 0), { ...view, ai: c.aiOverlay });
  const pos = document.getElementById('cam-pos');
  if (pos) pos.textContent = `หมุน ${Math.round(c.pan)}° • เงย ${Math.round(c.tilt)}° • ซูม ${c.zoom.toFixed(1)}x${c.motor ? '' : ' • ปิดมอเตอร์'}`;
}

export function afterCamera(root, p = {}) {
  const canvas = root.querySelector('#cam-canvas');
  if (canvas) {
    canvas.dataset.clip = p.clip ? '1' : '';
    let drag = null;
    canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', (e) => {
      if (!drag) return;
      A.cameraMove(-(e.clientX - drag.x) * 0.22 / state.camera.zoom, (e.clientY - drag.y) * 0.22 / state.camera.zoom);
      drag = { x: e.clientX, y: e.clientY };
    });
    canvas.addEventListener('pointerup', () => { drag = null; });
  }
  renderAiList();
  if (!raf) loop();
}

// ปุ่มกดค้าง (PTZ / พูด)
export function holdStart(kind, arg) {
  holdEnd();
  const n = Number(arg);
  if (kind === 'talk') {
    if (!state.device.online) return emit('CAMERA_FAILED', { text: 'กล่องยาออฟไลน์ พูดผ่านลำโพงไม่ได้' });
    A.setTalking(true); play('voice');
    holdTimer = setInterval(() => play('voice'), 1300);
    return;
  }
  const step = () => (kind === 'pan' ? A.cameraMove(n * 1.6, 0) : kind === 'tilt' ? A.cameraMove(0, n * 1.2) : A.cameraMove(0, 0, n * 0.06));
  step();
  holdTimer = setInterval(step, 40);
}
export function holdEnd() {
  if (holdTimer) { clearInterval(holdTimer); holdTimer = null; }
  if (state.camera.talking) A.setTalking(false);
}

export const cameraActs = {
  'cam-connect': () => A.cameraConnect(),
  'cam-off': () => A.cameraDisconnect(),
  'cam-reset': () => A.cameraReset(),
  'cam-ai': () => A.setCameraOpt('aiOverlay', !state.camera.aiOverlay),
  'cam-mute': () => A.setCameraOpt('muted', !state.camera.muted),
  'cam-full': () => document.getElementById('cam-stage')?.requestFullscreen?.().catch(() => {}),
  'cam-snap': (_, __, ctx) => {
    const cv = document.getElementById('cam-canvas');
    if (!cv) return;
    play('shutter');
    const url = cv.toDataURL('image/jpeg', 0.85);
    snapshots.unshift({ url, t: fmt(state.simulation.time) });
    A.log('camera', 'ถ่ายภาพจากกล้องสด');
    ctx.sheet('snapshot');
  },
  'voice-play': () => play('voice'),
  'voice-send': (_, __, ctx) => { if (A.voiceMessage('แม่ กินยาหรือยังคะ')) ctx.toast('ส่งข้อความเสียงไปที่ลำโพงกล่องยาแล้ว'); },
  'mic-real': async (_, __, ctx) => {
    if (micStream) { micStream.getTracks().forEach((t) => t.stop()); micStream = null; analyser = null; A.setCameraOpt('microphone', false); return; }
    try {
      micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const ac = new (window.AudioContext || window.webkitAudioContext)();
      analyser = ac.createAnalyser(); analyser.fftSize = 64; micData = new Uint8Array(analyser.frequencyBinCount);
      ac.createMediaStreamSource(micStream).connect(analyser);
      A.setCameraOpt('microphone', true);
      ctx.toast('เปิดไมโครโฟนแล้ว (เสียงไม่ถูกส่งออกไปที่ใด)');
    } catch { ctx.toast('ไม่ได้รับอนุญาตให้ใช้ไมโครโฟน — ใช้โหมดเสียงจำลองต่อ'); }
  },
};

on('CAMERA_DISCONNECTED', () => { trail.length = 0; });
