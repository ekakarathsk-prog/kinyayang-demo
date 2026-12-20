// สถานการณ์จำลอง 11 แบบ + ทัวร์สาธิตอัตโนมัติ (หยุด/เล่นต่อ/ข้าม/เล่นซ้ำได้)
import { state, api, on, emit, toMin } from './store.js';
import * as A from './actions.js';
import { play } from './audio.js';

const runner = { token: null, active: null, paused: false, caption: '', step: 0, total: 0, sel: 1 };
class Abort extends Error {}
const ic = (n) => `<i data-lucide="${n}"></i>`;
const S = () => state.medication.schedule;

function makeCtx(token) {
  const wait = (ms) => new Promise((res, rej) => {
    let left = ms, last = performance.now();
    const iv = setInterval(() => {
      const now = performance.now();
      if (token.abort) { clearInterval(iv); return rej(new Abort()); }
      if (token.skip) { token.skip = false; clearInterval(iv); return res(); }
      if (!runner.paused) left -= (now - last) * state.simulation.speed;
      last = now;
      if (left <= 0) { clearInterval(iv); res(); }
    }, 50);
  });
  const until = async (fn, max = 60000) => { const t0 = performance.now(); while (!fn() && performance.now() - t0 < max) await wait(120); };
  const say = (text) => { runner.caption = text; runner.step++; renderAll(); };
  return { wait, until, say };
}

async function run(kind, id, fn, total = 0) {
  stop(true);
  const token = { abort: false, skip: false };
  Object.assign(runner, { token, active: { kind, id }, paused: false, caption: '', step: 0, total });
  renderAll();
  try { await fn(makeCtx(token)); } catch (e) { if (!(e instanceof Abort)) console.error(e); }
  if (runner.token === token) { runner.active = null; runner.token = null; if (kind === 'tour') runner.caption = ''; renderAll(); }
}
function stop(silent) {
  if (runner.token) runner.token.abort = true;
  runner.token = null; runner.active = null; runner.paused = false;
  gsap.globalTimeline.resume();
  if (!silent) renderAll();
}
function togglePause() {
  runner.paused = !runner.paused;
  runner.paused ? gsap.globalTimeline.pause() : gsap.globalTimeline.resume();
  renderAll();
}

// ---------- preconditions ----------
async function settle(c) {
  await c.until(() => !state.device.dispensing);
  if (state.refill.authPending) A.cancelAuth();
  if (state.refill.active || state.device.doorOpen) A.finishRefill();
  if (state.device.helpActive) A.ackHelp();
  if (!state.device.online) A.setOnline(true);
  if (!state.device.charging) A.setPower(true);
  if (api.phoneScreen?.() === 'camera') api.nav('home');
}
function resolveInFlight() {
  const mid = S().find((x) => ['dispensed', 'picked'].includes(x.status));
  if (mid) { if (mid.status === 'dispensed' && state.device.cupPresent) A.toggleCup(); A.confirmTaken('elder'); }
  if (!state.device.cupPresent) A.toggleCup();
}
function ensureDue() {
  resolveInFlight();
  let d = S().find((x) => x.status === 'due');
  if (d) return d;
  let p = A.nextDose();
  if (!p) { A.newDay(); p = S()[0]; }
  A.setTime(toMin(p.time));
  return S().find((x) => x.status === 'due');
}

export const SCENARIOS = [
  { id: 1, name: 'ถึงเวลารับยา', run: async (c) => {
    await settle(c); resolveInFlight();
    if (!['pending', 'due'].includes(S()[0].status)) A.newDay();
    api.setMode('exterior'); api.view('home'); api.nav('home');
    c.say('08:00 น. — ถึงเวลายามื้อเช้า');
    if (S()[0].status === 'due') { state.simulation.time = 480; A.triggerDue('morning'); } else A.setTime(480);
    await c.wait(2500);
    c.say('จอเครื่องสว่าง ปุ่ม “แตะรับยา” กะพริบ และลูกได้รับ LINE — ลองแตะปุ่มบนจอเครื่องได้เลย');
  } },
  { id: 2, name: 'รับยาตามปกติ', run: async (c) => {
    await settle(c); const d = ensureDue();
    api.nav('home'); api.setMode('exterior'); api.view('home');
    c.say(`แม่แตะรับยามื้อ${d.label} — เครื่องเริ่มจัดยา`);
    await c.wait(1200);
    A.requestDispense('device');
    await c.wait(900);
    api.setMode('xray');
    c.say('ถาดหมุน → ล้อนับเม็ดยา → เซนเซอร์อินฟราเรด → รางปล่อยยา → ถ้วย');
    await c.until(() => !state.device.dispensing);
    await c.wait(1200);
    api.setMode('exterior'); api.view('bay');
    c.say('ยาพร้อมแล้ว — แม่หยิบถ้วยยา');
    await c.wait(2600);
    A.toggleCup();
    c.say('แอปและ LINE แจ้งว่า “หยิบถ้วยยาแล้ว” แต่ยังไม่ได้ยืนยันว่ากิน');
    await c.wait(3800);
    A.confirmTaken('elder');
    c.say('แม่กดยืนยันบนจอว่าทานแล้ว แล้ววางถ้วยคืน');
    await c.wait(2200);
    A.toggleCup(); api.view('home');
    await c.wait(1500);
  } },
  { id: 3, name: 'ลืมรับยา', run: async (c) => {
    await settle(c); const d = ensureDue();
    api.setMode('exterior'); api.view('screen'); api.nav('home');
    c.say(`ถึงเวลายามื้อ${d.label}แล้ว แต่ยังไม่มีใครมารับยา…`);
    await c.wait(2800);
    A.setTime(toMin(d.time) + 30);
    c.say('ผ่านไป 30 นาที — เครื่องขึ้นเตือนสีแดง และ LINE แจ้งลูกทันที');
    await c.wait(2600);
    api.nav('line');
    c.say('ลูกเลือกได้: เช็คเอง เปิดกล้อง ส่งเสียงเตือน หรือโทรหาแม่ (ลองกดปุ่มในแชต)');
  } },
  { id: 4, name: 'ลูกเปิดกล้องดูแม่', run: async (c) => {
    await settle(c);
    if (!state.camera.allowed) A.setCameraOpt('allowed', true);
    if (state.camera.privacyMode) A.setCameraOpt('privacyMode', false);
    api.setMode('exterior'); api.view('screen');
    c.say('ลูกแตะ “กล้องสด” ในแอป — กำลังเชื่อมต่อ');
    api.nav('camera');
    await c.until(() => state.camera.active, 8000);
    c.say('ไฟแดงข้างกล้องที่ตัวเครื่องติด ให้แม่รู้ว่ามีคนดูอยู่');
    await c.wait(2500);
    c.say('หมุนกล้องจากมือถือ — เลนส์ที่ตัวเครื่องหมุนตาม');
    for (let i = 0; i < 22; i++) { A.cameraMove(1.5, 0.4); await c.wait(50); }
    await c.wait(900);
    for (let i = 0; i < 40; i++) { A.cameraMove(-1.5, -0.3, 0.02); await c.wait(50); }
    await c.wait(900);
    A.cameraReset();
    c.say('กดค้างปุ่มไมค์เพื่อพูดกับแม่ผ่านลำโพงของกล่อง');
    api.view({ pos: [6.2, 2.2, 4.2], target: [0.3, 1.4, 0.2] });
    A.setTalking(true); play('voice');
    await c.wait(3200);
    A.setTalking(false);
    c.say('กล้องยังเปิดอยู่ — ลองลากภาพ หมุน ซูม หรือปิดกล้องเองได้');
  } },
  { id: 5, name: 'ยาใกล้หมด', run: async (c) => {
    await settle(c);
    const s = state.medication.inventory[2];
    if (!s.name) A.saveMed(3, { name: 'ยาตัวอย่าง C', color: 'green', shape: 'oval', doses: ['noon'], qty: 9 });
    s.qty = 3; s.lowNotified = false;
    emit('INVENTORY_UPDATED', { slot: 3, reason: 'scenario' });
    api.setMode('xray');
    c.say('ยาช่องที่ 3 เหลือเพียง 3 เม็ด');
    await c.wait(1200);
    A.checkLow();
    api.nav('meds');
    c.say('เครื่อง แอป และ LINE เตือนพร้อมกัน — กด “เติมยา” ในแอปเพื่อเริ่มเติมได้เลย');
    await c.wait(2500);
    api.setMode('exterior');
  } },
  { id: 6, name: 'เติมยา', run: async (c) => {
    await settle(c);
    api.setMode('exterior');
    c.say('ผู้ดูแลกด “เติมยา” — ระบบขอยืนยันตัวตนก่อนปลดล็อก');
    api.phoneAct('refill-start');
    await c.wait(2400);
    if (!state.refill.active) A.authenticate();
    c.say('กลอนหมุนปลดล็อก ฝาเปิดออก เห็นถาดยา 8 ช่อง');
    await c.wait(3600);
    A.selectSlot(3, 'app');
    c.say('กรุณาเติมยาลงในช่องหมายเลข 3 — ถาดจริงหมุนตามที่เลือกในแอป');
    await c.wait(2400);
    A.removeCartridge();
    await c.wait(1600);
    const s = state.medication.inventory[2];
    const n = A.addPills(3, s.max - s.qty);
    c.say(`จำลองการเติมยา ${n} เม็ด — บันทึกเรียบร้อย`);
    await c.wait(2200);
    A.insertCartridge();
    await c.wait(1600);
    c.say('กรุณาปิดฝาเติมยา — ปิดและล็อกเครื่องแล้ว');
    A.finishRefill();
    await c.wait(2000);
  } },
  { id: 7, name: 'ขอความช่วยเหลือ', run: async (c) => {
    await settle(c);
    api.setMode('exterior'); api.view('screen'); api.nav('home');
    c.say('แม่กดปุ่ม “ขอความช่วยเหลือ” บนหน้าจอ');
    await c.wait(1200);
    A.requestHelp();
    await c.wait(2400);
    api.nav('line');
    c.say('ลูกได้รับแจ้งเตือนด่วนพร้อมปุ่ม: โทรหาแม่ • เปิดกล้องทันที • รับทราบ');
  } },
  { id: 8, name: 'ไฟดับ', run: async (c) => {
    await settle(c);
    api.setMode('xray'); api.selectHotspot(14);
    c.say('ไฟบ้านดับ — เครื่องสลับไปใช้แบตเตอรี่สำรองทันที');
    await c.wait(1200);
    A.setPower(false);
    A.deviceScreen('battery');
    await c.wait(4500);
    c.say('เครื่องยังเตือนและจ่ายยาได้ตามปกติ และแจ้งลูกทาง LINE');
    await c.wait(3500);
    A.setPower(true);
    c.say('ไฟกลับมาแล้ว — กลับไปชาร์จแบตเตอรี่');
    await c.wait(2200);
    A.deviceScreen('home'); api.closeInfo(); api.setMode('exterior');
  } },
  { id: 9, name: 'อินเทอร์เน็ตหลุด', run: async (c) => {
    await settle(c); resolveInFlight();
    api.setMode('exterior'); api.view('screen'); api.nav('home');
    c.say('Wi-Fi ที่บ้านแม่หลุด — กล่องยาออฟไลน์');
    A.setOnline(false);
    await c.wait(3000);
    c.say('ลูกลองเปิดกล้องสด: เปิดไม่ได้ขณะออฟไลน์');
    api.nav('camera');
    await c.wait(2800);
    const p = A.nextDose();
    c.say('แต่เครื่องยังเตือนตามเวลาได้เอง — เหตุการณ์ถูกเก็บเข้าคิวรอส่ง');
    if (p) A.setTime(toMin(p.time)); else A.notify('queued', { title: 'บันทึกเหตุการณ์ขณะออฟไลน์' });
    api.nav('notifications');
    await c.wait(4500);
    c.say('เน็ตกลับมา — ซิงก์เหตุการณ์ที่ค้างไว้ให้ลูกทั้งหมด');
    A.setOnline(true);
    await c.wait(2500);
  } },
  { id: 10, name: 'ไม่มีถ้วยยา', run: async (c) => {
    await settle(c); ensureDue();
    api.setMode('exterior'); api.view('bay'); api.nav('home');
    c.say('ถ้วยยาถูกหยิบออกไปล้าง ยังไม่ได้วางคืน');
    if (state.device.cupPresent) A.toggleCup();
    await c.wait(2600);
    api.view('screen');
    c.say('แม่แตะรับยา — เครื่องไม่จ่ายยา และขึ้น “กรุณาวางถ้วยยา”');
    A.requestDispense('device');
    await c.wait(4200);
    api.view('home');
    c.say('วางถ้วยคืนแล้ว รับยาได้ตามปกติ');
    A.toggleCup();
    await c.wait(1500);
  } },
  { id: 11, name: 'เปิดฝาขณะรับยา', run: async (c) => {
    await settle(c); ensureDue();
    api.setMode('exterior');
    c.say('ฝาเติมยาถูกเปิดค้างไว้');
    A.authenticate();
    await c.wait(3400);
    api.view('home');
    c.say('แม่แตะรับยา — เครื่องหยุดจ่ายยาและเตือน “กรุณาปิดฝาเติมยา”');
    A.requestDispense('device');
    await c.wait(4200);
    c.say('ปิดฝาและล็อกแล้ว จึงจ่ายยาต่อได้');
    A.finishRefill();
    await c.wait(2400);
    A.requestDispense('device');
    await c.until(() => !state.device.dispensing);
  } },
];

const TOUR_STEPS = 19;
async function tour(c) {
  await settle(c); resolveInFlight();
  if (S()[0].status !== 'due') { A.newDay(); A.setTime(480); }
  api.closeInfo(); api.setMode('exterior'); api.nav('home');
  c.say('นี่คือ “กินยายัง” กล่องจ่ายยาอัจฉริยะสำหรับผู้สูงอายุ และแอปสำหรับลูก');
  api.view('home'); await c.wait(1500); api.setAuto(true); await c.wait(4500);
  c.say('ตัวเครื่องอะลูมิเนียม หมุนชมได้รอบ 360 องศา'); await c.wait(5000);
  api.setAuto(false);
  c.say('จอสัมผัสวงรี ตัวหนังสือใหญ่ ปุ่มเดียวจบ ผู้สูงอายุใช้เองได้'); api.view('screen'); await c.wait(5000);
  c.say('08:00 น. ถึงเวลายา เครื่องเตือนด้วยแสงและเสียง พร้อมแจ้งลูกทาง LINE'); A.triggerDue('morning'); await c.wait(5500);
  c.say('แม่แตะ “แตะรับยา” บนหน้าจอ'); api.touchScreen(0.5, 1 - 490 / 800); await c.wait(1500);
  c.say('มองทะลุเข้าไปข้างใน: ถาดหมุนเลือกตลับ ล้อนับปล่อยยาทีละเม็ด'); api.setMode('xray'); await c.wait(4000);
  c.say('เซนเซอร์อินฟราเรดนับเม็ดยา ก่อนไหลลงรางสู่ถ้วย'); await c.until(() => !state.device.dispensing); await c.wait(1500);
  c.say('ยาพร้อมแล้ว ไฟในช่องรับยาสว่าง'); api.setMode('exterior'); api.view('bay'); await c.wait(4500);
  c.say('แม่หยิบถ้วยยา เซนเซอร์ถ้วยรับรู้ทันที'); A.toggleCup(); await c.wait(4500);
  c.say('แอปของลูกอัปเดต: หยิบถ้วยแล้ว แต่ยังไม่ถือว่ากินยาแล้ว'); api.nav('home'); await c.wait(5000);
  c.say('LINE แจ้งครอบครัวพร้อมปุ่มลัดให้ทำต่อได้ทันที'); api.nav('line'); await c.wait(5000);
  c.say('ลูกเปิดกล้องสด — ไฟแดงที่เครื่องติดให้แม่รู้ว่ามีคนดู'); api.view('screen'); api.nav('camera'); await c.until(() => state.camera.active, 8000); await c.wait(3500);
  c.say('หมุนกล้องจากมือถือ เลนส์ที่ตัวเครื่องหมุนตาม');
  for (let i = 0; i < 24; i++) { A.cameraMove(1.5, 0.4); await c.wait(50); }
  await c.wait(700);
  for (let i = 0; i < 24; i++) { A.cameraMove(-1.5, -0.4); await c.wait(50); }
  await c.wait(1200);
  c.say('กดค้างเพื่อพูดกับแม่ผ่านลำโพงของกล่อง'); api.view({ pos: [6.2, 2.2, 4.2], target: [0.3, 1.4, 0.2] }); A.setTalking(true); play('voice'); await c.wait(4000); A.setTalking(false);
  c.say('แม่กดยืนยันว่าทานยาแล้ว แล้ววางถ้วยคืน'); api.nav('home'); A.confirmTaken('elder'); await c.wait(2200); A.toggleCup(); api.view('home'); await c.wait(2800);
  c.say('เติมยา: ผู้ดูแลยืนยันตัวตน กลอนปลดล็อก ฝาเปิดออก'); api.phoneAct('refill-start'); await c.wait(2500); if (!state.refill.active) A.authenticate(); await c.wait(5000);
  c.say('เลือกช่องในแอป ถาดจริงหมุนตาม แล้วบันทึกจำนวนที่เติม'); A.selectSlot(3, 'app'); await c.wait(2500);
  const s = state.medication.inventory[2]; A.addPills(3, s.max - s.qty); await c.wait(3500); A.finishRefill(); await c.wait(3500);
  c.say('รายงานสรุปการหยิบยา แยก “หยิบ” กับ “ยืนยันว่ากิน” พร้อมส่งออก PDF'); api.nav('reports'); await c.wait(6000);
  c.say('ทั้งหมดคือระบบเดียวกัน — ลองแตะ หมุน และกดเล่นเองได้เลย'); api.nav('home'); api.view('home'); await c.wait(5000);
}

// ---------- UI ----------
function renderAll() {
  const bar = document.getElementById('scenario');
  const a = runner.active;
  const running = a?.kind === 'scenario';
  bar.innerHTML = `<div class="scn-title"><b>ทดลองสถานการณ์</b><small>${running || (runner.caption && !a) ? runner.caption : 'เลือกแล้วกดเล่น — ทั้งเครื่องและแอปจะตอบสนองพร้อมกัน'}</small></div>
    <div class="scn-list" role="list">${SCENARIOS.map((s) => `<button class="scn-chip ${runner.sel === s.id ? 'on' : ''} ${running && a.id === s.id ? 'running' : ''}" data-scn="${s.id}" role="listitem"><span class="n">${s.id}</span>${s.name}</button>`).join('')}</div>
    <div class="scn-ctrl">
      <button data-sc="prev" title="สถานการณ์ก่อนหน้า" aria-label="สถานการณ์ก่อนหน้า">${ic('skip-back')}</button>
      <button class="main" data-sc="${running ? 'pause' : 'start'}" title="${running ? (runner.paused ? 'เล่นต่อ' : 'หยุดชั่วคราว') : 'เริ่ม'}" aria-label="${running ? 'หยุดชั่วคราว/เล่นต่อ' : 'เริ่ม'}">${ic(running && !runner.paused ? 'pause' : 'play')}</button>
      <button data-sc="replay" title="เล่นซ้ำ" aria-label="เล่นซ้ำ">${ic('rotate-ccw')}</button>
      <button data-sc="next" title="สถานการณ์ถัดไป" aria-label="สถานการณ์ถัดไป">${ic('skip-forward')}</button>
      <button data-sc="reset" title="รีเซ็ตการสาธิต" aria-label="รีเซ็ตการสาธิต">${ic('refresh-ccw')}</button>
      <span class="speed" role="group" aria-label="ความเร็ว">${[0.5, 1, 2].map((v) => `<button data-speed="${v}" class="${state.simulation.speed === v ? 'on' : ''}">${v}x</button>`).join('')}</span>
    </div>`;
  const tb = document.getElementById('tour-bar');
  const showCap = a && runner.caption;
  tb.hidden = !showCap;
  if (showCap) {
    const isTour = a.kind === 'tour';
    tb.innerHTML = `<div class="cap">${runner.caption}</div><div class="row">
      ${isTour ? `<span class="step">${Math.min(runner.step, runner.total)}/${runner.total}</span><div class="bar"><i style="width:${(runner.step / runner.total) * 100}%"></i></div>` : `<span class="step">สถานการณ์ ${a.id} • ${SCENARIOS[a.id - 1].name}</span><div class="bar" style="visibility:hidden"></div>`}
      <button data-sc="pause">${runner.paused ? 'เล่นต่อ' : 'หยุด'}</button><button data-sc="skip">ข้าม</button>${isTour ? '<button data-sc="tour">เล่นซ้ำ</button>' : ''}<button data-sc="exit">ออก</button></div>`;
  }
  window.lucide?.createIcons();
}

const startScenario = (id) => { runner.sel = id; run('scenario', id, SCENARIOS[id - 1].run); };
const startTour = () => run('tour', 0, tour, TOUR_STEPS);

export function initScenarios() {
  gsap.globalTimeline.timeScale(state.simulation.speed || 1);
  document.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-scn]');
    if (chip) return startScenario(Number(chip.dataset.scn));
    const sp = e.target.closest('[data-speed]');
    if (sp) { state.simulation.speed = Number(sp.dataset.speed); gsap.globalTimeline.timeScale(state.simulation.speed); emit('SPEED_CHANGED'); return renderAll(); }
    const b = e.target.closest('[data-sc]');
    if (!b) return;
    const k = b.dataset.sc;
    if (k === 'start' || k === 'replay') startScenario(runner.sel);
    else if (k === 'pause') { if (runner.active) togglePause(); }
    else if (k === 'skip') { if (runner.token) runner.token.skip = true; if (runner.paused) togglePause(); }
    else if (k === 'exit') { stop(); runner.caption = ''; renderAll(); }
    else if (k === 'tour') startTour();
    else if (k === 'next' || k === 'prev') { stop(true); runner.caption = ''; runner.sel = ((runner.sel - 1 + (k === 'next' ? 1 : -1) + SCENARIOS.length) % SCENARIOS.length) + 1; renderAll(); document.querySelector('.scn-chip.on')?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); }
    else if (k === 'reset') { stop(true); runner.caption = ''; runner.sel = 1; A.resetDemo(); api.toast('รีเซ็ตการสาธิตแล้ว'); renderAll(); }
  });
  on('RESET', () => { gsap.globalTimeline.timeScale(1); renderAll(); });
  Object.assign(api, { startTour, startScenario, stopRunner: stop, runnerPaused: () => runner.paused, runner });
  renderAll();
}
