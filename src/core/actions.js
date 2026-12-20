// Domain actions — ตรรกะของระบบทั้งหมดอยู่ที่นี่ ทั้ง 3D และแอปเรียกฟังก์ชันชุดเดียวกัน
import { state, emit, fmt, toMin, uid, resetState } from './store.js';
import { adapters } from '../adapters/adapters.js';
import { LOW_THRESHOLD, DOSE_IDS } from '../data/demo.js';

const S = () => state.medication.schedule;
const INV = () => state.medication.inventory;
const now = () => fmt(state.simulation.time);
const elder = () => state.settings.elder;

export const dose = (id) => S().find((d) => d.id === id);
export const curDose = () => S().find((d) => ['due', 'dispensed', 'picked'].includes(d.status)) || null;
export const nextDose = () => S().find((d) => d.status === 'pending') || null;
export const doseItems = (id) => INV().filter((s) => s.name && s.doses.includes(id));
export const pickedCount = () => S().filter((d) => ['picked', 'confirmed'].includes(d.status)).length;
export const lowSlots = () => INV().filter((s) => s.name && s.qty <= LOW_THRESHOLD);
export const STATUS_TH = {
  pending: 'ยังไม่ถึงเวลา', due: 'ถึงเวลารับยา', dispensed: 'จ่ายยาแล้ว', picked: 'หยิบถ้วยยาแล้ว • ยังไม่ได้ยืนยัน',
  confirmed: 'ผู้ใช้ยืนยันว่ารับประทานแล้ว', missed: 'ยังไม่ได้รับยา',
};

export function log(type, text) {
  state.log.unshift({ time: now(), type, text });
  if (state.log.length > 120) state.log.pop();
}

// ---------- แจ้งเตือน LINE (จำลอง) ----------
adapters.line.deliver = (msg) => {
  state.line.messages.push(msg);
  state.line.unread++;
  state.notifications.unshift({ id: msg.id, kind: msg.kind, title: msg.title, text: msg.text, time: msg.time, urgent: msg.urgent });
  if (state.notifications.length > 60) state.notifications.pop();
  emit('LINE_NOTIFICATION_CREATED', msg);
};

export function notify(kind, { title, text = '', buttons = [], urgent = false, pref = 'system', server = false }) {
  if (state.settings.lineNotify[pref] === false) return;
  const msg = { id: uid(), from: 'bot', kind, title, text, buttons, urgent, time: now() };
  if (!state.device.online && !server) {
    state.queue.push(msg);
    emit('NOTIFICATION_QUEUED', msg);
    return;
  }
  adapters.line.push(msg);
}

export function flash(text, tone = 'info', ms = 2800) {
  state.device.flash = { text, tone, until: Date.now() + ms };
  emit('DEVICE_FLASH', { text, tone });
}

// ---------- เวลาและตารางยา ----------
export function setTime(min) {
  state.simulation.time = Math.max(0, Math.min(1439, Math.round(min)));
  emit('TIME_CHANGED');
  checkSchedule();
}
export const advance = (m) => setTime(state.simulation.time + m);

export function checkSchedule() {
  const t = state.simulation.time;
  for (const d of S()) {
    const dt = toMin(d.time);
    if (d.status === 'pending' && t >= dt + 30) markMissed(d.id);
    else if (d.status === 'pending' && t >= dt) triggerDue(d.id);
    else if (d.status === 'due' && t >= dt + 30) markMissed(d.id);
  }
}

export function triggerDue(id) {
  const d = dose(id);
  if (!d) return;
  d.status = 'due';
  state.medication.currentDose = id;
  state.device.screen = 'home';
  log('due', `ถึงเวลารับยามื้อ${d.label}`);
  adapters.device.send('reminder.start', { dose: id });
  emit('MEDICATION_DUE', { dose: d });
  notify('reminder', {
    pref: 'reminder', title: `ถึงเวลารับยามื้อ${d.label}แล้วค่ะ`, text: `เครื่องกำลังเตือน${elder()}ที่หน้าจอและลำโพง`,
    buttons: [{ label: 'ดูกล้องสด', act: 'nav', arg: 'camera' }, { label: 'ส่งเสียงเตือน', act: 'remote-alert' }, { label: 'ดูตารางยา', act: 'nav', arg: 'meds' }],
  });
}

export function markMissed(id) {
  const d = dose(id);
  if (!d || ['confirmed', 'picked', 'dispensed'].includes(d.status)) return;
  d.status = 'missed';
  state.medication.currentDose = id;
  const late = Math.max(30, state.simulation.time - toMin(d.time));
  log('missed', `ยังไม่ได้รับยามื้อ${d.label}`);
  emit('MEDICATION_MISSED', { dose: d });
  notify('missed', {
    pref: 'missed', urgent: true, title: `${elder()}ยังไม่ได้หยิบยามื้อ${d.label}`, text: `เลยเวลา ${d.time} น. มาแล้ว ${late} นาที กล่องเตือนซ้ำแล้ว`,
    buttons: [{ label: 'ฉันจะเช็คเอง', act: 'line-reply', arg: 'ฉันจะเช็คเอง' }, { label: 'เปิดดูกล้อง', act: 'nav', arg: 'camera' }, { label: 'ส่งเสียงเตือน', act: 'remote-alert' }, { label: 'โทรหาแม่', act: 'sheet', arg: 'call' }],
  });
}

export function newDay() {
  const h = state.medication.history;
  const rec = { off: 0, doses: {}, online: 'ออนไลน์ตลอดวัน' };
  for (const d of S()) {
    const s = d.status === 'confirmed' ? 'confirmed' : d.status === 'picked' ? 'picked' : 'missed';
    rec.doses[d.id] = { s, late: !!d.late, t: d.pickedAt || null };
  }
  h.push(rec);
  h.forEach((r) => r.off--);
  while (h.length > 27) h.shift();
  state.simulation.day = (state.simulation.day || 0) + 1;
  for (const d of S()) { d.status = 'pending'; delete d.dispensedAt; delete d.pickedAt; delete d.confirmedAt; delete d.late; delete d.confirmedBy; }
  state.device.cupPills = [];
  state.device.cupPresent = true;
  state.medication.currentDose = null;
  state.simulation.time = 7 * 60 + 55;
  log('day', 'เริ่มวันใหม่ (จำลอง)');
  emit('DAY_STARTED');
}

export function setDoseTime(id, time) {
  const d = dose(id);
  if (!d || !/^\d\d:\d\d$/.test(time)) return;
  d.time = time;
  if (d.status === 'due' && state.simulation.time < toMin(time)) d.status = 'pending';
  log('schedule', `ปรับเวลามื้อ${d.label}เป็น ${time}`);
  adapters.device.send('schedule.update', { id, time });
  emit('SCHEDULE_UPDATED', { id });
  checkSchedule();
}

// ---------- จ่ายยา ----------
export function requestDispense(source = 'device') {
  const dv = state.device;
  if (dv.dispensing) return false;
  emit('DISPENSE_REQUESTED', { source });
  const block = (reason, text, tone = 'warn') => { flash(text, tone); emit('DISPENSE_BLOCKED', { reason }); return false; };
  if (dv.restarting) return block('restart', 'เครื่องกำลังเริ่มใหม่');
  if (dv.doorOpen) return block('door', 'กรุณาปิดฝาเติมยา');
  if (!dv.cupPresent) return block('cup', 'กรุณาวางถ้วยยา');
  const d = S().find((x) => x.status === 'due') || S().find((x) => x.status === 'missed');
  if (!d) {
    const done = S().find((x) => ['dispensed', 'picked'].includes(x.status));
    return block('notdue', done ? 'จ่ายยามื้อนี้แล้วค่ะ' : 'ยังไม่ถึงเวลารับยา', 'info');
  }
  const pills = [];
  for (const s of doseItems(d.id)) for (let i = 0; i < Math.min(s.perDose, s.qty); i++) pills.push({ slot: s.slot, color: s.color, shape: s.shape });
  if (!pills.length) { dv.error = 'ตลับยาว่าง กรุณาเติมยา'; emit('DEVICE_ERROR'); return block('empty', 'ตลับยาว่าง กรุณาเติมยา'); }
  dv.error = null;
  if (d.status === 'missed') d.late = true;
  dv.dispensing = true;
  dv.pending = { dose: d.id, pills };
  dv.screen = 'home';
  state.medication.currentDose = d.id;
  adapters.device.send('dispense', { dose: d.id, pills });
  emit('DISPENSE_STARTED', { dose: d, pills });
  return true;
}

// เรียกโดยชั้น 3D เมื่อแอนิเมชันกลไกจบ (ของจริง: event จากเครื่อง)
export function finishDispense() {
  const dv = state.device;
  if (!dv.dispensing || !dv.pending) return;
  const { dose: id, pills } = dv.pending;
  const d = dose(id);
  for (const p of pills) {
    const s = INV()[p.slot - 1];
    s.qty = Math.max(0, s.qty - 1);
    dv.cupPills.push(p.color);
  }
  dv.dispensing = false;
  dv.pending = null;
  d.status = 'dispensed';
  d.dispensedAt = now();
  log('dispensed', `จ่ายยามื้อ${d.label} ${pills.length} เม็ด`);
  emit('INVENTORY_UPDATED', { reason: 'dispense' });
  emit('DISPENSE_COMPLETED', { dose: d, pills });
  notify('dispensed', {
    pref: 'dispensed', title: `เครื่องจัดยามื้อ${d.label}เรียบร้อยแล้วค่ะ`, text: `${pills.length} เม็ด รอ${elder()}หยิบถ้วยยา`,
    buttons: [{ label: 'ดูกล้องสด', act: 'nav', arg: 'camera' }],
  });
  checkLow();
}

export function checkLow() {
  for (const s of INV()) {
    if (!s.name) continue;
    if (s.qty <= LOW_THRESHOLD && !s.lowNotified) {
      s.lowNotified = true;
      state.device.alert = { type: 'low', slot: s.slot };
      log('low', `ยาช่องที่ ${s.slot} ใกล้หมด (เหลือ ${s.qty})`);
      emit('MEDICATION_LOW', { slot: s.slot });
      notify('low', {
        pref: 'low', title: `ยาในช่องที่ ${s.slot} ใกล้หมดแล้วค่ะ`, text: `${s.name} เหลือ ${s.qty} เม็ด จาก ${s.max} เม็ด`,
        buttons: [{ label: 'ดูจำนวนคงเหลือ', act: 'nav', arg: 'meds' }, { label: 'เริ่มเติมยา', act: 'refill-start' }],
      });
    } else if (s.qty > LOW_THRESHOLD && s.lowNotified) {
      s.lowNotified = false;
      if (state.device.alert?.slot === s.slot) state.device.alert = null;
    }
  }
}

// ---------- ถ้วยยา ----------
export function toggleCup() {
  const dv = state.device;
  if (dv.dispensing) { flash('กำลังจัดยา กรุณารอสักครู่'); return; }
  if (dv.cupPresent) {
    dv.cupPresent = false;
    adapters.device.send('cup.sensor', { present: false });
    const d = S().find((x) => x.status === 'dispensed');
    if (d) {
      d.status = 'picked';
      d.pickedAt = now();
      if (state.simulation.time - toMin(d.time) > 15) d.late = true;
      log('picked', `หยิบถ้วยยามื้อ${d.label}`);
      flash('รับถ้วยยาแล้ว', 'ok', 2200);
    }
    emit('CUP_REMOVED', { dose: d || null });
    if (d) notify('cup', {
      pref: 'cup', title: `${elder()}หยิบถ้วยยาแล้ว เวลา ${d.pickedAt} น.`, text: 'ยังไม่ได้ยืนยันว่ารับประทานแล้ว — การหยิบถ้วยไม่ได้แปลว่ากินยาแล้ว',
      buttons: [{ label: 'ดูคลิป', act: 'sheet', arg: 'clips' }, { label: 'ดูกล้องสด', act: 'nav', arg: 'camera' }, { label: 'ดูประวัติ', act: 'nav', arg: 'reports' }],
    });
  } else {
    dv.cupPresent = true;
    adapters.device.send('cup.sensor', { present: true });
    log('cup', 'วางถ้วยยาคืน');
    emit('CUP_RETURNED');
  }
}

export function confirmTaken(by = 'elder') {
  const d = S().find((x) => x.status === 'picked');
  if (!d) return false;
  d.status = 'confirmed';
  d.confirmedAt = now();
  d.confirmedBy = by;
  state.device.cupPills = [];
  log('confirmed', by === 'elder' ? `${elder()}กดยืนยันว่าทานยามื้อ${d.label}แล้ว` : `ผู้ดูแลบันทึกว่าทานยามื้อ${d.label}แล้ว`);
  flash('บันทึกแล้ว ขอบคุณค่ะ', 'ok');
  emit('MEDICATION_CONFIRMED', { dose: d, by });
  if (by === 'elder') notify('confirmed', { pref: 'cup', title: `${elder()}กดยืนยันว่าทานยามื้อ${d.label}แล้ว`, text: `เวลา ${d.confirmedAt} น. (ผู้ใช้ยืนยันเอง)`, buttons: [{ label: 'ดูประวัติ', act: 'nav', arg: 'reports' }] });
  return true;
}

// ---------- ขอความช่วยเหลือ / สถานะเครื่อง ----------
export function requestHelp() {
  state.device.helpActive = true;
  state.device.screen = 'home';
  log('help', `${elder()}กดขอความช่วยเหลือ`);
  emit('HELP_REQUESTED');
  notify('help', {
    urgent: true, title: `${elder()}กดขอความช่วยเหลือ`, text: 'กดจากหน้าจอกล่องยา (สาธิต: ไม่มีการติดต่อหน่วยฉุกเฉินจริง)',
    buttons: [{ label: 'โทรหาแม่', act: 'sheet', arg: 'call' }, { label: 'เปิดกล้องทันที', act: 'nav', arg: 'camera' }, { label: 'รับทราบ', act: 'help-ack' }],
  });
}
export function ackHelp() {
  if (!state.device.helpActive) return;
  state.device.helpActive = false;
  flash('ลูกรับทราบแล้วค่ะ', 'ok');
  emit('HELP_ACKNOWLEDGED');
}

export function setOnline(online) {
  const dv = state.device;
  if (dv.online === online) return;
  dv.online = online;
  if (!online) {
    if (state.camera.active || state.camera.connecting) cameraDisconnect();
    log('offline', 'กล่องยาขาดการเชื่อมต่อ');
    emit('DEVICE_OFFLINE');
    notify('offline', { server: true, urgent: true, title: 'กล่องยาของแม่ขาดการเชื่อมต่อ', text: 'กล่องยังเตือนตามเวลาได้เอง และจะส่งข้อมูลย้อนหลังเมื่อกลับมาออนไลน์', buttons: [{ label: 'โทรหาแม่', act: 'sheet', arg: 'call' }] });
  } else {
    log('online', 'กล่องยากลับมาออนไลน์');
    emit('DEVICE_ONLINE');
    const q = state.queue.splice(0);
    q.forEach((m) => adapters.line.push({ ...m, title: m.title, text: `${m.text} (ส่งย้อนหลังจากเวลา ${m.time})`.trim() }));
    notify('online', { title: 'กล่องยากลับมาออนไลน์แล้ว', text: q.length ? `ซิงก์เหตุการณ์ที่ค้างไว้ ${q.length} รายการแล้ว` : 'ไม่มีเหตุการณ์ค้างส่ง' });
  }
}

export function setPower(plugged) {
  const dv = state.device;
  if (dv.charging === plugged) return;
  dv.charging = plugged;
  if (!plugged) dv.battery = Math.min(dv.battery, 89);
  log('power', plugged ? 'ไฟกลับมาแล้ว กำลังชาร์จ' : 'ไฟดับ ใช้แบตเตอรี่สำรอง');
  emit('POWER_CHANGED', { plugged });
  if (state.settings.batteryAlert) notify('power', plugged
    ? { title: 'ไฟบ้านแม่กลับมาแล้ว', text: `กล่องยากำลังชาร์จ แบตเตอรี่ ${dv.battery}%` }
    : { urgent: true, title: 'ไฟที่บ้านแม่ดับ', text: `กล่องยาสลับไปใช้แบตเตอรี่สำรอง (${dv.battery}%) ใช้งานต่อได้ประมาณ 12 ชม.` });
}

export function restartDevice() {
  const dv = state.device;
  if (dv.restarting) return;
  if (state.camera.active) cameraDisconnect();
  dv.restarting = true;
  log('restart', 'เริ่มระบบกล่องยาใหม่');
  emit('DEVICE_RESTART');
  setTimeout(() => { dv.restarting = false; dv.screen = 'home'; emit('DEVICE_READY'); }, 3200);
}

export function setDevice(key, value) {
  state.device[key] = value;
  adapters.device.send('settings.set', { key, value });
  emit('SETTINGS_CHANGED', { key });
}
export function setSetting(key, value) { state.settings[key] = value; emit('SETTINGS_CHANGED', { key }); }
export function setCameraOpt(key, value) {
  state.camera[key] = value;
  if ((key === 'allowed' && !value) || (key === 'privacyMode' && value)) { if (state.camera.active) cameraDisconnect(); }
  emit('SETTINGS_CHANGED', { key });
}
export function deviceScreen(name) { state.device.screen = name; emit('DEVICE_SCREEN', { name }); }

// ---------- เติมยา ----------
export function requestRefill(source = 'app') {
  const dv = state.device;
  if (dv.dispensing) { flash('กำลังจัดยา กรุณารอสักครู่'); return false; }
  if (state.refill.active) return true;
  if (state.settings.refillAuth) {
    state.refill.authPending = true;
    state.refill.source = source;
    emit('REFILL_AUTH_REQUESTED', { source });
    return true;
  }
  return authenticate();
}
export function cancelAuth() { state.refill.authPending = false; emit('REFILL_AUTH_CANCELLED'); }

export function authenticate() {
  const dv = state.device, r = state.refill;
  r.authPending = false;
  dv.locked = false;
  adapters.device.send('door.unlock');
  emit('LOCK_OPENED');
  dv.doorOpen = true;
  r.active = true;
  r.done = [];
  r.removed = null;
  const first = lowSlots()[0]?.slot || 1;
  r.selected = first;
  dv.activeCartridge = first;
  log('refill', 'ผู้ดูแลยืนยันตัวตนและเปิดฝาเติมยา');
  emit('DOOR_OPENED');
  emit('REFILL_STARTED');
  emit('CARTRIDGE_SELECTED', { slot: first, source: 'system' });
  notify('door', { title: 'มีการเปิดฝาเติมยา', text: `ยืนยันตัวตนโดย ${state.settings.caregiver} (จำลอง) ระบบหยุดจ่ายยาชั่วคราว`, buttons: [{ label: 'เปิดหน้าเติมยา', act: 'nav', arg: 'refill' }] });
  return true;
}

export function selectSlot(n, source = 'app') {
  const r = state.refill;
  n = ((n - 1 + 8) % 8) + 1;
  if (r.active && r.removed && r.removed !== n) insertCartridge();
  r.selected = n;
  state.device.activeCartridge = n;
  adapters.device.send('carousel.goto', { slot: n });
  emit('CARTRIDGE_SELECTED', { slot: n, source });
}
export function removeCartridge() {
  const r = state.refill;
  if (!r.active || r.removed) return;
  r.removed = r.selected;
  emit('CARTRIDGE_REMOVED', { slot: r.selected });
}
export function insertCartridge() {
  const r = state.refill;
  if (!r.removed) return;
  const slot = r.removed;
  r.removed = null;
  emit('CARTRIDGE_INSERTED', { slot });
}
export function addPills(n, count) {
  const s = INV()[n - 1];
  if (!s) return 0;
  if (!s.name) s.name = `ยาตัวอย่าง ${'ABCDEFGH'[n - 1]}`;
  const added = Math.max(-s.qty, Math.min(s.max - s.qty, count));
  if (!added) return 0;
  s.qty += added;
  if (state.refill.active && added > 0 && !state.refill.done.includes(n)) state.refill.done.push(n);
  log('refill', `${added > 0 ? 'เติม' : 'ปรับลด'}ยาช่อง ${n} ${Math.abs(added)} เม็ด (รวม ${s.qty})`);
  emit('INVENTORY_UPDATED', { slot: n, added, reason: 'refill' });
  checkLow();
  return added;
}
export function finishRefill() {
  const dv = state.device, r = state.refill;
  if (r.removed) insertCartridge();
  const wasActive = r.active || dv.doorOpen;
  r.active = false; r.authPending = false; r.selected = null;
  dv.doorOpen = false; dv.locked = true;
  if (!wasActive) return;
  adapters.device.send('door.lock');
  log('refill', 'ปิดฝาและล็อกเครื่อง');
  emit('DOOR_CLOSED');
  emit('REFILL_COMPLETED', { slots: r.done.slice() });
  flash('บันทึกเรียบร้อย ล็อกฝาแล้ว', 'ok');
  notify('refilled', { title: 'เติมยาเรียบร้อย ล็อกฝาแล้ว', text: r.done.length ? `เติมช่อง ${r.done.sort().join(', ')}` : 'ไม่มีการเปลี่ยนจำนวนยา', buttons: [{ label: 'ดูจำนวนคงเหลือ', act: 'nav', arg: 'meds' }] });
}

// ---------- ยา (จัดการรายการ) ----------
export function saveMed(n, data) {
  const s = INV()[n - 1];
  Object.assign(s, data);
  s.qty = Math.max(0, Math.min(s.max, s.qty));
  log('schedule', `บันทึกยา ${s.name || '(ว่าง)'} ช่อง ${n}`);
  adapters.device.send('schedule.update', { slot: n });
  emit('SCHEDULE_UPDATED', { slot: n });
  emit('INVENTORY_UPDATED', { slot: n, reason: 'edit' });
  checkLow();
}
export function removeMed(n) {
  const s = INV()[n - 1];
  Object.assign(s, { name: '', qty: 0, doses: [], lowNotified: false });
  log('schedule', `นำยาออกจากช่อง ${n}`);
  emit('SCHEDULE_UPDATED', { slot: n });
  emit('INVENTORY_UPDATED', { slot: n, reason: 'edit' });
}

// ---------- กล้องและเสียง ----------
export const CAM_LIMIT = { pan: 40, tilt: 20, zoomMin: 1, zoomMax: 3 };

export function cameraConnect() {
  const c = state.camera;
  if (c.active || c.connecting) return true;
  const fail = (reason, text) => { emit('CAMERA_FAILED', { reason, text }); return false; };
  if (!state.device.online) return fail('offline', 'กล่องยาออฟไลน์ เปิดกล้องสดไม่ได้');
  if (!c.allowed) return fail('denied', 'ปิดสิทธิ์การใช้กล้องไว้ในตั้งค่า');
  if (c.privacyMode) return fail('privacy', 'เปิดโหมดความเป็นส่วนตัวอยู่ กล้องถูกปิด');
  if (state.device.restarting) return fail('restart', 'เครื่องกำลังเริ่มใหม่');
  c.connecting = true;
  emit('CAMERA_CONNECTING');
  adapters.camera.connect().then(() => {
    if (!c.connecting) return;
    c.connecting = false; c.active = true; c.privacyLight = true;
    log('camera', 'ผู้ดูแลเปิดกล้องสด');
    emit('CAMERA_CONNECTED');
  });
  return true;
}
export function cameraDisconnect() {
  const c = state.camera;
  if (!c.active && !c.connecting) return;
  if (c.talking) setTalking(false);
  Object.assign(c, { active: false, connecting: false, privacyLight: false, pan: 0, tilt: 0, zoom: 1 });
  adapters.camera.disconnect();
  log('camera', 'ปิดกล้องสด');
  emit('CAMERA_DISCONNECTED');
}
export function cameraMove(dPan, dTilt, dZoom = 0) {
  const c = state.camera;
  if (!c.active) return;
  if (c.motor) {
    c.pan = Math.max(-CAM_LIMIT.pan, Math.min(CAM_LIMIT.pan, c.pan + dPan));
    c.tilt = Math.max(-CAM_LIMIT.tilt, Math.min(CAM_LIMIT.tilt, c.tilt + dTilt));
  }
  c.zoom = Math.max(CAM_LIMIT.zoomMin, Math.min(CAM_LIMIT.zoomMax, c.zoom + dZoom));
  adapters.camera.move(c.pan, c.tilt, c.zoom);
  emit('CAMERA_MOVED');
}
export function cameraReset() {
  const c = state.camera;
  c.pan = 0; c.tilt = 0; c.zoom = 1;
  emit('CAMERA_MOVED', { reset: true });
}
export function setTalking(on) {
  const c = state.camera;
  if (c.talking === on) return;
  c.talking = on;
  on ? adapters.audio.startTalk() : adapters.audio.stopTalk();
  if (on) log('audio', 'ผู้ดูแลพูดผ่านลำโพงกล่องยา');
  emit(on ? 'AUDIO_STARTED' : 'AUDIO_STOPPED');
}
export function remoteAlert() {
  if (!state.device.online) { emit('CAMERA_FAILED', { reason: 'offline', text: 'กล่องยาออฟไลน์ ส่งเสียงเตือนไม่ได้' }); return false; }
  adapters.device.send('speaker.play', { sound: state.device.reminderSound });
  flash('ลูกส่งเสียงเตือน: ถึงเวลารับยาแล้วค่ะ', 'info', 3400);
  log('audio', 'ผู้ดูแลส่งเสียงเตือนไปที่กล่องยา');
  emit('REMOTE_ALERT');
  return true;
}
export function voiceMessage(text) {
  if (!state.device.online) { emit('CAMERA_FAILED', { reason: 'offline', text: 'กล่องยาออฟไลน์ ส่งข้อความเสียงไม่ได้' }); return false; }
  flash(`ข้อความเสียงจากลูก: “${text}”`, 'info', 4200);
  log('audio', `ส่งข้อความเสียง “${text}”`);
  emit('VOICE_MESSAGE', { text });
  return true;
}

export function resetDemo() {
  resetState();
}
export { DOSE_IDS };
