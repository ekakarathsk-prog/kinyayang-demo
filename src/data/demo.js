// ข้อมูลสาธิตทั้งหมดเป็นข้อมูลสมมติ (fictional demonstration data)
export const PILL_COLORS = {
  white: '#f4f1ea', yellow: '#f2c94c', green: '#7fc8a0', pink: '#f29bb0', orange: '#f0a04b', blue: '#7fb2e5',
};
export const SHAPES = { round: 'เม็ดกลม', oval: 'เม็ดรี', capsule: 'แคปซูล' };
export const DOSE_IDS = ['morning', 'noon', 'evening', 'bedtime'];
export const LOW_THRESHOLD = 5;

const slot = (n, name, color, shape, qty, doses, perDose = 1) =>
  ({ slot: n, name, color, shape, qty, max: 30, doses, perDose, lowNotified: false });

function mockHistory() {
  // 27 วันย้อนหลัง: ส่วนใหญ่รับยาครบ มีพลาด/ช้า/ยังไม่ยืนยันบ้าง
  const special = {
    '-3:evening': 'missed', '-9:bedtime': 'missed', '-16:evening': 'missed', '-22:noon': 'missed',
    '-2:noon': 'late', '-5:morning': 'late', '-12:bedtime': 'late', '-19:evening': 'late',
    '-1:bedtime': 'picked', '-7:noon': 'picked', '-14:morning': 'picked',
  };
  const base = { morning: '08:0', noon: '12:1', evening: '18:0', bedtime: '21:0' };
  const days = [];
  for (let off = -27; off <= -1; off++) {
    const doses = {};
    DOSE_IDS.forEach((id, i) => {
      const s = special[`${off}:${id}`] || 'confirmed';
      const minute = (Math.abs(off) * 3 + i * 2) % 9;
      doses[id] = {
        s: s === 'late' ? 'confirmed' : s,
        late: s === 'late',
        t: s === 'missed' ? null : (s === 'late' ? base[id].slice(0, 3) + '4' + minute : base[id] + minute),
      };
    });
    days.push({ off, doses, online: off === -6 ? 'ออฟไลน์ 1 ชม. 20 นาที' : 'ออนไลน์ตลอดวัน' });
  }
  return days;
}

export function createInitialState() {
  return {
    v: 3,
    device: {
      name: 'กล่องยาบ้านแม่', online: true, battery: 92, charging: true, brightness: 85, volume: 70,
      doorOpen: false, locked: true, cupPresent: true, dispensing: false, activeCartridge: 1,
      screen: 'home', cupPills: [], helpActive: false, flash: null, restarting: false, error: null,
      reminderSound: 'chime', alert: null,
    },
    camera: {
      active: false, connecting: false, pan: 0, tilt: 0, zoom: 1, privacyLight: false, microphone: false,
      talking: false, muted: false, aiOverlay: true, allowed: true, motor: true, privacyMode: false, volume: 70,
    },
    medication: {
      currentDose: 'morning',
      inventory: [
        slot(1, 'ยาตัวอย่าง A', 'white', 'round', 24, ['morning']),
        slot(2, 'ยาตัวอย่าง B', 'yellow', 'round', 18, ['morning', 'evening']),
        slot(3, 'ยาตัวอย่าง C', 'green', 'oval', 9, ['noon']),
        slot(4, 'ยาตัวอย่าง D', 'pink', 'round', 22, ['noon', 'bedtime']),
        slot(5, 'ยาตัวอย่าง E', 'orange', 'capsule', 15, ['evening', 'bedtime']),
        slot(6, 'ยาตัวอย่าง A (สำรอง)', 'white', 'round', 30, []),
        slot(7, '', 'blue', 'round', 0, []),
        slot(8, '', 'blue', 'round', 0, []),
      ],
      schedule: [
        { id: 'morning', label: 'เช้า', time: '08:00', status: 'due' },
        { id: 'noon', label: 'กลางวัน', time: '12:00', status: 'pending' },
        { id: 'evening', label: 'เย็น', time: '18:00', status: 'pending' },
        { id: 'bedtime', label: 'ก่อนนอน', time: '21:00', status: 'pending' },
      ],
      history: mockHistory(),
    },
    notifications: [],
    queue: [],
    line: {
      unread: 1,
      messages: [
        { id: 'm0', from: 'bot', kind: 'welcome', title: 'สวัสดีค่ะ', time: '07:30', text: 'กินยายังจะแจ้งเตือนเมื่อถึงเวลายา เมื่อแม่หยิบยา และเมื่อมีเหตุที่ควรรู้ค่ะ (ข้อความทั้งหมดเป็นการจำลอง)', buttons: [{ label: 'ยาวันนี้', act: 'line-today' }, { label: 'เปิดแอป', act: 'nav', arg: 'home' }] },
        { id: 'm1', from: 'bot', kind: 'reminder', title: 'ถึงเวลารับยามื้อเช้าแล้วค่ะ', time: '08:00', text: 'เครื่องกำลังเตือนแม่สมใจที่หน้าจอและลำโพง', buttons: [{ label: 'ดูกล้องสด', act: 'nav', arg: 'camera' }, { label: 'ส่งเสียงเตือน', act: 'remote-alert' }, { label: 'ดูตารางยา', act: 'nav', arg: 'meds' }] },
      ],
    },
    log: [{ time: '08:00', type: 'due', text: 'ถึงเวลารับยามื้อเช้า' }, { time: '06:10', type: 'online', text: 'กล่องยาออนไลน์' }],
    simulation: { time: 480, speed: 1, scenario: 'morning', day: 0 },
    settings: {
      elder: 'แม่สมใจ', caregiver: 'ลูกสาว (ผู้ดูแล)', emergency: 'ป้าแดง 08x-xxx-xxxx (ตัวอย่าง)', wifi: 'Baan-Mae-WiFi',
      refillAuth: true, batteryAlert: true,
      lineNotify: { reminder: true, dispensed: true, cup: true, missed: true, low: true, system: true },
    },
    refill: { active: false, authPending: false, selected: null, removed: null, done: [] },
  };
}
