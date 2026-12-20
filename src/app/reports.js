// รายงาน: รายวัน / รายสัปดาห์ / 4 สัปดาห์ + ส่งออก PDF (ข้อมูลสาธิต)
import { state, fmt, simDate, thDate, TH_D } from '../core/store.js';
import * as A from '../core/actions.js';
import { DOSE_IDS, PILL_COLORS } from '../data/demo.js';

const ic = (n) => `<i data-lucide="${n}"></i>`;
const R = { period: 'week', sel: 0 };
const LABEL = { morning: 'เช้า', noon: 'กลางวัน', evening: 'เย็น', bedtime: 'ก่อนนอน' };
const ELAPSED = ['confirmed', 'picked', 'missed'];
export const STATUS_FULL = {
  confirmed: 'ผู้ใช้ยืนยันว่ารับประทานแล้ว', picked: 'หยิบถ้วยยาแล้ว • ยังไม่ได้ยืนยัน', dispensed: 'จ่ายยาแล้ว • ยังไม่ได้หยิบ',
  missed: 'ไม่ได้หยิบยา', due: 'ถึงเวลา รอรับยา', pending: 'ยังไม่ถึงเวลา',
};

export function dayRecord(off) {
  if (off === 0) {
    const doses = {};
    for (const d of state.medication.schedule) doses[d.id] = { s: d.status, late: !!d.late, t: d.pickedAt || null, time: d.time };
    return { off: 0, doses, online: state.device.online ? 'ออนไลน์' : 'ออฟไลน์อยู่' };
  }
  return state.medication.history.find((h) => h.off === off) || { off, doses: {}, online: '-' };
}

export function stats(days) {
  const s = { total: 0, picked: 0, confirmed: 0, missed: 0, late: 0 };
  for (let off = -(days - 1); off <= 0; off++) {
    const r = dayRecord(off);
    for (const id of DOSE_IDS) {
      const d = r.doses[id];
      if (!d || !ELAPSED.includes(d.s)) continue;
      s.total++;
      if (d.s !== 'missed') s.picked++;
      if (d.s === 'confirmed') s.confirmed++;
      if (d.s === 'missed') s.missed++;
      if (d.late) s.late++;
    }
  }
  s.rate = s.total ? Math.round((s.picked / s.total) * 100) : 0;
  s.crate = s.total ? Math.round((s.confirmed / s.total) * 100) : 0;
  return s;
}

const cell = (d, off, id) => {
  const s = d?.s || 'pending';
  const cls = s === 'confirmed' ? 'ok' : s === 'picked' ? 'pk' : s === 'missed' ? 'ms' : s === 'dispensed' || s === 'due' ? 'du' : '';
  const sym = s === 'confirmed' || s === 'picked' ? '✓' : s === 'missed' ? '!' : s === 'due' || s === 'dispensed' ? '•' : '';
  return `<button class="rc ${cls} ${d?.late ? 'late' : ''}" data-act="rep-event" data-arg="${off}:${id}" aria-label="${LABEL[id]} ${STATUS_FULL[s]}">${sym}</button>`;
};

function weekGrid() {
  const offs = [-6, -5, -4, -3, -2, -1, 0];
  const recs = offs.map(dayRecord);
  let h = `<div class="rgrid"><span></span>${offs.map((o) => `<b class="${o === 0 ? 'today' : ''}">${TH_D[simDate(o).getDay()]}</b>`).join('')}`;
  for (const id of DOSE_IDS) h += `<span>${LABEL[id]}</span>${recs.map((r) => cell(r.doses[id], r.off, id)).join('')}`;
  h += `<span>ครบวัน</span>${recs.map((r) => { const all = DOSE_IDS.every((id) => ['confirmed', 'picked'].includes(r.doses[id]?.s)); return `<i class="star ${all ? 'on' : ''}">★</i>`; }).join('')}</div>`;
  return h;
}

function monthView() {
  const offs = Array.from({ length: 28 }, (_, i) => i - 27);
  const pct = (o) => { const r = dayRecord(o); const el = DOSE_IDS.filter((id) => ELAPSED.includes(r.doses[id]?.s)); return el.length ? el.filter((id) => r.doses[id].s !== 'missed').length / el.length : null; };
  const bars = offs.map((o, i) => { const p = pct(o); const hh = p == null ? 2 : 6 + p * 50; return `<rect x="${i * 10 + 1}" y="${60 - hh}" width="7" height="${hh}" rx="2" fill="${p == null ? '#ffffff33' : p === 1 ? '#A8C5A2' : p >= 0.75 ? '#D4AA54' : '#D9534F'}" ${o === R.sel ? 'stroke="#fff" stroke-width="1.5"' : ''}/>`; }).join('');
  const cal = offs.map((o) => { const p = pct(o); return `<button class="cal ${p == null ? '' : p === 1 ? 'ok' : p >= 0.75 ? 'pk' : 'ms'} ${o === R.sel ? 'sel' : ''}" data-act="rep-day" data-arg="${o}">${simDate(o).getDate()}</button>`; }).join('');
  return `<svg class="bars" viewBox="0 0 280 62" role="img" aria-label="อัตราหยิบยารายวัน 28 วัน">${bars}</svg><div class="calgrid">${cal}</div>`;
}

function dayDetail(off) {
  const r = dayRecord(off);
  return `<div class="card"><h4>${ic('calendar')} ${off === 0 ? 'วันนี้' : thDate(simDate(off))}</h4>${DOSE_IDS.map((id) => {
    const d = r.doses[id] || { s: 'pending' };
    return `<button class="row" data-act="rep-event" data-arg="${off}:${id}"><span class="rdot ${d.s}"></span><span><b>มื้อ${LABEL[id]}${d.t ? ` • ${d.t} น.` : ''}</b><small>${STATUS_FULL[d.s]}${d.late ? ' • หยิบช้า' : ''}</small></span>${ic('chevron-right')}</button>`;
  }).join('')}<small class="muted">การเชื่อมต่อ: ${r.online}</small></div>`;
}

export function renderReports() {
  const days = R.period === 'day' ? 1 : R.period === 'week' ? 7 : 28;
  const s = stats(days);
  const from = simDate(-(days - 1)), to = simDate(0);
  const inv = state.medication.inventory.filter((x) => x.name);
  const camLog = state.log.filter((l) => ['camera', 'audio'].includes(l.type)).slice(0, 5);
  const netLog = state.log.filter((l) => ['online', 'offline', 'power', 'restart'].includes(l.type)).slice(0, 5);
  const dayLog = state.log.filter((l) => !['camera', 'audio'].includes(l.type)).slice(0, 12);
  return `<header class="hd tall"><div><h2>รายงานของแม่</h2><small>${days === 1 ? thDate(to) : `${thDate(from)} – ${thDate(to)}`} • ข้อมูลสาธิต</small></div></header>
    <div class="bd rep">
      <div class="rep-top">
        <div class="pseg">${[['day', 'รายวัน'], ['week', 'รายสัปดาห์'], ['month', '4 สัปดาห์']].map(([k, l]) => `<button class="${R.period === k ? 'on' : ''}" data-act="rep-period" data-arg="${k}">${l}</button>`).join('')}</div>
        <h3>หยิบยา ${s.picked} จาก ${s.total} มื้อ (${s.rate}%)</h3>
        ${R.period === 'week' ? weekGrid() : R.period === 'month' ? monthView() : ''}
      </div>
      <div class="tiles">
        <div><b>${s.rate}%</b><small>อัตราหยิบยา</small></div><div><b>${s.crate}%</b><small>ผู้ใช้ยืนยันว่าทานแล้ว</small></div>
        <div class="${s.missed ? 'bad' : ''}"><b>${s.missed}</b><small>มื้อที่ไม่ได้หยิบ</small></div><div><b>${s.late}</b><small>หยิบช้ากว่าเวลา</small></div>
      </div>
      ${R.period === 'day' ? dayDetail(0) + `<div class="card"><h4>${ic('list')} ลำดับเหตุการณ์วันนี้</h4><ul class="tl">${dayLog.map((l) => `<li><b>${l.time}</b><span>${l.text}</span></li>`).join('')}</ul></div>` : dayDetail(R.sel)}
      <div class="card"><h4>${ic('package')} ยาคงเหลือ</h4>${inv.map((x) => `<div class="invbar"><span>ช่อง ${x.slot} • ${x.name}</span><b class="${x.qty <= 5 ? 'low' : ''}">${x.qty}/${x.max}</b><i><u style="width:${(x.qty / x.max) * 100}%;background:${x.qty <= 5 ? '#D9534F' : PILL_COLORS[x.color]}"></u></i></div>`).join('')}</div>
      <div class="card"><h4>${ic('video')} ประวัติการใช้กล้อง</h4><ul class="tl">${camLog.length ? camLog.map((l) => `<li><b>${l.time}</b><span>${l.text}</span></li>`).join('') : '<li class="muted">วันนี้ยังไม่มีการเปิดกล้อง</li>'}</ul><button class="linkrow" data-act="sheet" data-arg="clips">${ic('film')}<span>ดูคลิปย้อนหลัง</span></button></div>
      <div class="card"><h4>${ic('wifi')} ประวัติการเชื่อมต่อ</h4><ul class="tl">${netLog.map((l) => `<li><b>${l.time}</b><span>${l.text}</span></li>`).join('')}<li><b>${thDate(simDate(-6))}</b><span>ออฟไลน์ 1 ชม. 20 นาที ซิงก์ข้อมูลย้อนหลังแล้ว</span></li></ul></div>
      <button class="p-btn wide" data-act="pdf">${ic('file-down')} ส่งออก PDF ${days === 1 ? 'วันนี้' : days === 7 ? '7 วัน' : '4 สัปดาห์'}ให้หมอ</button>
      <small class="muted center">รายงานที่ส่งออกจะระบุว่าเป็นข้อมูลสาธิต</small>
    </div>`;
}

export function eventSheet(arg) {
  const [o, id] = arg.split(':');
  const off = Number(o);
  const d = dayRecord(off).doses[id] || { s: 'pending' };
  const canClip = ['confirmed', 'picked'].includes(d.s);
  const isTodayPicked = off === 0 && d.s === 'picked';
  return `<h3>มื้อ${LABEL[id]} • ${off === 0 ? 'วันนี้' : thDate(simDate(off))}</h3>
    <div class="kv"><span>สถานะ</span><b>${STATUS_FULL[d.s]}</b></div>
    <div class="kv"><span>เวลาหยิบถ้วย</span><b>${d.t ? d.t + ' น.' : '—'}</b></div>
    <div class="kv"><span>ตรงเวลา</span><b>${d.s === 'missed' || !d.t ? '—' : d.late ? 'ช้ากว่ากำหนด' : 'ตรงเวลา'}</b></div>
    <small class="muted">ระบบแยก “หยิบถ้วยยา” ออกจาก “ยืนยันว่ารับประทานแล้ว” เสมอ การหยิบถ้วยไม่ได้แปลว่ากินยาแล้ว</small>
    ${canClip ? `<button class="p-btn wide" data-act="clip" data-arg="${LABEL[id]} ${d.t || ''}">${ic('play')} เปิดคลิปจากกล้องช่วงนั้น</button>` : ''}
    ${isTodayPicked ? `<button class="p-btn wide ghost" data-act="care-confirm">ผู้ดูแลบันทึกว่าทานแล้ว</button>` : ''}`;
}

export const reportActs = {
  'rep-period': (a) => { R.period = a; },
  'rep-day': (a) => { R.sel = Number(a); },
  'rep-event': (a, _, ctx) => ctx.sheet('event', a),
  pdf: (_, __, ctx) => { exportPdf(R.period === 'day' ? 1 : R.period === 'week' ? 7 : 28); ctx.toast('สร้างไฟล์ PDF แล้ว (ข้อมูลสาธิต)'); },
};

// ---------- PDF: วาดรายงานลง canvas แล้วห่อเป็น PDF หน้าเดียว (ไม่ใช้ไลบรารี) ----------
export function exportPdf(days = 7) {
  const W = 1240, H = 1754, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const F = '"IBM Plex Sans Thai","Noto Sans Thai",sans-serif';
  const T = (s, x, y, size, color = '#17352b', w = 400, align = 'left') => { g.font = `${w} ${size}px ${F}`; g.fillStyle = color; g.textAlign = align; g.fillText(s, x, y); };
  g.fillStyle = '#FAF8F0'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#28634B'; g.fillRect(0, 0, W, 190);
  T('กินยายัง — รายงานการรับยา', 70, 95, 50, '#fff', 700);
  T(`${state.settings.elder} • ${thDate(simDate(-(days - 1)))} – ${thDate(simDate(0))} ${simDate(0).getFullYear() + 543}`, 70, 148, 28, '#dfeee4');
  g.save(); g.translate(W / 2, H / 2); g.rotate(-0.5); T('ข้อมูลสาธิต • DEMO DATA', 0, 0, 120, 'rgba(217,83,79,0.10)', 700, 'center'); g.restore();
  g.fillStyle = '#D9534F'; g.fillRect(W - 330, 60, 260, 56); T('ข้อมูลสาธิต ไม่ใช่ข้อมูลจริง', W - 200, 97, 22, '#fff', 600, 'center');
  const s = stats(days);
  T(`หยิบยา ${s.picked} จาก ${s.total} มื้อ (${s.rate}%)`, 70, 280, 46, '#123C30', 700);
  [['อัตราหยิบยา', s.rate + '%'], ['ผู้ใช้ยืนยันว่าทานแล้ว', s.crate + '%'], ['ไม่ได้หยิบ', s.missed + ' มื้อ'], ['หยิบช้า', s.late + ' มื้อ']].forEach(([l, v], i) => {
    const x = 70 + i * 280;
    g.fillStyle = '#fff'; g.beginPath(); g.roundRect(x, 320, 260, 130, 18); g.fill();
    T(v, x + 24, 385, 44, '#28634B', 700); T(l, x + 24, 425, 22, '#6b7d74');
  });
  // grid
  const n = Math.min(days, 28), offs = Array.from({ length: n }, (_, i) => i - (n - 1));
  const cw = Math.min(120, 1000 / n), gx = 190, gy = 540;
  T('ตารางการรับยา', 70, 505, 30, '#123C30', 700);
  offs.forEach((o, i) => T(n > 7 ? String(simDate(o).getDate()) : `${TH_D[simDate(o).getDay()]} ${simDate(o).getDate()}`, gx + i * cw + cw / 2, gy, n > 7 ? 16 : 22, '#6b7d74', 500, 'center'));
  DOSE_IDS.forEach((id, r) => {
    T(LABEL[id], 70, gy + 52 + r * 62, 24, '#17352b', 500);
    offs.forEach((o, i) => {
      const d = dayRecord(o).doses[id]; const st = d?.s || 'pending';
      g.fillStyle = st === 'confirmed' ? '#28634B' : st === 'picked' ? '#D4AA54' : st === 'missed' ? '#D9534F' : '#e4e2d6';
      g.beginPath(); g.roundRect(gx + i * cw + 3, gy + 20 + r * 62, cw - 6, 46, 8); g.fill();
      if (n <= 7) T(st === 'missed' ? 'ไม่ได้หยิบ' : d?.t || '', gx + i * cw + cw / 2, gy + 51 + r * 62, 20, '#fff', 600, 'center');
    });
  });
  const ly = gy + 300;
  [['#28634B', 'ผู้ใช้ยืนยันว่ารับประทานแล้ว'], ['#D4AA54', 'หยิบถ้วยยาแล้ว ยังไม่ได้ยืนยัน'], ['#D9534F', 'ไม่ได้หยิบยา']].forEach(([col, l], i) => { g.fillStyle = col; g.fillRect(70 + i * 380, ly, 26, 26); T(l, 106 + i * 380, ly + 21, 20, '#40564d'); });
  T('ยาคงเหลือในกล่อง', 70, ly + 110, 30, '#123C30', 700);
  state.medication.inventory.filter((x) => x.name).forEach((x, i) => {
    const y = ly + 150 + i * 58;
    T(`ช่อง ${x.slot}  ${x.name}`, 70, y + 26, 24);
    g.fillStyle = '#e4e2d6'; g.beginPath(); g.roundRect(560, y + 6, 460, 22, 11); g.fill();
    g.fillStyle = x.qty <= 5 ? '#D9534F' : '#28634B'; g.beginPath(); g.roundRect(560, y + 6, 460 * (x.qty / x.max), 22, 11); g.fill();
    T(`${x.qty}/${x.max} เม็ด`, 1170, y + 26, 22, x.qty <= 5 ? '#D9534F' : '#17352b', 600, 'right');
  });
  const ey = ly + 150 + 6 * 58 + 60;
  T('เหตุการณ์ล่าสุด', 70, ey, 30, '#123C30', 700);
  state.log.slice(0, 9).forEach((l, i) => { T(l.time, 70, ey + 46 + i * 38, 22, '#28634B', 600); T(l.text, 170, ey + 46 + i * 38, 22); });
  T('เอกสารนี้สร้างจากเว็บสาธิต “กินยายัง” ข้อมูลยา บุคคล และเหตุการณ์ทั้งหมดเป็นข้อมูลสมมติ ไม่ใช่เวชระเบียน', W / 2, H - 60, 20, '#6b7d74', 400, 'center');

  const bin = atob(c.toDataURL('image/jpeg', 0.9).split(',')[1]);
  const img = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) img[i] = bin.charCodeAt(i);
  const enc = new TextEncoder(), parts = [], offsets = [];
  let len = 0;
  const push = (d) => { const u = typeof d === 'string' ? enc.encode(d) : d; parts.push(u); len += u.length; };
  const obj = (n, body, stream) => { offsets[n] = len; push(`${n} 0 obj\n${body}\n`); if (stream) { push('stream\n'); push(stream); push('\nendstream\n'); } push('endobj\n'); };
  push('%PDF-1.4\n');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  obj(3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>');
  obj(4, `<< /Type /XObject /Subtype /Image /Width ${W} /Height ${H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.length} >>`, img);
  const content = 'q 595 0 0 842 0 0 cm /Im0 Do Q';
  obj(5, `<< /Length ${content.length} >>`, content);
  const xref = len;
  push('xref\n0 6\n0000000000 65535 f \n');
  for (let i = 1; i <= 5; i++) push(String(offsets[i]).padStart(10, '0') + ' 00000 n \n');
  push(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  const blob = new Blob(parts, { type: 'application/pdf' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `kinyayang-report-demo-${days}d.pdf`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  A.log('report', `ส่งออกรายงาน PDF ${days} วัน (ข้อมูลสาธิต)`);
  window.__lastPdf = { size: blob.size, name: a.download };
  return blob;
}
