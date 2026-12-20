// แชตบอต LINE จำลอง — ไม่ใช้บัญชี LINE จริง ไม่ส่งข้อความออกนอกหน้าเว็บ
import { state, emit, fmt, uid } from '../core/store.js';
import * as A from '../core/actions.js';

const ic = (n) => `<i data-lucide="${n}"></i>`;
const L = { menuOpen: true };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const BOT = `<svg viewBox="0 0 48 48" class="bot-av"><circle cx="24" cy="24" r="24" fill="#28634B"/><circle cx="24" cy="24" r="15" fill="#A8C5A2"/><g transform="rotate(-40 24 24)"><rect x="13" y="18.5" width="22" height="11" rx="5.5" fill="#FAF8F0"/><path d="M24 18.5h5.5a5.5 5.5 0 0 1 0 11H24z" fill="#D4AA54"/></g></svg>`;

function botSay(msg) {
  state.line.messages.push({ id: uid(), from: 'bot', time: fmt(state.simulation.time), buttons: [], ...msg });
  emit('LINE_MESSAGE');
}
function meSay(text) {
  state.line.messages.push({ id: uid(), from: 'me', text, time: fmt(state.simulation.time) });
  emit('LINE_MESSAGE');
}

function todayHtml() {
  const S = state.medication.schedule;
  const dot = (d) => (d.status === 'confirmed' ? ['ok', '✓'] : d.status === 'picked' ? ['pk', '✓'] : d.status === 'missed' ? ['ms', '!'] : d.status === 'due' || d.status === 'dispensed' ? ['du', '•'] : ['', '']);
  return `<div class="today">${S.map((d) => { const [c, s] = dot(d); return `<span><i class="${c}">${s}</i>${d.label}</span>`; }).join('')}</div>`;
}

function bubble(m) {
  if (m.from === 'me') return `<div class="lm me"><small>อ่านแล้ว<br>${m.time}</small><div class="lb">${esc(m.text)}</div></div>`;
  const btns = (m.buttons || []).map((b, i) => `<button class="${i === 0 ? 'pri' : ''}" data-act="${b.act}" ${b.arg ? `data-arg="${esc(b.arg)}"` : ''}>${b.label}</button>`).join('');
  const isCard = btns || m.kind === 'today' || m.urgent;
  const inner = isCard
    ? `<div class="lcard ${m.urgent ? 'urgent' : ''}"><div class="lc-body"><div class="lt">${m.urgent ? '<span class="bang">!</span>' : ''}<b>${esc(m.title || '')}</b></div>
        ${m.text ? `<p>${esc(m.text)}</p>` : ''}${m.kind === 'today' ? todayHtml() : ''}</div>${btns ? `<div class="lbtns">${btns}</div>` : ''}</div>`
    : `<div class="lb in">${m.title ? `<b>${esc(m.title)}</b>` : ''}${m.title && m.text ? '<br>' : ''}${m.text ? esc(m.text) : ''}</div>`;
  return `<div class="lm bot">${BOT}<div class="lcol"><span class="lname">กินยายัง</span><div class="lrow">${inner}<small>${m.time}</small></div></div></div>`;
}

export function renderLine() {
  const msgs = state.line.messages.slice(-40);
  const quick = ['ยาวันนี้', 'แม่เป็นยังไงบ้าง', 'ส่งเสียงเตือน', 'ขอบคุณค่ะ'];
  return `<div class="line">
    <header class="line-hd"><button class="back" data-act="nav" data-arg="home" aria-label="กลับไปแอป">${ic('chevron-left')}</button>
      <div class="ttl"><span class="oa" title="บัญชีทางการ (จำลอง)">${ic('shield-check')}</span><b>กินยายัง</b></div>
      <button data-act="line-reply" data-arg="ยาวันนี้" aria-label="ค้นหา: ยาวันนี้">${ic('search')}</button>
      <button data-act="nav" data-arg="notifications" aria-label="ประวัติแจ้งเตือน">${ic('scroll-text')}</button>
      <button data-act="line-menu" aria-label="เมนู">${ic('menu')}</button></header>
    <div class="line-body" id="line-body"><div class="line-day">วันนี้</div><div class="line-sys">การสนทนาจำลองเพื่อการสาธิต ไม่ได้เชื่อมต่อ LINE จริง</div>${msgs.map(bubble).join('')}</div>
    <div class="quick">${quick.map((q) => `<button data-act="line-reply" data-arg="${q}">${q}</button>`).join('')}</div>
    ${L.menuOpen ? `<div class="rich-bar"><button data-act="line-menu" aria-label="เปิดแป้นพิมพ์">${ic('keyboard')}</button><button class="lbl" data-act="line-menu">เมนู ${ic('chevron-down')}</button></div>
    <div class="rich">
      <button data-act="line-today">${ic('pill')}<span>ยาวันนี้</span></button>
      <button data-act="nav" data-arg="camera">${ic('video')}<span>กล้องสด</span></button>
      <button data-act="nav" data-arg="reports">${ic('clipboard-check')}<span>รายงาน</span></button>
      <button data-act="nav" data-arg="notifications">${ic('bell')}<span>แจ้งเตือน</span></button>
      <button data-act="refill-start">${ic('package-plus')}<span>เติมยา</span></button>
      <button data-act="nav" data-arg="home" class="open">${ic('smartphone')}<span>เปิดแอป</span></button></div>`
    : `<div class="line-input"><button data-act="line-menu" aria-label="เปิดเมนู">${ic('menu')}</button><button data-act="sheet" data-arg="photo" aria-label="ส่งรูป">${ic('camera')}</button><button data-act="sheet" data-arg="photo" aria-label="รูปภาพ">${ic('image')}</button>
      <div class="field"><input id="line-input" type="text" placeholder="Aa" autocomplete="off">${ic('smile')}</div><button class="send" data-act="line-send" aria-label="ส่ง">${ic('send')}</button></div>`}
  </div>`;
}
function todaySummary() {
  const n = A.pickedCount();
  const missed = state.medication.schedule.filter((d) => d.status === 'missed').length;
  botSay({ kind: 'today', title: `วันนี้แม่หยิบยา ${n} จาก 4 มื้อ`, text: missed ? `มี ${missed} มื้อที่ยังไม่ได้หยิบ` : 'ยังไม่มีมื้อที่พลาด', buttons: [{ label: 'ดูตารางยา', act: 'nav', arg: 'meds' }, { label: 'ดูรายงาน', act: 'nav', arg: 'reports' }] });
}

function respond(text, ctx) {
  const t = text.toLowerCase();
  setTimeout(() => {
    if (text === 'ฉันจะเช็คเอง') botSay({ title: 'รับทราบค่ะ', text: 'แจ้งทุกคนในกลุ่มบ้านแม่สมใจแล้วว่าคุณกำลังเช็คให้แม่', buttons: [{ label: 'เปิดดูกล้อง', act: 'nav', arg: 'camera' }, { label: 'โทรหาแม่', act: 'sheet', arg: 'call' }] });
    else if (t.includes('เตือน')) { const ok = A.remoteAlert(); botSay({ title: ok ? 'ส่งเสียงเตือนไปที่กล่องยาแล้วค่ะ' : 'ส่งเสียงเตือนไม่ได้', text: ok ? 'ลำโพงและหน้าจอของกล่องกำลังเตือนแม่' : 'กล่องยาออฟไลน์อยู่ ลองโทรหาแม่แทนนะคะ' }); }
    else if (t.includes('กล้อง')) { botSay({ title: 'เปิดกล้องสดให้แล้วค่ะ', text: 'ไฟแดงที่กล่องจะติดให้แม่รู้ว่ามีคนดูอยู่' }); ctx.nav('camera'); }
    else if (t.includes('เติม')) { botSay({ title: 'เริ่มขั้นตอนเติมยาค่ะ', text: 'ยืนยันตัวตนในแอปเพื่อปลดล็อกฝา' }); ctx.act('refill-start'); }
    else if (t.includes('ยา') || t.includes('แม่')) todaySummary();
    else if (t.includes('ขอบคุณ')) botSay({ title: 'ยินดีค่ะ 💚', text: 'กินยายังจะคอยดูแลแม่ให้นะคะ' });
    else botSay({ title: 'พิมพ์ถามได้เลยค่ะ', text: 'เช่น “ยาวันนี้” “เปิดกล้อง” “ส่งเสียงเตือน” “เติมยา” หรือใช้เมนูด้านล่าง' });
  }, 650);
}

export const lineActs = {
  'line-today': () => { meSay('ยาวันนี้'); setTimeout(todaySummary, 500); },
  'line-reply': (text, _, ctx) => { meSay(text); respond(text, ctx); },
  'line-send': (_, __, ctx) => {
    const inp = document.getElementById('line-input');
    const text = inp?.value.trim();
    if (!text) return;
    inp.value = '';
    meSay(text); respond(text, ctx);
  },
  'line-menu': () => { L.menuOpen = !L.menuOpen; emit('LINE_MESSAGE'); },
};

export function afterLine(root) {
  const body = root.querySelector('#line-body');
  if (body) body.scrollTop = body.scrollHeight;
  const inp = root.querySelector('#line-input');
  inp?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); root.querySelector('[data-act="line-send"]').click(); } });
}
