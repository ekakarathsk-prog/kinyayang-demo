// เวที 3D: กลไก, แอนิเมชัน, hotspot, การแตะ/คลิก, โหมดมุมมอง และ UI ลอยบนเวที
import * as THREE from 'three';
import { state, ui, api, on, emit } from '../core/store.js';
import * as A from '../core/actions.js';
import { play } from '../core/audio.js';
import { createScene, reducedMotion } from './scene.js';
import { buildPillbox, pillMesh, SCREEN_NORMAL } from './pillbox.js';
import { createTouchscreen, screenMode } from './touchscreen.js';

const $ = (s) => document.querySelector(s);
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export const HOTSPOTS = {
  1: { name: 'กล้องอัจฉริยะ', desc: 'ใช้สำหรับดูภาพสดและติดตามกิจกรรมการรับยาของผู้สูงอายุ หมุนซ้าย-ขวา ก้ม-เงยได้จากแอป (แนวคิด)', btn: 'ทดลองเปิดกล้อง' },
  2: { name: 'ไฟแสดงความเป็นส่วนตัว', desc: 'ติดสีแดงทุกครั้งที่กล้องทำงาน เพื่อให้คนในบ้านรู้ว่ามีคนกำลังดูอยู่', btn: 'เปิด/ปิดกล้องเพื่อดูไฟ' },
  3: { name: 'จอสัมผัสวงรี', desc: 'ตัวหนังสือใหญ่ ปุ่มใหญ่ปุ่มเดียว “แตะรับยา” ออกแบบให้ผู้สูงอายุใช้ได้เอง', btn: 'ซูมไปที่หน้าจอ' },
  4: { name: 'ฝาเติมยาล็อกได้', desc: 'เปิดได้เฉพาะผู้ดูแลที่ยืนยันตัวตนแล้ว ขณะฝาเปิดเครื่องจะหยุดจ่ายยา', btn: 'เริ่มเติมยา' },
  5: { name: 'ตัวเครื่องอะลูมิเนียม', desc: 'อะลูมิเนียมปัดเงาสีเขียวน้ำทะเล ฐานกว้างมั่นคง คอคอดให้ช่องรับยาเด่น', btn: 'หมุนชมรอบตัวเครื่อง' },
  6: { name: 'ลำโพง', desc: 'เล่นเสียงเตือนเวลายา และเสียงของลูกเมื่อพูดผ่านแอป', btn: 'ทดลองส่งเสียงเตือน' },
  7: { name: 'ช่องจ่ายไฟ USB-C', desc: 'จ่ายไฟหลักให้เครื่อง หากไฟดับเครื่องจะสลับไปใช้แบตเตอรี่สำรองเอง', btn: 'จำลองถอด/เสียบปลั๊ก' },
  8: { name: 'ช่องรับยาและถ้วยยา', desc: 'ยาของแต่ละมื้อจะตกลงในถ้วยเซรามิก ไฟในช่องสว่างเมื่อยาพร้อม', btn: 'หยิบ/วางถ้วยยา' },
  9: { name: 'เซนเซอร์ถ้วยยา', desc: 'ตรวจว่ามีถ้วยอยู่หรือไม่ ไม่มีถ้วยเครื่องจะไม่จ่ายยา และรู้เมื่อถ้วยถูกหยิบ', btn: 'หยิบ/วางถ้วยยา' },
  10: { name: 'ตลับยาถอดได้', desc: 'ตลับใส 8 ช่อง ถอดออกมาเติมทีละช่องได้ แต่ละช่องเก็บยาได้ 30 เม็ด', btn: 'เปิดฝาดูตลับยา' },
  11: { name: 'ถาดหมุน', desc: 'หมุนตลับของยาที่ต้องจ่ายมาตรงช่องปล่อยยาด้านล่าง', btn: 'หมุนถาดยา' },
  12: { name: 'ล้อนับเม็ดยา', desc: 'ปล่อยยาทีละเม็ดด้วยร่องบนล้อ ป้องกันยาตกเกิน', btn: 'หมุนล้อนับเม็ดยา' },
  13: { name: 'เซนเซอร์อินฟราเรด', desc: 'นับเม็ดยาที่ตกผ่านลำแสง เพื่อยืนยันจำนวนก่อนลงถ้วย', btn: 'ทดสอบลำแสง' },
  14: { name: 'แบตเตอรี่สำรอง', desc: 'ให้เครื่องเตือนและจ่ายยาต่อได้ราว 12 ชั่วโมงเมื่อไฟดับ', btn: 'จำลองไฟดับ/ไฟมา' },
  15: { name: 'รางปล่อยยา', desc: 'นำเม็ดยาจากล้อนับลงสู่ถ้วยในช่องรับยา', btn: 'ดูการจ่ายยา' },
  16: { name: 'แผงควบคุมและ Wi-Fi', desc: 'สมองของเครื่อง เชื่อมต่อแอปและ LINE ของครอบครัว', btn: 'จำลองเน็ตหลุด/กลับมา' },
};

export function initStage() {
  const container = $('#stage-canvas');
  const S = createScene(container);
  const ts = createTouchscreen();
  const model = buildPillbox(ts.texture);
  const { parts, mats } = model;
  S.scene.add(model.root);
  const { camera, controls, renderer } = S;
  const fx = { explode: 0, xray: 0, beam: 0, ledBoost: 0, speakUntil: 0 };
  let flying = [];
  let activeHot = null;

  // ---------- helpers ----------
  const spin = parts.carouselSpin;
  const rotFor = (slot, where, cur) => {
    const base = (where === 'bottom' ? Math.PI : 0) - ((slot - 1) * Math.PI) / 4;
    return base + Math.PI * 2 * Math.round((cur - base) / (Math.PI * 2));
  };
  const cupSlotPos = (i) => { const a = i * 2.4, r = i === 0 ? 0 : 0.065; return V(Math.cos(a) * r, 0.062 + Math.floor(i / 6) * 0.028, Math.sin(a) * r); };

  function syncCupPills() {
    parts.cupPills.clear();
    state.device.cupPills.forEach((c, i) => { const p = pillMesh(c, 'round', 0.032); p.position.copy(cupSlotPos(i)); p.rotation.y = i; parts.cupPills.add(p); });
  }
  function syncCartridges() {
    state.medication.inventory.forEach((s, i) => {
      const c = parts.cartridges[i];
      const n = s.name ? Math.ceil((s.qty / s.max) * 10) : 0;
      c.pills.forEach((p, k) => { p.visible = k < n; p.material.color.set(A.lowSlots().includes(s) && false ? '#fff' : pillHex(s.color)); });
    });
  }
  const pillHex = (c) => ({ white: '#f4f1ea', yellow: '#f2c94c', green: '#7fc8a0', pink: '#f29bb0', orange: '#f0a04b', blue: '#7fb2e5' }[c] || c);

  function syncAll() {
    gsap.killTweensOf([parts.door.rotation, parts.lock.rotation, parts.cup.position, spin.rotation]);
    flying.forEach((p) => p.removeFromParent()); flying = [];
    const dv = state.device;
    parts.door.rotation.y = dv.doorOpen ? 1.9 : 0;
    parts.lock.rotation.x = dv.locked ? 0 : Math.PI / 2;
    parts.cup.position.copy(dv.cupPresent ? V(0, 0, 0) : CUP_OUT);
    parts.cartridges.forEach((c) => { c.group.position.x = 0; });
    syncCupPills(); syncCartridges();
  }
  const CUP_OUT = V(0.72, -0.145, 0.98);

  // ---------- event-driven mechanics ----------
  on('DISPENSE_STARTED', ({ pills }) => {
    const startIdx = state.device.cupPills.length;
    const tl = gsap.timeline({ onComplete: () => { flying.forEach((p) => p.removeFromParent()); flying = []; A.finishDispense(); } });
    tl.to(fx, { ledBoost: 1, duration: 0.3 });
    let rot = spin.rotation.x, last = null;
    pills.forEach((p, i) => {
      if (p.slot !== last) {
        rot = rotFor(p.slot, 'bottom', rot);
        tl.add(() => play('motor'));
        tl.to(spin.rotation, { x: rot, duration: 0.95, ease: 'power2.inOut' });
        last = p.slot;
      }
      const m = pillMesh(p.color, p.shape, 0.036);
      m.visible = false;
      m.position.set(0.5, 1.79, -0.05);
      model.root.add(m);
      flying.push(m);
      const end = cupSlotPos(startIdx + i).add(parts.cupWrap.position);
      const prog = { u: 0 };
      tl.add(() => { m.visible = true; play('motor'); })
        .to(parts.wheelSpin.rotation, { x: '+=' + Math.PI / 4, duration: 0.5, ease: 'power1.inOut' })
        .to(m.position, { keyframes: [{ y: 1.735, duration: 0.12 }, { y: 1.6, z: 0.12, duration: 0.2 }, { y: 1.4, z: 0.0, duration: 0.2 }], ease: 'none' }, '<')
        .add(() => { play('pill'); })
        .to(fx, { beam: 1, duration: 0.06 })
        .to(m.position, { y: 1.27, z: -0.02, duration: 0.12, ease: 'power1.in' }, '<')
        .to(fx, { beam: 0, duration: 0.3 })
        .to(prog, { u: 1, duration: 0.55, ease: 'power1.in', onUpdate: () => { m.position.copy(parts.chuteCurve.getPoint(prog.u)); m.rotation.x += 0.3; } }, '<')
        .to(m.position, { x: end.x, z: end.z, duration: 0.5, ease: 'none' })
        .to(m.position, { y: end.y, duration: 0.5, ease: 'bounce.out' }, '<')
        .add(() => play('pill'), '-=0.3');
    });
    tl.to({}, { duration: 0.35 });
  });
  on('DISPENSE_COMPLETED', () => { syncCupPills(); gsap.to(fx, { ledBoost: 0, duration: 1 }); });
  on('INVENTORY_UPDATED', ({ slot, added, reason }) => {
    syncCartridges();
    if (reason === 'refill' && added > 0 && slot) {
      const c = parts.cartridges[slot - 1];
      model.root.updateMatrixWorld(true);
      const target = c.group.localToWorld(V(0.22, 0.28, 0));
      for (let i = 0; i < Math.min(6, added); i++) {
        const m = pillMesh(state.medication.inventory[slot - 1].color, 'round', 0.034);
        m.position.set(target.x + (Math.random() - 0.5) * 0.15, target.y + 0.75, target.z + (Math.random() - 0.5) * 0.1);
        model.root.add(m);
        gsap.to(m.position, { y: target.y, duration: 0.45, delay: i * 0.09, ease: 'power2.in', onStart: () => play('pill'), onComplete: () => m.removeFromParent() });
      }
    }
  });
  on('CUP_REMOVED', () => {
    gsap.killTweensOf(parts.cup.position);
    gsap.to(parts.cup.position, { keyframes: [{ z: 0.55, y: 0.06, x: 0.1, duration: 0.45, ease: 'power2.out' }, { x: CUP_OUT.x, y: CUP_OUT.y, z: CUP_OUT.z, duration: 0.5, ease: 'power2.inOut' }] });
  });
  on('CUP_RETURNED', () => {
    gsap.killTweensOf(parts.cup.position);
    gsap.to(parts.cup.position, { keyframes: [{ z: 0.55, y: 0.06, x: 0.1, duration: 0.45, ease: 'power2.inOut' }, { x: 0, y: 0, z: 0, duration: 0.45, ease: 'power2.out' }] });
  });
  on('MEDICATION_CONFIRMED', syncCupPills);
  on('LOCK_OPENED', () => gsap.to(parts.lock.rotation, { x: Math.PI / 2, duration: 0.4, ease: 'back.out(2)' }));
  on('DOOR_OPENED', () => {
    gsap.to(parts.door.rotation, { y: 1.9, duration: 1.1, delay: 0.45, ease: 'power2.inOut' });
    if (ui.mode === 'exterior') S.flyTo('refill', 1.4);
  });
  on('DOOR_CLOSED', () => {
    parts.cartridges.forEach((c) => gsap.to(c.group.position, { x: 0, duration: 0.3 }));
    gsap.to(parts.door.rotation, { y: 0, duration: 0.9, ease: 'power2.inOut' });
    gsap.to(parts.lock.rotation, { x: 0, duration: 0.35, delay: 0.9 });
    if (ui.mode === 'exterior') S.flyTo('home', 1.4);
  });
  on('CARTRIDGE_SELECTED', ({ slot }) => {
    if (state.device.dispensing) return;
    gsap.to(spin.rotation, { x: rotFor(slot, 'top', spin.rotation.x), duration: 0.8, ease: 'power2.inOut' });
    play('motor');
  });
  on('CARTRIDGE_REMOVED', ({ slot }) => gsap.to(parts.cartridges[slot - 1].group.position, { x: 0.78, duration: 0.7, ease: 'power2.out' }));
  on('CARTRIDGE_INSERTED', ({ slot }) => gsap.to(parts.cartridges[slot - 1].group.position, { x: 0, duration: 0.6, ease: 'power2.inOut' }));
  on(['REMOTE_ALERT', 'VOICE_MESSAGE', 'MEDICATION_DUE'], () => { fx.speakUntil = performance.now() + 2600; });
  on(['RESET', 'DAY_STARTED'], () => { syncAll(); if (ui.mode !== 'exterior') setMode('exterior'); });

  // ---------- view modes ----------
  function applyExplode() {
    for (const e of model.explode) e.obj.position.copy(e.base).addScaledVector(e.dir, fx.explode);
  }
  function applyXray() {
    const o = 1 - fx.xray * 0.9;
    for (const m of [mats.teal, mats.door]) { m.opacity = o; m.transparent = fx.xray > 0.01; m.depthWrite = fx.xray < 0.5; }
    mats.logo.opacity = o;
    mats.bay.opacity = 1 - fx.xray * 0.65; mats.bay.transparent = fx.xray > 0.01;
  }
  function setMode(mode) {
    ui.mode = mode;
    const d = reducedMotion ? 0.01 : 1.2;
    gsap.to(fx, { xray: mode === 'xray' ? 1 : 0, duration: d * 0.7, onUpdate: applyXray });
    gsap.to(fx, { explode: mode === 'explode' ? ui.explode : 0, duration: d, ease: 'power3.inOut', onUpdate: applyExplode });
    S.flyTo(mode === 'xray' ? 'inside' : mode === 'explode' ? 'exploded' : 'home', d);
    renderStageUI();
    emit('VIEW_MODE', { mode });
  }
  function setExplode(v) {
    ui.explode = v;
    if (ui.mode === 'explode') { gsap.killTweensOf(fx, 'explode'); fx.explode = v; applyExplode(); }
  }
  function setAuto(v) {
    ui.autoRotate = v && !reducedMotion;
    controls.autoRotate = ui.autoRotate;
    renderStageUI();
  }
  controls.addEventListener('start', () => { if (ui.autoRotate) setAuto(false); });

  // ---------- hotspots ----------
  const layer = $('#hotspots');
  const hotEls = {};
  for (const a of model.anchors) {
    const el = document.createElement('button');
    el.className = 'hotspot';
    el.innerHTML = `<span class="dot">${String(a.id).padStart(2, '0')}</span><span class="lead"></span><span class="lbl">${HOTSPOTS[a.id].name}</span>`;
    el.setAttribute('aria-label', HOTSPOTS[a.id].name);
    el.addEventListener('click', (e) => { e.stopPropagation(); selectHotspot(a.id); });
    el.addEventListener('mouseenter', () => el.classList.add('hover'));
    el.addEventListener('mouseleave', () => el.classList.remove('hover'));
    layer.appendChild(el);
    hotEls[a.id] = el;
  }
  const tmp = V(0, 0, 0), tmp2 = V(0, 0, 0);
  function updateHotspots() {
    const w = container.clientWidth, h = container.clientHeight;
    for (const a of model.anchors) {
      const el = hotEls[a.id];
      a.obj.getWorldPosition(tmp);
      let vis = ui.hotspots;
      if (vis) {
        if (a.internal) vis = ui.mode !== 'exterior' || (state.device.doorOpen && a.id <= 11);
        else if (ui.mode === 'exterior') vis = tmp2.copy(camera.position).sub(tmp).normalize().dot(a.normal) > 0.12;
      }
      tmp.project(camera);
      if (tmp.z > 1) vis = false;
      el.style.display = vis ? '' : 'none';
      if (vis) el.style.transform = `translate(${((tmp.x + 1) / 2) * w}px, ${((1 - tmp.y) / 2) * h}px)`;
      el.classList.toggle('labeled', ui.mode === 'explode');
      el.classList.toggle('active', activeHot === a.id);
    }
  }

  function highlight(part) {
    part.traverse((o) => {
      const m = o.material;
      if (o.isMesh && m && m.emissive && !m.userData.shared) {
        gsap.killTweensOf(m.emissive);
        gsap.fromTo(m.emissive, { r: 0, g: 0, b: 0 }, { r: 0, g: 0.45, b: 0.4, duration: 0.35, yoyo: true, repeat: 3, onComplete: () => m.emissive.setRGB(0, 0, 0) });
      }
    });
  }

  function selectHotspot(id, fly = true) {
    const a = model.anchors.find((x) => x.id === id);
    if (!a) return;
    activeHot = id;
    if (a.internal && ui.mode === 'exterior' && !(state.device.doorOpen && id <= 11)) setMode('xray');
    highlight(a.part);
    if (fly) {
      a.obj.getWorldPosition(tmp);
      const n = a.normal;
      const dist = ui.mode === 'explode' ? 5.2 : 4.2;
      S.flyTo({ pos: [tmp.x + n.x * dist + 0.8, tmp.y + n.y * dist + 0.7, tmp.z + n.z * dist + 0.9], target: [tmp.x, tmp.y, tmp.z] }, 1.1);
    }
    const h = HOTSPOTS[id];
    const card = $('#info-card');
    card.innerHTML = `<button class="x" data-info="close" aria-label="ปิด">×</button><div class="num">${String(id).padStart(2, '0')}</div><h3>${h.name}</h3><p>${h.desc}</p><button class="btn-primary" data-info="run">${h.btn}</button>`;
    card.hidden = false;
    card.dataset.id = id;
    emit('HOTSPOT_SELECTED', { id });
  }
  function closeInfo() { activeHot = null; $('#info-card').hidden = true; }

  function runHotspot(id) {
    const dv = state.device;
    switch (id) {
      case 1: api.nav?.('camera'); A.cameraConnect(); break;
      case 2: state.camera.active ? A.cameraDisconnect() : (api.nav?.('camera'), A.cameraConnect()); break;
      case 3: S.flyTo('screen'); break;
      case 4: case 10: dv.doorOpen ? A.finishRefill() : A.requestRefill('device'); break;
      case 5: setAuto(true); S.flyTo('home'); break;
      case 6: A.remoteAlert(); break;
      case 7: case 14: A.setPower(!dv.charging); break;
      case 8: case 9: A.toggleCup(); break;
      case 11: if (!dv.dispensing) { gsap.to(spin.rotation, { x: '+=' + Math.PI / 4, duration: 0.7, ease: 'power2.inOut' }); play('motor'); } break;
      case 12: gsap.to(parts.wheelSpin.rotation, { x: '+=' + Math.PI / 2, duration: 0.8, ease: 'power1.inOut' }); play('motor'); break;
      case 13: gsap.fromTo(fx, { beam: 1 }, { beam: 0, duration: 1.4 }); break;
      case 15: if (ui.mode === 'exterior') setMode('xray'); A.requestDispense('device'); break;
      case 16: A.setOnline(!dv.online); break;
    }
  }
  $('#info-card').addEventListener('click', (e) => {
    const t = e.target.closest('[data-info]');
    if (!t) return;
    if (t.dataset.info === 'close') closeInfo(); else runHotspot(Number($('#info-card').dataset.id));
  });

  // ---------- pointer interaction (raycaster) ----------
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const blockers = [];
  parts.shell.traverse((o) => o.isMesh && blockers.push(o));
  function pick(e) {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const list = ui.mode === 'exterior' ? model.interactive.concat(blockers) : model.interactive;
    const hit = ray.intersectObjects(list, false)[0];
    return hit && hit.object.userData.act ? hit : null;
  }
  let down = null;
  renderer.domElement.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) { down = null; return; }
    down = null;
    const hit = pick(e);
    if (!hit) return;
    const { act, slot } = hit.object.userData;
    if (act === 'screen') { if (hit.uv && !state.device.restarting) ts.touch(hit.uv.x, hit.uv.y); }
    else if (act === 'cup') A.toggleCup();
    else if (act === 'door') state.device.doorOpen ? A.finishRefill() : A.requestRefill('device');
    else if (act === 'cart') { if (state.refill.active) A.selectSlot(slot, 'device'); else selectHotspot(10, false); }
  });
  let lastMove = 0;
  renderer.domElement.addEventListener('pointermove', (e) => {
    if (e.buttons || performance.now() - lastMove < 60) return;
    lastMove = performance.now();
    renderer.domElement.style.cursor = pick(e) ? 'pointer' : 'grab';
  });

  // ---------- stage UI (toolbar, refill panel, auth) ----------
  function renderStageUI() {
    document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === ui.mode));
    document.querySelectorAll('[data-stage="auto"]').forEach((b) => b.classList.toggle('on', ui.autoRotate));
    document.querySelectorAll('[data-stage="hot"]').forEach((b) => b.classList.toggle('on', ui.hotspots));
    $('#explode-row').hidden = ui.mode !== 'explode';
    const r = state.refill, panel = $('#refill-panel');
    if (r.authPending) {
      panel.hidden = false;
      panel.innerHTML = `<div class="rp-title"><i data-lucide="lock"></i> ฝาเติมยาล็อกอยู่</div><p>ยืนยันตัวตนผู้ดูแลเพื่อปลดล็อก (จำลอง — ไม่ใช้ข้อมูลจริง)</p><div class="rp-row"><button class="btn-primary" data-rp="auth">ยืนยันตัวตน</button><button class="btn-ghost" data-rp="cancel">ยกเลิก</button></div>`;
    } else if (r.active) {
      const s = state.medication.inventory[r.selected - 1];
      const msg = r.removed ? `ถอดตลับช่อง ${r.removed} แล้ว — จำลองการเติมยา แล้วใส่ตลับคืน`
        : s.qty >= s.max ? `ช่อง ${s.slot} เต็มแล้ว บันทึกเรียบร้อย — เลือกช่องถัดไป หรือกรุณาปิดฝาเติมยา`
          : `กรุณาเติมยาลงในช่องหมายเลข ${s.slot}`;
      panel.hidden = false;
      panel.innerHTML = `<div class="rp-title"><i data-lucide="lock-open"></i> โหมดเติมยา • ช่อง ${s.slot}</div>
        <p>${msg}</p><div class="rp-meta">${s.name || 'ช่องว่าง'} • <b>${s.qty}</b>/${s.max} เม็ด</div>
        <div class="rp-row"><button class="btn-ghost" data-rp="prev" aria-label="ช่องก่อนหน้า">◀ หมุน</button><button class="btn-ghost" data-rp="next" aria-label="ช่องถัดไป">หมุน ▶</button>
        <button class="btn-ghost" data-rp="${r.removed ? 'insert' : 'remove'}">${r.removed ? 'ใส่ตลับคืน' : 'ถอดตลับ'}</button></div>
        <div class="rp-row"><button class="btn-ghost" data-rp="minus">−5</button><button class="btn-ghost" data-rp="plus">+10</button><button class="btn-primary" data-rp="fill">เติมเต็ม ${s.max - s.qty} เม็ด</button></div>
        <button class="btn-dark" data-rp="close">ปิดฝาและล็อกเครื่อง</button>`;
    } else panel.hidden = true;
    window.lucide?.createIcons();
  }
  $('#refill-panel').addEventListener('click', (e) => {
    const t = e.target.closest('[data-rp]');
    if (!t) return;
    const r = state.refill, n = r.selected, s = state.medication.inventory[(n || 1) - 1];
    ({ auth: () => A.authenticate(), cancel: () => A.cancelAuth(), prev: () => A.selectSlot(n - 1, 'device'), next: () => A.selectSlot(n + 1, 'device'),
      remove: () => A.removeCartridge(), insert: () => A.insertCartridge(), minus: () => A.addPills(n, -5), plus: () => A.addPills(n, 10),
      fill: () => A.addPills(n, s.max - s.qty), close: () => A.finishRefill() })[t.dataset.rp]?.();
  });
  on(['REFILL_AUTH_REQUESTED', 'REFILL_AUTH_CANCELLED', 'REFILL_STARTED', 'REFILL_COMPLETED', 'CARTRIDGE_SELECTED', 'CARTRIDGE_REMOVED', 'CARTRIDGE_INSERTED', 'INVENTORY_UPDATED', 'RESET', 'DOOR_CLOSED'], renderStageUI);
  on('REFILL_AUTH_REQUESTED', () => { if (ui.mode === 'exterior') S.flyTo('refill', 1.3); });

  document.addEventListener('click', (e) => {
    const m = e.target.closest('[data-mode]');
    if (m) return setMode(m.dataset.mode);
    const b = e.target.closest('[data-stage]');
    if (!b) return;
    const k = b.dataset.stage;
    if (k === 'auto') setAuto(!ui.autoRotate);
    else if (k === 'hot') { ui.hotspots = !ui.hotspots; if (!ui.hotspots) closeInfo(); renderStageUI(); }
    else if (k === 'reset') { closeInfo(); setAuto(false); if (ui.mode !== 'exterior') setMode('exterior'); else S.flyTo('home'); }
    else if (k === 'inside') setMode(ui.mode === 'xray' ? 'exterior' : 'xray');
    else if (k === 'explode') setMode(ui.mode === 'explode' ? 'exterior' : 'explode');
    else { closeInfo(); S.flyTo(k); }
  });
  $('#explode-slider').addEventListener('input', (e) => setExplode(Number(e.target.value)));

  // ---------- frame loop ----------
  const clock = new THREE.Clock();
  let lastDraw = 0;
  const cRed = new THREE.Color(0xff5a4f), cCyan = new THREE.Color(0x00f5e1), cGold = new THREE.Color(0xd4aa54), cGreen = new THREE.Color(0x4cd08a);
  renderer.setAnimationLoop(() => {
    if (!container.clientWidth) return;
    const t = clock.getElapsedTime();
    const dv = state.device, cam = state.camera;
    const mode = screenMode();
    controls.update();
    // LED ring
    const breathe = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(t * (['due', 'missed', 'help', 'ready', 'confirm'].includes(mode) ? 3.2 : 1.2));
    const strong = ['due', 'missed', 'help', 'ready', 'confirm', 'dispensing'].includes(mode) ? 1 : 0;
    const col = mode === 'missed' || mode === 'help' || mode === 'nocup' ? cRed : mode === 'door' ? cGold : cCyan;
    mats.led.color.copy(col); mats.ledHalo.color.copy(col);
    mats.led.opacity = dv.restarting ? 0.15 : 0.45 + 0.3 * breathe + 0.25 * Math.max(strong, fx.ledBoost);
    mats.ledHalo.opacity = 0.06 + 0.12 * breathe * (0.4 + strong) + 0.3 * fx.ledBoost;
    mats.display.color.setScalar(dv.restarting ? 0.18 : 0.25 + 0.75 * (dv.brightness / 100));
    // privacy light + camera gimbal (ซิงก์กับแอป)
    mats.privacy.color.setHex(cam.privacyLight ? 0xff3b30 : 0x3a0b0b);
    mats.privacyHalo.opacity = cam.privacyLight ? 0.35 + 0.2 * Math.sin(t * 4) : 0;
    const g = parts.cameraGimbal;
    g.rotation.y += (THREE.MathUtils.degToRad(-cam.pan) - g.rotation.y) * 0.18;
    g.rotation.x += (THREE.MathUtils.degToRad(-cam.tilt) - g.rotation.x) * 0.18;
    mats.lens.emissive.setHex(cam.active ? 0x0a2a66 : 0x000000);
    // speaker
    const speaking = cam.talking || performance.now() < fx.speakUntil;
    mats.speakerGlow.opacity += ((speaking ? 0.35 : 0) - mats.speakerGlow.opacity) * 0.15;
    parts.waves.forEach((w, i) => {
      const k = (t * 0.9 + i / 3) % 1;
      w.position.x = 0.05 + k * 0.5;
      w.scale.setScalar(0.8 + k * 2.2);
      w.material.opacity = speaking ? (1 - k) * 0.8 : 0;
    });
    // sensors and lamps
    mats.cupSensor.color.copy(dv.cupPresent ? cCyan : cRed);
    mats.cupSensor.opacity = dv.cupPresent ? 0.9 : 0.4 + 0.4 * Math.sin(t * 5);
    mats.lockLed.color.copy(dv.locked ? cRed : cGreen);
    mats.wifiLed.color.copy(dv.online ? cCyan : cRed);
    mats.wifiLed.opacity = 1;
    mats.beam.opacity = fx.beam * 0.9;
    mats.ir.color.setHex(fx.beam > 0.05 ? 0xff2a1f : 0x5a0d0d);
    const lamp = dv.cupPills.length && dv.cupPresent ? 1 : dv.dispensing ? 0.7 : 0.25;
    parts.bayLamp.intensity += (lamp * 1.6 - parts.bayLamp.intensity) * 0.08;
    mats.bayLight.opacity = 0.2 + 0.8 * Math.min(1, parts.bayLamp.intensity / 1.6);
    mats.battery.emissive.setHex(!dv.charging ? 0x4a3000 : 0x000000);
    // cartridge selection glow
    parts.cartridges.forEach((c, i) => {
      const sel = state.refill.active && state.refill.selected === i + 1;
      c.wedge.material.emissive.setRGB(0, sel ? 0.35 + 0.15 * Math.sin(t * 4) : 0, sel ? 0.3 : 0);
      c.wedge.material.opacity = sel ? 0.5 : 0.3;
      c.label.visible = dv.doorOpen || ui.mode !== 'exterior';
    });
    if (t - lastDraw > 0.06) { ts.draw(t); lastDraw = t; }
    updateHotspots();
    renderer.render(S.scene, camera);
  });

  syncAll();
  renderStageUI();
  document.fonts?.ready.then(() => ts.draw(0));

  Object.assign(api, {
    view: S.flyTo, setMode, setExplode, setAuto, selectHotspot, closeInfo, runHotspot,
    touchScreen: (u, v) => ts.touch(u, v), stage: { S, model, ts, fx },
  });
}
