// สมาร์ตโฟนจำลอง: โครงแอป, การนำทาง, หน้าแรก, กล่องยา, เติมยา, ตั้งค่า, แจ้งเตือน และ sheet ต่าง ๆ
import { state, ui, api, on, emit, fmt, simDate, thDate } from '../core/store.js';
import * as A from '../core/actions.js';
import { play } from '../core/audio.js';
import { PILL_COLORS, SHAPES, LOW_THRESHOLD } from '../data/demo.js';
import { renderCamera, afterCamera, cameraActs, holdStart, holdEnd, drawStill, clipList, snapshots } from './liveCamera.js';
import { renderReports, reportActs, eventSheet } from './reports.js';
import { renderLine, lineActs, afterLine } from './lineChat.js';

const ic = (n) => `<i data-lucide="${n}"></i>`;
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const P = { screen: 'home', params: {}, sheet: null, sheetArg: null, selSlot: 3, fill: {}, last: '', inputting: false };
let view, sheetEl, bannerEl, root;
const INV = () => state.medication.inventory;

// ---------- small components ----------
function cupSvg(d) {
  const has = ['dispensed', 'picked', 'confirmed'].includes(d.status);
  const cols = A.doseItems(d.id).map((s) => PILL_COLORS[s.color]);
  const mark = d.status === 'confirmed' ? '<circle cx="40" cy="44" r="9" fill="#28634B"/><path d="M35.5 44l3 3 6-6" stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round"/>'
    : d.status === 'picked' ? '<circle cx="40" cy="44" r="9" fill="#fff" stroke="#D4AA54" stroke-width="2.2"/><path d="M35.5 44l3 3 6-6" stroke="#D4AA54" stroke-width="2.2" fill="none" stroke-linecap="round"/>'
      : d.status === 'missed' ? '<circle cx="40" cy="44" r="9" fill="#D9534F"/><text x="40" y="48.5" text-anchor="middle" font-size="13" font-weight="700" fill="#fff">!</text>'
        : d.status === 'due' ? '<circle cx="40" cy="44" r="7" fill="#00c9b8"><animate attributeName="r" values="6;9;6" dur="1.4s" repeatCount="indefinite"/></circle>' : '';
  return `<svg viewBox="0 0 52 56" width="52" height="56" class="${d.status}"><path d="M9 14h34l-5 34a4 4 0 0 1-4 3.4H18a4 4 0 0 1-4-3.4z" fill="${d.status === 'pending' ? '#efeadb' : '#f6efdf'}" stroke="#d9cfb8" stroke-width="1.5"/><ellipse cx="26" cy="14" rx="17" ry="4.5" fill="#e9dfc8"/>
    ${has || d.status === 'due' ? cols.slice(0, 3).map((c, i) => `<circle cx="${20 + i * 6}" cy="${13.5 - (i % 2)}" r="3.6" fill="${c}" stroke="#0001"/>`).join('') : ''}${mark}</svg>`;
}

function donut(sel, big = false) {
  const R = 100, r = 40, rad = Math.PI / 180;
  let h = `<svg viewBox="-112 -112 224 224" class="donut ${big ? 'big' : ''}" role="group" aria-label="ถาดยา 8 ช่อง">`;
  INV().forEach((s, i) => {
    const a0 = (i * 45 - 112.5 + 1.6) * rad, a1 = ((i + 1) * 45 - 112.5 - 1.6) * rad, am = (i * 45 - 90) * rad;
    const p = (rr, a) => `${(rr * Math.cos(a)).toFixed(1)} ${(rr * Math.sin(a)).toFixed(1)}`;
    const low = s.name && s.qty <= LOW_THRESHOLD;
    const fill = sel === s.slot ? '#D4AA54' : !s.name ? 'rgba(255,255,255,0.10)' : low ? '#c9736a' : `rgba(168,197,162,${0.35 + 0.65 * (s.qty / s.max)})`;
    h += `<g class="dseg ${sel === s.slot ? 'sel' : ''}" data-act="slot" data-arg="${s.slot}" role="button" tabindex="0" aria-label="ช่อง ${s.slot} ${s.name || 'ว่าง'} ${s.qty} เม็ด">
      <path d="M${p(R, a0)} A${R} ${R} 0 0 1 ${p(R, a1)} L${p(r, a1)} A${r} ${r} 0 0 0 ${p(r, a0)}Z" fill="${fill}"/>
      ${s.name ? `<circle cx="${(62 * Math.cos(am)).toFixed(1)}" cy="${(62 * Math.sin(am)).toFixed(1)}" r="7" fill="${PILL_COLORS[s.color]}" stroke="#0002"/>` : ''}
      <text x="${(86 * Math.cos(am)).toFixed(1)}" y="${(86 * Math.sin(am) + 4).toFixed(1)}" text-anchor="middle">${s.slot}</text></g>`;
  });
  const done = state.refill.done.length;
  h += `<circle r="33" fill="#FAF8F0"/><text class="ctr" y="7" text-anchor="middle">${state.refill.active ? `${done}/${INV().filter((s) => s.name).length}` : sel || '–'}</text></svg>`;
  return h;
}

const chip = (d) => `<span class="chip ${d.status}">${{ pending: 'รอเวลา', due: 'ถึงเวลา', dispensed: 'จ่ายยาแล้ว', picked: 'หยิบถ้วยแล้ว', confirmed: 'ยืนยันทานแล้ว', missed: 'ยังไม่ได้หยิบ' }[d.status]}</span>`;
const getPath = (path) => {
  const [ns, key] = path.split('.');
  return ns === 'device' ? state.device[key] : ns === 'camera' ? state.camera[key] : ns === 'settings' ? state.settings[key] : ns === 'notify' ? state.settings.lineNotify[key] : path === 'net.online' ? state.device.online : state.device.charging;
};
function setPath(path, v) {
  const [ns, key] = path.split('.');
  if (ns === 'device') A.setDevice(key, v);
  else if (ns === 'camera') A.setCameraOpt(key, v);
  else if (ns === 'settings') A.setSetting(key, v);
  else if (ns === 'notify') { state.settings.lineNotify[key] = v; emit('SETTINGS_CHANGED', { key }); }
  else if (path === 'net.online') A.setOnline(v);
  else if (path === 'net.power') A.setPower(v);
}
const tog = (label, path, sub = '') => `<button class="srow" data-act="toggle" data-arg="${path}" role="switch" aria-checked="${!!getPath(path)}"><span><b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</span><i class="sw ${getPath(path) ? 'on' : ''}"></i></button>`;
const rng = (label, path, min = 0) => `<label class="srow col"><span><b>${label}</b><em>${getPath(path)}%</em></span><input type="range" min="${min}" max="100" step="5" value="${getPath(path)}" data-input="${path}"></label>`;
const txt = (label, path) => `<label class="srow col"><span><b>${label}</b></span><input type="text" value="${esc(getPath(path))}" data-change="${path}" id="in-${path.replace('.', '-')}"></label>`;

// ---------- screens ----------
function home() {
  const dv = state.device, S = state.medication.schedule;
  const n = A.pickedCount(), nx = A.curDose() || A.nextDose();
  const unread = state.line.unread;
  return `<header class="hd home"><img class="app-logo" src="src/assets/logo-white.svg" alt="ginya yang"><div class="avatar">ส</div>
      <div class="who"><h2>${esc(state.settings.elder)}</h2><small><i class="st ${dv.online ? 'on' : 'off'}"></i>${dv.online ? 'กล่องออนไลน์ • เชื่อมต่อแล้ว' : 'กล่องออฟไลน์'} • ${ic(dv.charging ? 'battery-charging' : 'battery-medium')} ${dv.battery}%</small></div>
      <span class="streak">★ 6 วัน</span>
      <button class="bell" data-act="nav" data-arg="notifications" aria-label="แจ้งเตือน">${ic('bell')}${unread ? `<i>${unread}</i>` : ''}</button></header>
    <div class="bd">
      <button class="livecard" data-act="nav" data-arg="camera"><canvas id="home-cam" width="640" height="300"></canvas>
        <span class="cam-badge live"><i></i>สด</span><span class="cam-sim">ภาพจำลอง</span>
        <span class="lc-t"><b>บ้านแม่ตอนนี้</b><small>แตะเพื่อดูและพูดกับแม่</small></span><span class="lc-play">${ic('play')}</span></button>
      <div class="card"><div class="card-h"><b>หยิบยาแล้ว ${n} จาก 4 มื้อ</b><span>วันนี้</span></div>
        <div class="cups">${S.map((d) => `<button data-act="sheet" data-arg="dose:${d.id}">${cupSvg(d)}<b>${d.label}</b><small>${d.pickedAt || d.time}</small></button>`).join('')}</div>
        ${nx ? `<button class="next" data-act="nav" data-arg="meds">${ic('clock')}<span><b>${nx.status === 'pending' ? 'มื้อถัดไป' : 'มื้อปัจจุบัน'} ${nx.label} ${nx.time} น.</b><small>${A.doseItems(nx.id).map((s) => s.name).join(', ') || 'ยังไม่ได้ตั้งยา'} • ${A.STATUS_TH[nx.status]}</small></span>${ic('chevron-right')}</button>` : `<div class="next done">${ic('check-circle')}<span><b>วันนี้ไม่มีมื้อยาเหลือแล้ว</b></span></div>`}
      </div>
      ${A.lowSlots().length ? `<button class="warn" data-act="refill-start">${ic('triangle-alert')}<span><b>ยาช่อง ${A.lowSlots().map((s) => s.slot).join(', ')} ใกล้หมด</b><small>แตะเพื่อเริ่มเติมยา</small></span></button>` : ''}
      ${dv.helpActive ? `<button class="warn red" data-act="help-ack">${ic('siren')}<span><b>${esc(state.settings.elder)}กดขอความช่วยเหลือ</b><small>แตะเพื่อรับทราบ (สาธิต)</small></span></button>` : ''}
      <div class="shortcuts">
        <button data-act="sheet" data-arg="call">${ic('phone')}<span>โทรหาแม่</span></button>
        <button data-act="talk">${ic('mic')}<span>พูดผ่านกล้อง</span></button>
        <button data-act="sheet" data-arg="photo">${ic('image')}<span>ส่งรูปให้แม่</span></button>
        <button data-act="sheet" data-arg="clips">${ic('play')}<span>คลิปย้อนหลัง</span></button>
        <button data-act="refill-start">${ic('package-plus')}<span>เติมยา</span></button>
        <button data-act="sheet" data-arg="alarm">${ic('bell-ring')}<span>เสียงเตือน</span></button>
        <button data-act="pdf">${ic('file-text')}<span>รายงาน PDF</span></button>
        <button data-act="nav" data-arg="settings">${ic('sliders-horizontal')}<span>ตั้งค่ากล่อง</span></button>
      </div>
      <div class="card list">
        <button class="row" data-act="nav" data-arg="line"><span class="lineic">LINE</span><span><b>แชตบอตกินยายัง</b><small>${esc(state.line.messages.filter((m) => m.from === 'bot').slice(-1)[0]?.title || '')}</small></span>${unread ? `<i class="badge">${unread}</i>` : ic('chevron-right')}</button>
        <button class="row" data-act="nav" data-arg="line"><span class="lineic g">${ic('users')}</span><span><b>กลุ่มบ้านแม่สมใจ</b><small>แจ้งเตือนเมื่อพลาดยาและสรุปทุกเย็น</small></span>${ic('chevron-right')}</button>
      </div>
    </div>`;
}

function meds() {
  const S = state.medication.schedule, s = INV()[(P.selSlot || 1) - 1];
  const hist = state.log.filter((l) => ['dispensed', 'picked', 'confirmed', 'missed', 'refill', 'schedule', 'due'].includes(l.type)).slice(0, 8);
  return `<header class="hd tall"><div><h2>กล่องยา</h2><small>${esc(state.device.name)} • ยาทั้งหมดเป็นข้อมูลตัวอย่าง</small></div><button class="hd-btn" data-act="med-add">${ic('plus')} เพิ่มยา</button></header>
    <div class="bd">
      <div class="card"><div class="card-h"><b>ตารางยาวันนี้</b><span>${fmt(state.simulation.time)} น.</span></div>
        ${S.map((d) => `<div class="dose"><div><b>มื้อ${d.label}</b><small>${A.doseItems(d.id).map((x) => `${x.name} ×${x.perDose}`).join(' • ') || 'ไม่มียาในมื้อนี้'}</small>${chip(d)}${d.status === 'picked' ? `<button class="mini" data-act="care-confirm">บันทึกว่าทานแล้ว</button>` : ''}</div>
          <label class="time">${ic('alarm-clock')}<input type="time" value="${d.time}" data-change="dose-time" data-arg="${d.id}" aria-label="เวลาเตือนมื้อ${d.label}"></label></div>`).join('')}
      </div>
      <div class="card dark"><div class="card-h"><b>ถาดยา 8 ช่อง</b><span>${state.refill.active ? 'โหมดเติมยา • หมุนถาดจริงตามที่เลือก' : 'แตะช่องเพื่อดูรายละเอียด'}</span></div>
        <div class="donut-wrap">${donut(P.selSlot)}</div>
        <div class="slotcard"><span class="num">${s.slot}</span><div><b>${esc(s.name) || 'ช่องว่าง'}</b><small>${s.name ? `${SHAPES[s.shape]} • ${s.qty}/${s.max} เม็ด • ${s.doses.length ? s.doses.map((id) => A.dose(id).label).join(', ') : 'สำรอง'}` : 'ยังไม่ได้กำหนดยา'}</small>
          ${s.name && s.qty <= LOW_THRESHOLD ? `<em class="lowtag">${ic('triangle-alert')} ใกล้หมด</em>` : ''}</div>
          <div class="acts"><button data-act="med-edit" data-arg="${s.slot}" aria-label="แก้ไข">${ic('pencil')}</button>${s.name ? `<button data-act="med-remove" data-arg="${s.slot}" aria-label="นำยาออก">${ic('trash-2')}</button>` : ''}</div></div>
        <button class="p-btn wide gold" data-act="refill-start">${ic('package-plus')} ${state.refill.active ? 'ไปหน้าเติมยา' : 'เติมยา'}</button>
      </div>
      <div class="card"><div class="card-h"><b>ยาคงเหลือ</b></div>
        ${INV().filter((x) => x.name).map((x) => `<button class="invbar" data-act="slot" data-arg="${x.slot}"><span>ช่อง ${x.slot} • ${esc(x.name)}</span><b class="${x.qty <= LOW_THRESHOLD ? 'low' : ''}">${x.qty}/${x.max}</b><i><u style="width:${(x.qty / x.max) * 100}%;background:${x.qty <= LOW_THRESHOLD ? '#D9534F' : PILL_COLORS[x.color]}"></u></i></button>`).join('')}
      </div>
      <div class="card"><div class="card-h"><b>ประวัติยา</b></div><ul class="tl">${hist.map((l) => `<li><b>${l.time}</b><span>${esc(l.text)}</span></li>`).join('')}</ul></div>
    </div>`;
}

function refill() {
  const r = state.refill, dv = state.device;
  if (!r.active) {
    return `<header class="hd"><button class="hd-back" data-act="nav" data-arg="meds" aria-label="กลับ">${ic('chevron-left')}</button><div><h2>เติมยา</h2><small>${dv.locked ? 'ฝาล็อกอยู่' : 'ฝาเปิดอยู่'}</small></div></header>
      <div class="bd"><div class="card dark center"><div class="donut-wrap">${donut(P.selSlot, true)}</div></div>
      <div class="card center pad">${ic(r.authPending ? 'fingerprint' : 'lock')}
        <h3>${r.authPending ? 'ยืนยันตัวตนผู้ดูแล' : 'เริ่มเติมยา'}</h3>
        <p class="muted">${r.authPending ? 'แตะเพื่อยืนยันตัวตนแบบจำลอง จากนั้นกลอนฝาที่ตัวเครื่องจะปลดล็อกและฝาจะเปิดออก' : 'ต้องยืนยันตัวตนก่อนปลดล็อกฝา ระหว่างเติมยาเครื่องจะหยุดจ่ายยา'}</p>
        ${r.authPending ? `<button class="p-btn wide" data-act="refill-auth">${ic('fingerprint')} ยืนยันตัวตน (จำลอง)</button><button class="p-btn wide ghost" data-act="refill-cancel">ยกเลิก</button>` : `<button class="p-btn wide" data-act="refill-start">เริ่มเติมยา</button>`}
      </div></div>`;
  }
  const s = INV()[r.selected - 1];
  const room = s.max - s.qty;
  const amt = Math.max(0, Math.min(room, P.fill[s.slot] ?? room));
  const named = INV().filter((x) => x.name);
  const nxt = named.find((x) => x.slot > s.slot && x.qty < x.max) || named.find((x) => x.qty < x.max && x.slot !== s.slot);
  return `<header class="hd"><button class="hd-back" data-act="nav" data-arg="meds" aria-label="กลับ">${ic('chevron-left')}</button><div><h2>เติมยารายเดือน</h2><small>${thDate(simDate())} • โดย ${esc(state.settings.caregiver)}</small></div></header>
    <div class="bd refill">
      <div class="card dark center"><div class="donut-wrap">${donut(r.selected, true)}</div>
        <div class="prog"><i style="width:${(r.done.length / Math.max(1, named.length)) * 100}%"></i></div><small>เติมแล้ว ${r.done.length} จาก ${named.length} ช่อง • ถาดที่เครื่องหมุนตามช่องที่เลือก</small></div>
      <div class="card"><div class="fillhead"><span class="num gold">${s.slot}</span><div><b>เท ${esc(s.name) || 'ยาใหม่'}</b><small>ลงช่องหมายเลข ${s.slot} • คงเหลือ ${s.qty} • เติมได้ถึง ${s.max}</small></div><span class="pillill" style="--c:${PILL_COLORS[s.color]}"></span></div>
        <div class="stepper"><button data-act="fill-amt" data-arg="-5" aria-label="ลด">−</button><div><b>${amt}</b><small>เม็ดที่จะเติม → รวม ${s.qty + amt}</small></div><button data-act="fill-amt" data-arg="5" aria-label="เพิ่ม">+</button></div>
        <button class="p-btn wide" data-act="fill-do" ${amt ? '' : 'disabled'}>${amt ? `เทแล้ว บันทึก ${amt} เม็ด` : 'ช่องนี้เต็มแล้ว'}</button>
        <button class="p-btn wide ghost" data-act="cart-toggle">${r.removed ? 'ใส่ตลับคืนที่เครื่อง' : 'ถอดตลับออกมาดู'}</button></div>
      <div class="card list">
        ${nxt ? `<button class="row" data-act="slot" data-arg="${nxt.slot}"><span class="num sm">${nxt.slot}</span><span><b>ช่องต่อไป ${esc(nxt.name)}</b><small>คงเหลือ ${nxt.qty} จาก ${nxt.max} เม็ด</small></span>${ic('chevron-right')}</button>` : `<div class="row">${ic('check-circle')}<span><b>ทุกช่องเต็มแล้ว</b><small>กรุณาปิดฝาเติมยา</small></span></div>`}
        <div class="row"><span class="num sm o">${ic('lock-open')}</span><span><b>ฝาหลังเปิดอยู่</b><small>กล่องไม่จ่ายยาจนกว่าจะล็อกฝา</small></span></div>
      </div>
      <button class="p-btn wide dark" data-act="refill-finish">${ic('lock')} ปิดฝาและล็อกเครื่อง</button>
    </div>`;
}

function settings() {
  const dv = state.device;
  return `<header class="hd tall"><div><h2>ตั้งค่ากล่องของแม่</h2><small>การเปลี่ยนค่ามีผลกับตัวเครื่อง 3D ทันที</small></div><img class="hd-logo" src="src/assets/logo-white.svg" alt="ginya yang"></header>
    <div class="bd set">
      <div class="card"><h4>${ic('user')} ผู้ใช้และผู้ดูแล</h4>${txt('ชื่อผู้สูงอายุ', 'settings.elder')}${txt('ชื่อผู้ดูแล', 'settings.caregiver')}${txt('ผู้ติดต่อฉุกเฉิน', 'settings.emergency')}</div>
      <div class="card"><h4>${ic('box')} ตัวเครื่อง</h4>${txt('ชื่อกล่อง', 'device.name')}
        ${rng('ระดับเสียงลำโพง', 'device.volume')}${rng('ความสว่างหน้าจอ', 'device.brightness', 20)}
        <div class="srow col"><span><b>เสียงเตือน</b></span><div class="opts">${[['chime', 'ระฆังลม'], ['bell', 'กระดิ่ง'], ['soft', 'นุ่มนวล']].map(([k, l]) => `<button class="${dv.reminderSound === k ? 'on' : ''}" data-act="sound-pick" data-arg="${k}">${l}</button>`).join('')}</div></div>
        <button class="srow" data-act="nav" data-arg="meds"><span><b>ตารางยา</b><small>ตั้งเวลาเตือนและยาแต่ละมื้อ</small></span>${ic('chevron-right')}</button></div>
      <div class="card"><h4>${ic('wifi')} การเชื่อมต่อและพลังงาน</h4>
        ${tog(`Wi-Fi: ${esc(state.settings.wifi)}`, 'net.online', dv.online ? 'เชื่อมต่อแล้ว' : `ออฟไลน์ • ค้างส่ง ${state.queue.length} รายการ`)}
        ${tog('เสียบปลั๊กไฟ', 'net.power', dv.charging ? `กำลังชาร์จ • แบตเตอรี่ ${dv.battery}%` : `ใช้แบตสำรอง • เหลือ ${dv.battery}%`)}
        ${tog('แจ้งเตือนเมื่อไฟดับ/แบตต่ำ', 'settings.batteryAlert')}</div>
      <div class="card"><h4>${ic('video')} กล้องและความเป็นส่วนตัว</h4>
        ${tog('อนุญาตให้ใช้กล้อง', 'camera.allowed', 'ปิดแล้วจะเปิดกล้องสดไม่ได้')}
        ${tog('มอเตอร์หมุนกล้อง', 'camera.motor', 'หมุนซ้าย-ขวา ก้ม-เงย (แนวคิด)')}
        ${tog('โหมดความเป็นส่วนตัว', 'camera.privacyMode', 'ปิดกล้องทั้งหมดชั่วคราว')}
        ${tog('AI ตรวจจับกิจกรรม', 'camera.aiOverlay', 'เป็นเพียงสัญญาณช่วยสังเกต')}</div>
      <div class="card"><h4><span class="lineic xs">LINE</span> การแจ้งเตือน LINE</h4>
        ${tog('ถึงเวลายา', 'notify.reminder')}${tog('เครื่องจ่ายยาแล้ว', 'notify.dispensed')}${tog('แม่หยิบถ้วยยา / ยืนยัน', 'notify.cup')}${tog('พลาดมื้อยา', 'notify.missed')}${tog('ยาใกล้หมด', 'notify.low')}${tog('สถานะเครื่อง', 'notify.system')}</div>
      <div class="card"><h4>${ic('shield')} ความปลอดภัย</h4>${tog('ยืนยันตัวตนก่อนเติมยา', 'settings.refillAuth', 'ปลดล็อกฝาได้เฉพาะผู้ดูแล')}
        <button class="srow" data-act="restart"><span><b>เริ่มระบบกล่องยาใหม่</b><small>${dv.restarting ? 'กำลังเริ่มใหม่…' : 'ใช้เวลาประมาณ 3 วินาที'}</small></span>${ic('rotate-cw')}</button>
        <button class="srow" data-act="new-day"><span><b>เริ่มวันใหม่ (จำลอง)</b><small>เก็บผลวันนี้ลงรายงาน แล้วเริ่มตารางใหม่</small></span>${ic('sunrise')}</button>
        <button class="srow danger" data-act="reset"><span><b>รีเซ็ตการสาธิต</b><small>คืนค่าข้อมูลตัวอย่างทั้งหมด</small></span>${ic('refresh-ccw')}</button></div>
      <small class="muted center">เว็บสาธิต • ไม่มีการเก็บข้อมูลจริง ไม่ส่ง LINE จริง ไม่ติดต่อหน่วยฉุกเฉิน</small>
    </div>`;
}

function notifications() {
  const N = state.notifications;
  return `<header class="hd"><button class="hd-back" data-act="nav" data-arg="home" aria-label="กลับ">${ic('chevron-left')}</button><div><h2>ประวัติแจ้งเตือน</h2><small>${N.length} รายการ${state.queue.length ? ` • ค้างส่ง ${state.queue.length}` : ''}</small></div></header>
    <div class="bd"><div class="card list">${N.length ? N.map((n) => `<button class="row" data-act="nav" data-arg="line"><span class="ndot ${n.urgent ? 'u' : ''}">${ic(n.urgent ? 'triangle-alert' : 'bell')}</span><span><b>${esc(n.title)}</b><small>${esc(n.text)}</small></span><em>${n.time}</em></button>`).join('') : `<div class="row"><span><b>ยังไม่มีแจ้งเตือนใหม่</b><small>ลองกดสถานการณ์ด้านล่าง หรือแตะรับยาที่ตัวเครื่อง</small></span></div>`}</div>
    ${state.queue.length ? `<div class="card list">${state.queue.map((n) => `<div class="row"><span class="ndot">${ic('cloud-off')}</span><span><b>${esc(n.title)}</b><small>รอส่งเมื่อกลับมาออนไลน์</small></span><em>${n.time}</em></div>`).join('')}</div>` : ''}</div>`;
}

const SCREENS = { home, meds, refill, settings, notifications, camera: (p) => renderCamera(p), reports: renderReports, line: renderLine };
const AFTER = {
  home: (v) => { const c = v.querySelector('#home-cam'); if (c) drawStill(c); },
  camera: afterCamera, line: afterLine,
};

// ---------- sheets ----------
let callTimer;
const SHEETS = {
  call: () => `<div class="callui"><div class="avatar xl">ส</div><h3>${esc(state.settings.elder)}</h3><p id="call-state">กำลังโทร… (จำลอง)</p><small class="muted">ไม่มีการโทรออกจริง</small><button class="endcall" data-act="close-sheet" aria-label="วางสาย">${ic('phone-off')}</button></div>`,
  photo: () => `<h3>ส่งรูปให้แม่</h3><p class="muted">รูปจะแสดงบนหน้าจอกล่องยา (จำลอง)</p><div class="photos">${[['หลาน ๆ วันเกิด', '#f4c9a8', '🎂'], ['ดอกไม้หน้าบ้าน', '#bfe0c2', '🌼'], ['ครอบครัวพร้อมหน้า', '#c9d6f2', '👨‍👩‍👧']].map(([t, c, e]) => `<button data-act="photo-send" data-arg="${t}" style="background:${c}"><span>${e}</span><b>${t}</b></button>`).join('')}</div>`,
  clips: () => `<h3>คลิปย้อนหลัง</h3><p class="muted">บันทึกช่วงที่มีการหยิบถ้วยยา (ภาพจำลอง)</p><div class="clips">${clipList().map((cl) => `<button class="clip" data-act="clip" data-arg="${cl.label}"><span class="thumb">${ic('play')}</span><span><b>${cl.label}</b><small>${cl.note}</small></span></button>`).join('')}</div>`,
  alarm: () => `<h3>เสียงเตือน</h3><div class="opts big">${[['chime', 'ระฆังลม'], ['bell', 'กระดิ่ง'], ['soft', 'นุ่มนวล']].map(([k, l]) => `<button class="${state.device.reminderSound === k ? 'on' : ''}" data-act="sound-pick" data-arg="${k}">${l}</button>`).join('')}</div>
    <button class="p-btn wide ghost" data-act="sound-test">${ic('play')} ฟังตัวอย่าง</button><button class="p-btn wide" data-act="remote-alert">${ic('bell-ring')} ส่งเสียงเตือนไปที่กล่องตอนนี้</button>`,
  snapshot: () => `<h3>ภาพที่ถ่ายไว้</h3>${snapshots[0] ? `<img class="snap" src="${snapshots[0].url}" alt="ภาพจากกล้องจำลอง"><p class="muted">ถ่ายเมื่อ ${snapshots[0].t} น. • ภาพจำลอง</p><a class="p-btn wide" href="${snapshots[0].url}" download="kinyayang-snapshot-demo.jpg">${ic('download')} บันทึกภาพ</a>` : '<p class="muted">ยังไม่มีภาพ</p>'}`,
  event: (arg) => eventSheet(arg),
  dose: (id) => {
    const d = A.dose(id);
    return `<h3>มื้อ${d.label} • ${d.time} น.</h3>
      ${[['จ่ายยาแล้ว', d.dispensedAt], ['หยิบถ้วยยาแล้ว', d.pickedAt], ['ผู้ใช้ยืนยันว่ารับประทานแล้ว', d.confirmedAt]].map(([l, t]) => `<div class="kv"><span>${l}</span><b class="${t ? 'ok' : ''}">${t ? t + ' น.' : 'ยังไม่ได้ยืนยัน'}</b></div>`).join('')}
      <div class="kv"><span>ยาในมื้อนี้</span><b>${A.doseItems(id).map((s) => s.name).join(', ') || '—'}</b></div>
      <small class="muted">สถานะทั้งสามแยกจากกัน การหยิบถ้วยไม่ได้ถือว่ากินยาแล้ว</small>
      ${d.status === 'picked' ? `<button class="p-btn wide" data-act="care-confirm">ผู้ดูแลบันทึกว่าทานแล้ว</button>` : ''}
      ${d.pickedAt ? `<button class="p-btn wide ghost" data-act="clip" data-arg="${d.label} ${d.pickedAt}">${ic('play')} ดูคลิปช่วงหยิบยา</button>` : ''}
      ${['due', 'missed'].includes(d.status) ? `<button class="p-btn wide" data-act="remote-alert">${ic('bell-ring')} ส่งเสียงเตือนแม่</button>` : ''}`;
  },
  med: (n) => {
    const s = INV()[n - 1];
    return `<h3>${s.name ? 'แก้ไขยา' : 'เพิ่มยา'} • ช่อง ${n}</h3><form id="med-form" data-slot="${n}">
      <label>ชื่อยา (ตัวอย่าง)<input name="name" type="text" value="${esc(s.name || `ยาตัวอย่าง ${'ABCDEFGH'[n - 1]}`)}" maxlength="30"></label>
      <label>ย้ายไปตลับช่อง<select name="slot">${INV().map((x) => `<option value="${x.slot}" ${x.slot === n ? 'selected' : ''} ${x.name && x.slot !== n ? 'disabled' : ''}>ช่อง ${x.slot}${x.name && x.slot !== n ? ' (มียา)' : ''}</option>`).join('')}</select></label>
      <div class="frow"><label>สีเม็ดยา<select name="color">${Object.keys(PILL_COLORS).map((c) => `<option value="${c}" ${s.color === c ? 'selected' : ''}>${{ white: 'ขาว', yellow: 'เหลือง', green: 'เขียว', pink: 'ชมพู', orange: 'ส้ม', blue: 'ฟ้า' }[c]}</option>`).join('')}</select></label>
      <label>รูปร่าง<select name="shape">${Object.entries(SHAPES).map(([k, l]) => `<option value="${k}" ${s.shape === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
      <div class="frow"><label>เม็ดต่อมื้อ<select name="perDose"><option ${s.perDose === 1 ? 'selected' : ''}>1</option><option ${s.perDose === 2 ? 'selected' : ''}>2</option></select></label>
      <label>จำนวนคงเหลือ<input name="qty" type="number" min="0" max="${s.max}" value="${s.qty}"></label></div>
      <fieldset><legend>มื้อที่ต้องเตือน</legend>${state.medication.schedule.map((d) => `<label class="ck"><input type="checkbox" name="dose" value="${d.id}" ${s.doses.includes(d.id) ? 'checked' : ''}> ${d.label} ${d.time}</label>`).join('')}</fieldset>
      <button type="button" class="p-btn wide" data-act="med-save">บันทึก</button></form>`;
  },
};

function openSheet(name, arg) {
  P.sheet = name; P.sheetArg = arg;
  sheetEl.querySelector('.sheet-in').innerHTML = `<button class="sheet-x" data-act="close-sheet" aria-label="ปิด">×</button>` + SHEETS[name](arg);
  sheetEl.hidden = false;
  window.lucide?.createIcons();
  clearInterval(callTimer);
  if (name === 'call') {
    let t = -2;
    callTimer = setInterval(() => { t++; const el = document.getElementById('call-state'); if (el && t >= 0) el.textContent = `กำลังคุย ${fmt(t).replace(/^00:/, '0:')} (จำลอง)`; }, 1000);
    A.log('call', 'ผู้ดูแลโทรหาแม่ (จำลอง)');
  }
}
function closeSheet() { P.sheet = null; sheetEl.hidden = true; clearInterval(callTimer); }

function toast(text) {
  const t = root.querySelector('#ptoast');
  t.textContent = text; t.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2400);
}

// ---------- navigation & rendering ----------
function nav(name, params = {}) {
  if (!SCREENS[name]) return;
  if (P.screen === 'camera' && name !== 'camera') A.cameraDisconnect();
  closeSheet();
  P.screen = name; P.params = params;
  if (name === 'line') { state.line.unread = 0; }
  render(true);
  if (name === 'camera' && !params.clip) A.cameraConnect();
  view.querySelector('.bd')?.scrollTo(0, 0);
  emit('PHONE_NAV', { name });
}

let pending = false;
function schedule() { if (!pending) { pending = true; requestAnimationFrame(() => { pending = false; render(); }); } }

function render(force = false) {
  if (P.inputting && !force) return;
  const html = SCREENS[P.screen](P.params);
  if (html !== P.last || force) {
    const sc = view.querySelector('.bd')?.scrollTop || 0;
    const act = document.activeElement?.id;
    const vals = {};
    view.querySelectorAll('input[type=text][id]').forEach((i) => { if (i === document.activeElement) vals[i.id] = i.value; });
    view.innerHTML = html;
    P.last = html;
    const bd = view.querySelector('.bd');
    if (bd) bd.scrollTop = sc;
    for (const id in vals) { const el = document.getElementById(id); if (el) el.value = vals[id]; }
    if (act && vals[act] !== undefined) document.getElementById(act)?.focus();
    window.lucide?.createIcons();
    AFTER[P.screen]?.(view, P.params);
  }
  root.querySelector('#sb-time').textContent = fmt(state.simulation.time);
  root.querySelectorAll('.tabbar button').forEach((b) => b.classList.toggle('on', b.dataset.arg === P.screen || (b.dataset.arg === 'meds' && P.screen === 'refill')));
  root.querySelector('.tabbar').hidden = P.screen === 'line';
  root.classList.toggle('is-line', P.screen === 'line');
  const mb = document.getElementById('ms-badge');
  if (mb) { mb.hidden = !state.line.unread; mb.textContent = state.line.unread; }
}

function showBanner(msg) {
  bannerEl.innerHTML = `<span class="lineic">LINE</span><div><b>กินยายัง <em>${msg.time}</em></b><span>${esc(msg.title)}</span></div>`;
  bannerEl.classList.toggle('urgent', !!msg.urgent);
  bannerEl.hidden = false;
  gsap.killTweensOf(bannerEl);
  gsap.fromTo(bannerEl, { y: -90, opacity: 0 }, { y: 0, opacity: 1, duration: 0.45, ease: 'back.out(1.4)' });
  gsap.to(bannerEl, { y: -90, opacity: 0, duration: 0.35, delay: 5, onComplete: () => { bannerEl.hidden = true; } });
}

// ---------- actions ----------
const ctx = { nav, sheet: openSheet, toast, act: (name, arg) => ACTS[name]?.(arg, null, ctx) };
const ACTS = {
  ...cameraActs, ...reportActs, ...lineActs,
  nav: (a) => nav(a),
  sheet: (a) => { const [n, arg] = a.split(/:(.*)/); openSheet(n, arg); },
  'close-sheet': closeSheet,
  talk: () => { nav('camera'); toast('กดปุ่มไมค์ค้างไว้เพื่อพูดกับแม่'); },
  clip: (a) => nav('camera', { clip: a }),
  'remote-alert': () => { if (A.remoteAlert()) toast('ส่งเสียงเตือนไปที่กล่องยาแล้ว'); },
  'help-ack': () => { A.ackHelp(); toast('รับทราบแล้ว แจ้งไปที่หน้าจอกล่องยา'); },
  'care-confirm': () => { if (A.confirmTaken('caregiver')) { closeSheet(); toast('บันทึกแล้ว: ผู้ดูแลยืนยันแทน'); } },
  toggle: (path) => setPath(path, !getPath(path)),
  slot: (a) => { const n = Number(a); P.selSlot = n; if (state.refill.active) A.selectSlot(n, 'app'); else api.selectHotspot && state.device.doorOpen && A.selectSlot(n, 'app'); },
  'med-edit': (a) => openSheet('med', Number(a)),
  'med-add': () => { const e = INV().find((s) => !s.name); if (!e) return toast('ตลับยาเต็มทั้ง 8 ช่องแล้ว'); openSheet('med', e.slot); },
  'med-remove': (a) => { A.removeMed(Number(a)); toast(`นำยาออกจากช่อง ${a} แล้ว`); },
  'med-save': () => {
    const f = document.getElementById('med-form');
    const from = Number(f.dataset.slot), to = Number(f.slot.value);
    const data = { name: f.name.value.trim() || `ยาตัวอย่าง ${'ABCDEFGH'[to - 1]}`, color: f.color.value, shape: f.shape.value, perDose: Number(f.perDose.value), qty: Number(f.qty.value) || 0, doses: [...f.querySelectorAll('input[name=dose]:checked')].map((i) => i.value) };
    if (to !== from) A.removeMed(from);
    A.saveMed(to, data);
    P.selSlot = to;
    closeSheet(); toast('บันทึกแล้ว จอที่ตัวเครื่องอัปเดตตาม');
  },
  'refill-start': () => { nav('refill'); A.requestRefill('app'); },
  'refill-auth': () => { A.authenticate(); toast('ยืนยันตัวตนแล้ว กำลังปลดล็อกฝา'); },
  'refill-cancel': () => A.cancelAuth(),
  'refill-finish': () => { A.finishRefill(); nav('meds'); toast('ปิดฝาและล็อกเครื่องแล้ว'); },
  'fill-amt': (a) => { const s = INV()[state.refill.selected - 1]; const room = s.max - s.qty; P.fill[s.slot] = Math.max(0, Math.min(room, (P.fill[s.slot] ?? room) + Number(a))); },
  'fill-do': () => { const s = INV()[state.refill.selected - 1]; const room = s.max - s.qty; const n = A.addPills(s.slot, Math.min(room, P.fill[s.slot] ?? room)); delete P.fill[s.slot]; toast(`บันทึกเรียบร้อย เติมช่อง ${s.slot} ${n} เม็ด`); },
  'cart-toggle': () => (state.refill.removed ? A.insertCartridge() : A.removeCartridge()),
  'photo-send': (a) => { closeSheet(); if (!state.device.online) return toast('กล่องยาออฟไลน์ ส่งรูปไม่ได้'); A.flash(`ลูกส่งรูป “${a}” มาให้ค่ะ`, 'info', 4000); A.log('photo', `ส่งรูป “${a}” ไปที่จอกล่องยา`); toast('ส่งรูปไปที่หน้าจอกล่องยาแล้ว'); },
  'sound-pick': (a) => { A.setDevice('reminderSound', a); play('reminder'); if (P.sheet === 'alarm') openSheet('alarm'); },
  'sound-test': () => play('reminder'),
  restart: () => { A.restartDevice(); toast('สั่งเริ่มระบบกล่องยาใหม่'); },
  'new-day': () => { A.newDay(); toast('เริ่มวันใหม่ (จำลอง)'); },
  reset: () => { A.resetDemo(); toast('คืนค่าข้อมูลสาธิตแล้ว'); },
};

export function initPhone() {
  root = document.getElementById('phone-screen');
  root.innerHTML = `<div class="sb"><b id="sb-time">08:00</b><span>${ic('signal')}${ic('wifi')}${ic('battery-full')}</span></div>
    <div class="view" id="view"></div>
    <nav class="tabbar" aria-label="เมนูหลัก">
      <button data-act="nav" data-arg="home">${ic('house')}<span>หน้าแรก</span></button>
      <button data-act="nav" data-arg="meds">${ic('pill')}<span>กล่องยา</span></button>
      <button data-act="nav" data-arg="camera" class="cam"><i class="fab">${ic('video')}</i><span>กล้องสด</span></button>
      <button data-act="nav" data-arg="reports">${ic('clipboard-check')}<span>รายงาน</span></button>
      <button data-act="nav" data-arg="settings">${ic('sliders-horizontal')}<span>ตั้งค่า</span></button>
    </nav>
    <button class="banner" id="banner" hidden></button>
    <div class="sheet-bg" id="sheet" hidden><div class="sheet-in"></div></div>
    <div class="ptoast" id="ptoast"></div><div class="homebar"></div>`;
  view = root.querySelector('#view');
  sheetEl = root.querySelector('#sheet');
  bannerEl = root.querySelector('#banner');

  root.addEventListener('click', (e) => {
    if (e.target === sheetEl) return closeSheet();
    const t = e.target.closest('[data-act]');
    if (!t || t.disabled) return;
    const fn = ACTS[t.dataset.act];
    if (!fn) return console.warn('no action', t.dataset.act);
    play('tap');
    fn(t.dataset.arg, t, ctx);
    schedule();
  });
  root.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('g[data-act]')) { e.preventDefault(); e.target.dispatchEvent(new MouseEvent('click', { bubbles: true })); } });
  root.addEventListener('input', (e) => {
    const p = e.target.dataset.input;
    if (!p) return;
    P.inputting = true;
    setPath(p, Number(e.target.value));
    const out = e.target.closest('label')?.querySelector('em, b:last-child');
    if (out) out.textContent = e.target.value + '%';
  });
  root.addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset.input) { P.inputting = false; if (t.dataset.input === 'device.volume') play('confirm'); return render(true); }
    const c = t.dataset.change;
    if (!c) return;
    if (c === 'dose-time') { A.setDoseTime(t.dataset.arg, t.value); toast('ปรับเวลาแล้ว จอที่ตัวเครื่องอัปเดตตาม'); }
    else setPath(c, t.value.trim() || getPath(c));
  });
  root.addEventListener('pointerdown', (e) => { const h = e.target.closest('[data-hold]'); if (h) { e.preventDefault(); holdStart(h.dataset.hold, h.dataset.arg); } });
  window.addEventListener('pointerup', holdEnd);
  window.addEventListener('pointercancel', holdEnd);
  bannerEl.addEventListener('click', () => { gsap.killTweensOf(bannerEl); bannerEl.hidden = true; nav('line'); api.setPane?.('app'); });

  on('*', (p, type) => { if (type !== 'PHONE_NAV') schedule(); });
  on('LINE_NOTIFICATION_CREATED', (msg) => { if (P.screen === 'line') state.line.unread = 0; showBanner(msg); });
  on('CARTRIDGE_SELECTED', ({ slot }) => { P.selSlot = slot; });
  on('REFILL_AUTH_REQUESTED', ({ source }) => { if (source === 'device' && P.screen !== 'refill') nav('refill'); });
  on('REFILL_STARTED', () => { if (!['refill'].includes(P.screen)) nav('refill'); });
  on('REFILL_COMPLETED', () => { if (P.screen === 'refill') nav('meds'); });
  on('RESET', () => { P.selSlot = 3; P.fill = {}; nav('home'); });

  const wrap = document.getElementById('phone-wrap'), phone = document.getElementById('phone');
  const fit = () => { if (!wrap.clientHeight) return; const w = wrap.clientWidth, h = wrap.clientHeight; const narrow = w < 500; /* iPhone proportion 390x844; on a real phone-sized screen just fill it */ const s = narrow ? 1 : Math.min((h - 28) / 844, (w - 28) / 390); phone.style.width = (narrow ? w : 390) + 'px'; phone.style.height = (narrow ? h : 844) + 'px'; phone.style.setProperty('--ps', s.toFixed(3)); phone.classList.toggle('fill', narrow); };
  new ResizeObserver(fit).observe(wrap);
  fit();

  Object.assign(api, { nav, phoneToast: toast, phoneScreen: () => P.screen, openSheet, closeSheet, phoneAct: ctx.act });
  render(true);
}
