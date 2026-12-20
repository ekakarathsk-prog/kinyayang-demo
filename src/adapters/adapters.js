// Adapter layer — จุดเชื่อมต่อฮาร์ดแวร์จริงในอนาคต (ดู README หัวข้อ "ต่อยอดกับฮาร์ดแวร์จริง")
// โหมดสาธิตใช้ Mock ทั้งหมด: ไม่ส่งคำสั่งไปยังเครื่องจริง ไม่ส่ง LINE จริง ไม่เปิดกล้องผู้ใช้

/** สัญญา (interface) ของตัวเครื่อง: แทนที่ด้วย MQTT / WebSocket / REST ได้ */
export class DeviceAdapter {
  /** @param {string} command เช่น 'dispense' | 'door.unlock' | 'door.lock' | 'carousel.goto' | 'speaker.play' | 'screen.set'
   *  @param {object} payload */
  async send(command, payload) { throw new Error('not implemented'); }
}

export class MockDeviceAdapter extends DeviceAdapter {
  constructor() { super(); this.simulated = true; this.log = []; }
  async send(command, payload = {}) {
    this.log.push({ command, payload, at: Date.now() });
    if (this.log.length > 200) this.log.shift();
    return { ok: true, simulated: true };
  }
}

/** กล้อง: แทนที่ด้วย WebRTC / RTSP-over-WebRTC gateway / IP camera PTZ API */
export class CameraAdapter {
  async connect() { throw new Error('not implemented'); }
  async disconnect() {}
  async move(pan, tilt, zoom) {}
}

export class MockCameraAdapter extends CameraAdapter {
  constructor() { super(); this.simulated = true; }
  connect() { return new Promise((res) => setTimeout(() => res({ ok: true, simulated: true }), 1400)); }
  async disconnect() { return { ok: true }; }
  async move() { return { ok: true }; }
}

/** การแจ้งเตือน: แทนที่ด้วย LINE Messaging API (push message / flex message) ฝั่งเซิร์ฟเวอร์ */
export class NotificationAdapter {
  async push(message) { throw new Error('not implemented'); }
}

export class MockLineAdapter extends NotificationAdapter {
  constructor() { super(); this.simulated = true; this.deliver = () => {}; }
  async push(message) { this.deliver(message); return { ok: true, simulated: true }; }
}

/** เสียงสองทาง: แทนที่ด้วย WebRTC audio track */
export class AudioAdapter {
  async startTalk() { return { ok: true, simulated: true }; }
  async stopTalk() { return { ok: true, simulated: true }; }
}

export const adapters = {
  device: new MockDeviceAdapter(),
  camera: new MockCameraAdapter(),
  line: new MockLineAdapter(),
  audio: new AudioAdapter(),
};
