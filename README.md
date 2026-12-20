# กินยายัง — Interactive 3D Smart Pill Dispenser

เว็บสาธิตเชิงโต้ตอบของกล่องจ่ายยาอัจฉริยะ "กินยายัง" ประกอบด้วยตัวเครื่อง 3 มิติ (Three.js) และแอปผู้ดูแล + LINE จำลอง
ทั้งสองส่วนใช้ state กลางและ event bus เดียวกัน จึงตอบสนองกันแบบเรียลไทม์

> โหมดสาธิต: ข้อมูลยา บุคคล และเหตุการณ์ทั้งหมดเป็นข้อมูลสมมติ ไม่ส่ง LINE จริง ไม่ติดต่อหน่วยฉุกเฉิน ไม่สั่งงานฮาร์ดแวร์จริง
> และไม่เปิดกล้อง/ไมโครโฟนของผู้ชมเอง (ไมโครโฟนเปิดได้เฉพาะเมื่อผู้ชมกดเลือกเอง)

## วิธีเปิดใช้งาน

เว็บนี้เป็น static site ล้วน (ES Modules) **ไม่ต้อง build และไม่ต้องติดตั้ง Node** แต่ต้องเปิดผ่าน HTTP (เปิดไฟล์ตรง ๆ ด้วย `file://` ไม่ได้ เพราะเบราว์เซอร์บล็อก ES Modules)

**Windows (ไม่ต้องติดตั้งอะไรเพิ่ม)**

```powershell
powershell -ExecutionPolicy Bypass -File serve.ps1
```

แล้วเปิด <http://localhost:5173/>

**ทางเลือกอื่น** (ถ้ามีอยู่แล้ว): `npx serve .`, `python -m http.server 5173`, หรือ `npm install && npm run dev` (Vite)

## Production build

โฟลเดอร์นี้คือ build ที่พร้อมใช้งานอยู่แล้ว — อัปโหลดทั้งโฟลเดอร์ (`index.html`, `src/`, `vendor/`) ขึ้น static hosting ใดก็ได้
ถ้าต้องการ bundle/minify เพิ่ม ให้ติดตั้ง Node แล้วรัน `npm install && npm run build` (ผลลัพธ์อยู่ใน `dist/`)

ไลบรารีเก็บไว้ในเครื่องที่ `vendor/` (Three.js r160, OrbitControls, RoomEnvironment, GSAP 3.12.5, Lucide 0.460)
มีเพียงฟอนต์ IBM Plex Sans Thai / Inter ที่โหลดจาก Google Fonts (ออฟไลน์จะใช้ฟอนต์ระบบแทน)

## โครงสร้าง

```
index.html
serve.ps1                 เซิร์ฟเวอร์ static สำหรับ Windows
vendor/                   three, gsap, lucide (local)
src/
  main.js                 จุดเริ่ม: ประกอบทุกส่วน, นาฬิกาจำลอง
  core/store.js           state กลาง + event bus + LocalStorage
  core/actions.js         ตรรกะของระบบทั้งหมด (จ่ายยา ถ้วย เติมยา กล้อง แจ้งเตือน ฯลฯ)
  core/scenarios.js       11 สถานการณ์ + ทัวร์อัตโนมัติ + ตัวควบคุม เล่น/หยุด/ข้าม/ซ้ำ
  core/audio.js           เสียงสังเคราะห์ด้วย Web Audio
  adapters/adapters.js    DeviceAdapter / CameraAdapter / NotificationAdapter / AudioAdapter + Mock
  data/demo.js            ข้อมูลตัวอย่าง
  three/scene.js          renderer, แสง, environment, มุมกล้อง
  three/pillbox.js        โมเดล 3D แบบ procedural (16 ชิ้นส่วน แยก object มีชื่อและ pivot)
  three/touchscreen.js    จอสัมผัสวงรี (CanvasTexture + Raycaster/UV)
  three/stage.js          กลไก/แอนิเมชัน, hotspot, โหมด ภายนอก/ดูภายใน/แยกชิ้นส่วน
  app/phone.js            โครงมือถือ, หน้าแรก, กล่องยา, เติมยา, ตั้งค่า, แจ้งเตือน
  app/liveCamera.js       กล้องสดจำลอง PTZ, AI overlay, เสียงสองทาง
  app/lineChat.js         แชตบอต LINE จำลอง + rich menu
  app/reports.js          รายงาน + ส่งออก PDF
  styles/main.css, phone.css
```

## สิ่งที่ลองได้

- **ตัวเครื่อง 3D**: ลากหมุน 360°, ซูม, มุมหน้า/ข้าง/หลัง/บน, ดูภายใน (X-ray), แยกชิ้นส่วนพร้อมสไลเดอร์, hotspot 16 จุด
- **จอสัมผัส**: แตะบนโมเดลได้จริง (แตะรับยา, เมนู 10 รายการ, ปรับเสียง/ความสว่าง, ขอความช่วยเหลือ)
- **จ่ายยา**: ถาดหมุน → ล้อนับ → เซนเซอร์ IR → ราง → ถ้วย พร้อมความเร็ว 0.5x / 1x / 2x
- **ถ้วยยา**: คลิกเพื่อหยิบ/วาง ระบบแยกสถานะ จ่ายแล้ว / หยิบถ้วยแล้ว / ผู้ใช้ยืนยันว่าทานแล้ว / ยังไม่ได้ยืนยัน
- **เติมยา**: คลิกฝาข้างเครื่องหรือกด "เติมยา" ในแอป → ยืนยันตัวตน → ฝาเปิด → เลือก/ถอด/เติม/ใส่คืน → ล็อก
- **แอป**: หน้าแรก, กล่องยา, กล้องสด, รายงาน, ตั้งค่า + LINE (แบนเนอร์แจ้งเตือน, ปุ่มในแชต, rich menu 6 ปุ่ม)
- **กล้องสด**: หมุน/ก้มเงย/ซูม/ลากภาพ เลนส์บนตัวเครื่องหมุนตาม ไฟแดงความเป็นส่วนตัวติดเมื่อกล้องทำงาน
- **สถานการณ์ 11 แบบ** ที่แถบล่าง และ **เริ่มสาธิต** (ทัวร์อัตโนมัติประมาณ 100 วินาที)

## Events หลัก

`MEDICATION_DUE` `DISPENSE_REQUESTED` `DISPENSE_STARTED` `DISPENSE_COMPLETED` `DISPENSE_BLOCKED` `CUP_REMOVED` `CUP_RETURNED`
`MEDICATION_CONFIRMED` `MEDICATION_MISSED` `MEDICATION_LOW` `REFILL_AUTH_REQUESTED` `LOCK_OPENED` `DOOR_OPENED` `REFILL_STARTED`
`CARTRIDGE_SELECTED` `CARTRIDGE_REMOVED` `CARTRIDGE_INSERTED` `INVENTORY_UPDATED` `DOOR_CLOSED` `REFILL_COMPLETED`
`CAMERA_CONNECTING` `CAMERA_CONNECTED` `CAMERA_MOVED` `CAMERA_DISCONNECTED` `AUDIO_STARTED` `AUDIO_STOPPED` `HELP_REQUESTED`
`DEVICE_OFFLINE` `DEVICE_ONLINE` `POWER_CHANGED` `SCHEDULE_UPDATED` `SETTINGS_CHANGED` `LINE_NOTIFICATION_CREATED` `NOTIFICATION_QUEUED` `RESET`

ในคอนโซลของเบราว์เซอร์ใช้ `window.kinyayang` (`state`, `actions`, `api`, `emit`) เพื่อตรวจหรือสั่งงานได้

## ต่อยอดกับฮาร์ดแวร์จริง

ตรรกะทั้งหมดเรียกผ่าน `adapters` ใน `src/adapters/adapters.js` เปลี่ยน Mock เป็นของจริงได้โดยไม่แตะ UI:

| Adapter | ปัจจุบัน | จุดเชื่อมต่อในอนาคต |
| --- | --- | --- |
| `DeviceAdapter.send(command, payload)` | `MockDeviceAdapter` (บันทึกคำสั่งไว้เฉย ๆ) | MQTT topic `device/{id}/cmd`, WebSocket หรือ REST; event ขากลับ (เช่น จ่ายยาเสร็จ, เซนเซอร์ถ้วย) ให้เรียก `actions.finishDispense()` / `toggleCup()` แทนแอนิเมชัน |
| `CameraAdapter.connect/move` | `MockCameraAdapter` (ฉากวาดด้วย Canvas) | WebRTC หรือ IP camera (RTSP ผ่าน gateway) แล้วแสดงใน `<video>` แทน canvas; PTZ ผ่าน API ของกล้อง |
| `NotificationAdapter.push(message)` | `MockLineAdapter` (แสดงในมือถือจำลอง) | LINE Messaging API (push/flex message) จากฝั่งเซิร์ฟเวอร์ — ห้ามเก็บ channel token ไว้ในเว็บ |
| `AudioAdapter` | เสียงสังเคราะห์ | WebRTC audio track สองทาง |

## ข้อจำกัดที่ควรทราบ

- เครื่องที่ใช้พัฒนาไม่มี Node.js จึงส่งมอบเป็น ES Modules ที่รันได้ทันทีแทนผลลัพธ์จาก Vite (มี `package.json` ให้ใช้ Vite ได้ภายหลัง)
- ภาพกล้องสดเป็นฉากวาดด้วย Canvas 2D ติดป้าย "ภาพจำลอง" ไม่ใช่วิดีโอจริง
- การตกของเม็ดยาใช้ easing (bounce) จำลองแรงโน้มถ่วง ไม่ใช่ physics engine
- PDF ที่ส่งออกเป็นภาพหนึ่งหน้า (ฝังเป็น JPEG) เพื่อให้แสดงภาษาไทยถูกต้องโดยไม่ต้องฝังฟอนต์
- มอเตอร์หมุนกล้องเป็นฟีเจอร์เชิงแนวคิด ไม่มีในภาพอ้างอิงของตัวเครื่อง
