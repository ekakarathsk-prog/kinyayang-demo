// Procedural 3D model of the dispenser. ทุกชิ้นส่วนเป็น object แยก มีชื่อ และมี pivot ของตัวเอง
import * as THREE from 'three';
import { PILL_COLORS } from '../data/demo.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const sp = (c, e) => Math.sign(c) * Math.pow(Math.abs(c), 2 / e);
const sm = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const TILT = THREE.MathUtils.degToRad(22);
export const SCREEN_NORMAL = V(0, Math.sin(TILT), Math.cos(TILT));
export const RX = 0.76;
export const CAROUSEL_POS = V(0.24, 2.2, -0.05);
export const DOOR_CENTER = V(RX + 0.005, 2.2, -0.05);

// ---------- geometry helpers ----------
function loft(rings, { capStart = false, capEnd = false, skip = null } = {}) {
  const K = rings.length, M = rings[0].length;
  const pos = [], idx = [];
  for (const r of rings) for (const p of r) pos.push(p.x, p.y, p.z);
  const P = (k, i) => rings[k][i % M];
  for (let k = 0; k < K - 1; k++) {
    for (let i = 0; i < M; i++) {
      const a = k * M + i, b = k * M + ((i + 1) % M), c = (k + 1) * M + i, d = (k + 1) * M + ((i + 1) % M);
      if (skip) {
        const ctr = P(k, i).clone().add(P(k, i + 1)).add(P(k + 1, i)).add(P(k + 1, i + 1)).multiplyScalar(0.25);
        if (skip(ctr)) continue;
      }
      idx.push(a, b, d, a, d, c);
    }
  }
  const cap = (k, flip) => {
    const ctr = V(0, 0, 0);
    rings[k].forEach((p) => ctr.add(p));
    ctr.multiplyScalar(1 / M);
    const ci = pos.length / 3;
    pos.push(ctr.x, ctr.y, ctr.z);
    for (let i = 0; i < M; i++) {
      const a = k * M + i, b = k * M + ((i + 1) % M);
      flip ? idx.push(ci, b, a) : idx.push(ci, a, b);
    }
  };
  if (capStart) cap(0, true);
  if (capEnd) cap(K - 1, false);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function numberSprite(n) {
  const c = document.createElement('canvas');
  c.width = c.height = 96;
  const g = c.getContext('2d');
  g.fillStyle = '#123C30';
  g.beginPath(); g.arc(48, 48, 44, 0, 7); g.fill();
  g.fillStyle = '#FAF8F0';
  g.font = '700 56px Inter, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(String(n), 48, 52);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.scale.setScalar(0.11);
  s.renderOrder = 5;
  return s;
}

export function pillMesh(color, shape = 'round', r = 0.034) {
  const geo = shape === 'capsule' ? new THREE.CapsuleGeometry(r * 0.7, r * 1.3, 4, 10) : new THREE.SphereGeometry(r, 14, 10);
  const m = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ color: PILL_COLORS[color] || color, roughness: 0.45, clearcoat: 0.4 }));
  if (shape === 'round') m.scale.set(1, 0.6, 1);
  if (shape === 'oval') m.scale.set(1.35, 0.6, 0.85);
  if (shape === 'capsule') m.rotation.z = Math.PI / 2;
  m.castShadow = true;
  return m;
}

// ---------- body profile ----------
const towerHW = (y) => RX + 0.006 + 0.075 * (1 - sm(y / 1.0));
const towerZF = (y) => (y < 1.55 ? 1.0 - 0.04 * Math.sin(Math.PI * Math.max(0, (y - 1.05) / 0.5)) : lerp(1.0, 0.62, sm((y - 1.55) / 0.35)));
const towerZB = (y) => -0.92 + 0.07 * y;

export function buildPillbox(displayTexture) {
  const root = new THREE.Group();
  root.name = 'KinYaYang_Dispenser';
  const parts = {};
  const interactive = [];
  const mats = {};

  mats.teal = new THREE.MeshPhysicalMaterial({ color: 0x16938e, metalness: 0.85, roughness: 0.3, envMapIntensity: 1.5, clearcoat: 0.3, clearcoatRoughness: 0.45, side: THREE.DoubleSide });
  mats.teal.userData.shared = true;
  mats.door = mats.teal.clone();
  mats.door.roughness = 0.4;
  mats.silver = new THREE.MeshStandardMaterial({ color: 0xe3e7ea, metalness: 1, roughness: 0.16 });
  mats.steel = new THREE.MeshStandardMaterial({ color: 0x8d949b, metalness: 0.9, roughness: 0.35 });
  mats.dark = new THREE.MeshStandardMaterial({ color: 0x24282c, metalness: 0.6, roughness: 0.5 });
  mats.glass = new THREE.MeshPhysicalMaterial({ color: 0x030506, metalness: 0.3, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02 });
  mats.ceramic = new THREE.MeshPhysicalMaterial({ color: 0xf7f1e4, roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.2 });
  mats.bay = new THREE.MeshStandardMaterial({ color: 0xd8d0c0, metalness: 0.9, roughness: 0.28, side: THREE.BackSide });
  mats.frost = new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.3, roughness: 0.25, metalness: 0, side: THREE.DoubleSide, depthWrite: false });
  mats.clear = new THREE.MeshPhysicalMaterial({ color: 0xdfeef0, transparent: true, opacity: 0.38, roughness: 0.1, metalness: 0.2, side: THREE.DoubleSide, depthWrite: false });

  const add = (key, obj, parent = root) => { obj.name = key; parts[key] = obj; parent.add(obj); return obj; };
  const mesh = (geo, mat, shadow = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = shadow; m.receiveShadow = true; return m; };

  // ===== 05 Aluminium body (shell = tower + head) =====
  const shell = add('shell', new THREE.Group());
  const M = 112;
  const towerRings = [];
  for (let y = 0; y <= 1.9251; y += 0.035) {
    const b = y < 0.07 ? 1 - 0.035 * Math.pow(1 - y / 0.07, 2) : y > 1.85 ? 1 - 0.03 * Math.pow((y - 1.85) / 0.075, 2) : 1;
    const zf = towerZF(y), zb = towerZB(y), w = towerHW(y) * b;
    const cz = (zf + zb) / 2, hd = ((zf - zb) / 2) * b;
    const ring = [];
    for (let i = 0; i < M; i++) {
      const th = (i / M) * Math.PI * 2;
      ring.push(V(w * sp(Math.cos(th), 4.5), y, cz + hd * sp(Math.sin(th), 4.5)));
    }
    towerRings.push(ring);
  }
  const tower = mesh(loft(towerRings, { capStart: true, capEnd: true, skip: (c) => { if (!(c.z > 0.5 && Math.abs(c.x) < 0.52 && c.y > 0.14 && c.y < 1.02)) return false; const dx = Math.abs(c.x) - 0.28, dy = c.y - 0.78; return !(dx > 0 && dy > 0 && Math.hypot(dx, dy) > 0.24); } }), mats.teal);
  tower.name = 'body_tower';
  shell.add(tower);

  const headRings = [];
  const ts = [0, 0.03];
  for (let i = 1; i <= 30; i++) ts.push(0.03 + (0.97 * i) / 30);
  for (const t of ts) {
    const cy = lerp(2.5, 1.75, t), cz = lerp(0.62, -0.8, t);
    const phi = TILT * (1 - sm(t * 1.4));
    const ryU = lerp(1.06, 0.8, t), ryD = lerp(1.06, 1.55, sm(t / 0.4)), rx = RX;
    const e = 2 + 2 * sm(t / 0.3);
    let s = 1;
    if (t < 0.03) s = 0.965 + 0.035 * (t / 0.03);
    if (t > 0.9) { const u = (t - 0.9) / 0.1; s = 1 - 0.2 * u * u; }
    const ring = [];
    for (let i = 0; i < M; i++) {
      const th = (i / M) * Math.PI * 2;
      const sn = Math.sin(th);
      const x = rx * s * sp(Math.cos(th), e), yy = (sn >= 0 ? ryU : ryD) * s * sp(sn, e);
      ring.push(V(x, cy + yy * Math.cos(phi), cz - yy * Math.sin(phi)));
    }
    headRings.push(ring);
  }
  const head = mesh(loft(headRings, { capEnd: true, skip: (c) => c.x > 0.5 && Math.hypot(c.y - DOOR_CENTER.y, c.z - DOOR_CENTER.z) < 0.365 }), mats.teal);
  head.name = 'body_head';
  shell.add(head);
  // brand logo "ginya yang" (silver) on the front, under the screen
  const lc = document.createElement('canvas');
  lc.width = 1024; lc.height = 640;
  const lg = lc.getContext('2d');
  lg.fillStyle = lg.strokeStyle = '#fff'; lg.lineCap = 'round';
  lg.font = '600 250px Quicksand, Nunito, "Varela Round", "Trebuchet MS", Inter, sans-serif';
  const lx = 60, lb = 270;
  lg.fillText('g\u0131nya', lx, lb);
  const xy = lx + lg.measureText('g\u0131n').width, wy = lg.measureText('y').width;
  lg.lineWidth = 32;
  lg.beginPath(); lg.moveTo(xy + wy * 0.5, lb + 20); lg.bezierCurveTo(xy + wy * 0.25, lb + 190, xy - 50, lb + 285, xy - 220, lb + 262); lg.stroke();
  lg.fillText('ang', xy + wy * 0.62, lb + 280);
  const xi = lx + lg.measureText('g').width + lg.measureText('\u0131').width / 2;
  lg.save(); lg.translate(xi + 16, lb - 212); lg.rotate(0.6);
  lg.beginPath(); lg.arc(0, -26, 20, Math.PI, 0); lg.arc(0, 26, 20, 0, Math.PI); lg.closePath(); lg.fill();
  lg.restore();
  const logoTex = new THREE.CanvasTexture(lc);
  logoTex.colorSpace = THREE.SRGBColorSpace; logoTex.anisotropy = 8;
  // ใช้ไฟล์โลโก้จริงเมื่อโหลดได้ (ข้อความด้านบนเป็นตัวสำรอง)
  const logoImg = new Image();
  logoImg.onload = () => { lg.clearRect(0, 0, 1024, 640); const h = 1024 * (730 / 1340); lg.drawImage(logoImg, 0, (640 - h) / 2, 1024, h); logoTex.needsUpdate = true; };
  logoImg.src = 'src/assets/logo-white.svg';
  mats.logo = new THREE.MeshStandardMaterial({ map: logoTex, color: 0xf4f6f7, metalness: 0.25, roughness: 0.35, emissive: 0x556066, transparent: true, depthWrite: false });
  const logo = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.41), mats.logo);
  logo.position.set(0.02, 1.31, 0.981);
  logo.raycast = () => {};
  logo.renderOrder = 1;
  shell.add(logo);
  // door trim ring fixed on body
  const trim = mesh(new THREE.TorusGeometry(0.415, 0.014, 10, 72), mats.silver, false);
  trim.rotation.y = Math.PI / 2;
  trim.position.set(RX - 0.002, DOOR_CENTER.y, DOOR_CENTER.z);
  shell.add(trim);

  // ===== 03 Oval touchscreen + 01 camera + 02 privacy light =====
  const screen = add('screen', new THREE.Group());
  screen.position.set(0, 2.5, 0.62);
  screen.rotation.x = -TILT;
  const ell = (rx, ry, seg = 96) => { const g = new THREE.CircleGeometry(1, seg); g.scale(rx, ry, 1); return g; };
  const backing = mesh(ell(0.74, 1.03), mats.dark, false);
  backing.position.z = -0.002;
  backing.rotation.y = Math.PI;
  screen.add(backing);
  const glass = mesh(ell(0.735, 1.028), mats.glass, false);
  glass.position.z = 0.004;
  glass.name = 'screen_glass';
  screen.add(glass);
  mats.display = new THREE.MeshBasicMaterial({ map: displayTexture, toneMapped: false });
  const display = new THREE.Mesh(ell(0.664, 0.83), mats.display);
  display.position.z = 0.012;
  display.name = 'screen_display';
  display.userData.act = 'screen';
  screen.add(display);
  parts.display = display;
  interactive.push(display);
  const gloss = new THREE.Mesh(ell(0.735, 1.028), new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.07, roughness: 0, metalness: 1, depthWrite: false }));
  gloss.position.z = 0.02;
  gloss.raycast = () => {};
  screen.add(gloss);
  const bezel = mesh(new THREE.TorusGeometry(1, 0.024, 12, 120), mats.silver, false);
  bezel.scale.set(0.75, 1.045, 1);
  screen.add(bezel);
  mats.led = new THREE.MeshBasicMaterial({ color: 0x00f5e1, toneMapped: false, transparent: true, opacity: 0.9 });
  const led = new THREE.Mesh(new THREE.TorusGeometry(1, 0.006, 8, 120), mats.led);
  led.scale.set(0.728, 1.02, 1);
  led.position.z = 0.014;
  led.raycast = () => {};
  screen.add(led);
  mats.ledHalo = new THREE.MeshBasicMaterial({ color: 0x00f5e1, toneMapped: false, transparent: true, opacity: 0.18, depthWrite: false });
  const halo = new THREE.Mesh(new THREE.TorusGeometry(1, 0.04, 8, 120), mats.ledHalo);
  halo.scale.set(0.728, 1.02, 0.2);
  halo.visible = false;
  halo.position.z = 0.016;
  halo.raycast = () => {};
  screen.add(halo);
  parts.led = led;

  const camMount = add('camera', new THREE.Group(), screen);
  camMount.position.set(-0.03, 0.9, 0.02);
  camMount.scale.setScalar(1.45);
  const camRing = mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.02, 32), mats.silver, false);
  camRing.rotation.x = Math.PI / 2;
  camMount.add(camRing);
  const gimbal = add('cameraGimbal', new THREE.Group(), camMount); // pivot: ศูนย์กลางเลนส์
  mats.lens = new THREE.MeshPhysicalMaterial({ color: 0x0a1a3a, metalness: 0.6, roughness: 0.05, clearcoat: 1, emissive: 0x000000 });
  const barrel = mesh(new THREE.CylinderGeometry(0.046, 0.05, 0.05, 32), mats.dark, false);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.z = 0.02;
  gimbal.add(barrel);
  const lens = mesh(new THREE.SphereGeometry(0.034, 24, 16), mats.lens, false);
  lens.position.z = 0.04;
  lens.scale.z = 0.6;
  gimbal.add(lens);
  const glint = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 8), new THREE.MeshBasicMaterial({ color: 0x9fd0ff }));
  glint.position.set(0.012, 0.012, 0.058);
  gimbal.add(glint);

  mats.privacy = new THREE.MeshBasicMaterial({ color: 0x3a0b0b, toneMapped: false });
  const privacy = add('privacy', new THREE.Mesh(new THREE.SphereGeometry(0.016, 12, 12), mats.privacy), screen);
  privacy.position.set(0.15, 0.885, 0.022);
  privacy.scale.z = 0.5;
  mats.privacyHalo = new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
  const pHalo = new THREE.Mesh(new THREE.CircleGeometry(0.05, 20), mats.privacyHalo);
  pHalo.position.set(0.15, 0.885, 0.026);
  pHalo.raycast = () => {};
  screen.add(pHalo);

  // ===== 04 Lockable refill door (pivot = บานพับด้านหลัง) =====
  const doorHinge = add('door', new THREE.Group());
  doorHinge.position.set(DOOR_CENTER.x + 0.012, DOOR_CENTER.y, DOOR_CENTER.z - 0.4);
  const doorMesh = mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.03, 72), mats.door);
  doorMesh.rotation.z = Math.PI / 2;
  doorMesh.position.z = 0.4;
  doorMesh.name = 'door_panel';
  doorMesh.userData.act = 'door';
  doorHinge.add(doorMesh);
  interactive.push(doorMesh);
  const lock = add('lock', new THREE.Group(), doorHinge); // pivot: แกนกุญแจ
  lock.position.set(0.018, 0, 0.7);
  const lockBody = mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.03, 28), mats.silver, false);
  lockBody.rotation.z = Math.PI / 2;
  lockBody.userData.act = 'door';
  lock.add(lockBody);
  interactive.push(lockBody);
  const keyhole = mesh(new THREE.BoxGeometry(0.01, 0.05, 0.014), mats.dark, false);
  keyhole.position.x = 0.013;
  lock.add(keyhole);
  mats.lockLed = new THREE.MeshBasicMaterial({ color: 0xd9534f, toneMapped: false });
  const lockLed = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 10), mats.lockLed);
  lockLed.position.set(0.016, 0.09, 0.7);
  doorHinge.add(lockLed);

  // ===== 11 Rotary carousel + 10 cartridges =====
  const carousel = add('carousel', new THREE.Group());
  carousel.position.copy(CAROUSEL_POS);
  const spin = add('carouselSpin', new THREE.Group(), carousel); // pivot: แกนกลางถาด (หมุนรอบแกน X)
  const hub = mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.5, 28), mats.silver);
  hub.rotation.z = Math.PI / 2;
  hub.position.x = 0.23;
  spin.add(hub);
  const hubCap = mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.03, 24), mats.steel, false);
  hubCap.rotation.z = Math.PI / 2;
  hubCap.position.x = 0.46;
  spin.add(hubCap);
  const plate = mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.02, 48), mats.steel);
  plate.rotation.z = Math.PI / 2;
  plate.position.x = -0.02;
  spin.add(plate);
  const wedgeShape = new THREE.Shape();
  const a0 = Math.PI / 2 - 0.355, a1 = Math.PI / 2 + 0.355;
  wedgeShape.absarc(0, 0, 0.43, a0, a1, false);
  wedgeShape.absarc(0, 0, 0.1, a1, a0, true);
  wedgeShape.closePath();
  const wedgeGeo = new THREE.ExtrudeGeometry(wedgeShape, { depth: 0.42, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2, curveSegments: 10 });
  wedgeGeo.rotateY(Math.PI / 2);
  parts.cartridges = [];
  for (let i = 0; i < 8; i++) {
    const seat = new THREE.Group();
    seat.rotation.x = (i * Math.PI) / 4;
    spin.add(seat);
    const cart = new THREE.Group(); // เลื่อนออกตามแกน X เมื่อถอดตลับ
    cart.name = `cartridge_${i + 1}`;
    seat.add(cart);
    const mat = mats.frost.clone();
    mat.emissive = new THREE.Color(0x000000);
    const w = new THREE.Mesh(wedgeGeo, mat);
    w.userData.act = 'cart';
    w.userData.slot = i + 1;
    w.renderOrder = 2;
    cart.add(w);
    interactive.push(w);
    const label = numberSprite(i + 1);
    label.position.set(0.45, 0.33, 0);
    cart.add(label);
    const pills = [];
    for (let k = 0; k < 10; k++) {
      const p = pillMesh('white', 'round', 0.036);
      const yy = 0.17 + ((k * 37) % 10) * 0.022, spread = yy * 0.3;
      p.position.set(0.06 + ((k * 53) % 10) * 0.032, yy, (((k * 29) % 10) / 9 - 0.5) * 2 * spread);
      p.rotation.set(k, k * 2, k * 3);
      p.castShadow = false;
      cart.add(p);
      pills.push(p);
    }
    parts.cartridges.push({ group: cart, wedge: w, pills, label });
  }
  const motor = mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.26, 24), mats.dark);
  motor.rotation.z = Math.PI / 2;
  motor.position.x = -0.18;
  carousel.add(motor);

  // ===== internal frame =====
  const frame = add('frame', new THREE.Group());
  const rod = (x, z, y0, y1) => { const r = mesh(new THREE.CylinderGeometry(0.018, 0.018, y1 - y0, 10), mats.steel); r.position.set(x, (y0 + y1) / 2, z); frame.add(r); };
  rod(0.1, -0.6, 0.1, 2.0); rod(0.1, 0.25, 1.05, 1.9); rod(-0.35, -0.6, 0.1, 1.9);
  const bracket = mesh(new THREE.BoxGeometry(0.03, 0.06, 0.95), mats.steel);
  bracket.position.set(0.1, 1.82, -0.17);
  frame.add(bracket);
  const bracket2 = mesh(new THREE.BoxGeometry(0.5, 0.04, 0.04), mats.steel);
  bracket2.position.set(0.3, 1.38, -0.3);
  frame.add(bracket2);

  // ===== 12 Pill-counting wheel (pivot: แกนล้อ) =====
  const wheel = add('wheel', new THREE.Group());
  wheel.position.set(0.5, 1.56, -0.05);
  const wheelSpin = add('wheelSpin', new THREE.Group(), wheel);
  const wBody = mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.1, 40), mats.silver);
  wBody.rotation.z = Math.PI / 2;
  wheelSpin.add(wBody);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const notch = mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.104, 14), mats.dark, false);
    notch.rotation.z = Math.PI / 2;
    notch.position.set(0, Math.cos(a) * 0.125, Math.sin(a) * 0.125);
    wheelSpin.add(notch);
  }
  const wHub = mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.14, 16), mats.steel, false);
  wHub.rotation.z = Math.PI / 2;
  wheelSpin.add(wHub);
  const wAxle = mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.45, 8), mats.steel, false);
  wAxle.rotation.z = Math.PI / 2;
  wAxle.position.x = -0.2;
  wheel.add(wAxle);

  // ===== 13 Infrared sensor =====
  const ir = add('ir', new THREE.Group());
  ir.position.set(0.5, 1.3, -0.02);
  for (const s of [-1, 1]) {
    const post = mesh(new THREE.BoxGeometry(0.1, 0.09, 0.035), mats.dark);
    post.position.z = s * 0.1;
    ir.add(post);
  }
  mats.ir = new THREE.MeshBasicMaterial({ color: 0x5a0d0d, toneMapped: false });
  const irLens = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 10), mats.ir);
  irLens.position.z = -0.08;
  ir.add(irLens);
  const irLens2 = irLens.clone();
  irLens2.position.z = 0.08;
  ir.add(irLens2);
  mats.beam = new THREE.MeshBasicMaterial({ color: 0xff2a1f, transparent: true, opacity: 0, toneMapped: false, depthWrite: false });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.16, 6), mats.beam);
  beam.rotation.x = Math.PI / 2;
  ir.add(beam);

  // ===== 15 Dispensing chute =====
  const chute = add('chute', new THREE.Group());
  const chutePts = [V(0.5, 1.25, -0.02), V(0.42, 1.16, 0.14), V(0.2, 1.05, 0.38), V(0.04, 0.97, 0.52)];
  parts.chuteCurve = new THREE.CatmullRomCurve3(chutePts);
  const tube = mesh(new THREE.TubeGeometry(parts.chuteCurve, 24, 0.075, 14, false), mats.clear, false);
  tube.renderOrder = 1;
  chute.add(tube);
  const funnel = mesh(new THREE.CylinderGeometry(0.11, 0.075, 0.1, 18, 1, true), mats.steel, false);
  funnel.position.set(0.5, 1.26, -0.02);
  chute.add(funnel);

  // ===== 14 Backup battery =====
  const battery = add('battery', new THREE.Group());
  battery.position.set(0.5, 1.02, -0.58);
  mats.battery = new THREE.MeshStandardMaterial({ color: 0xd9a441, metalness: 0.7, roughness: 0.35, emissive: 0x000000 });
  battery.add(mesh(new THREE.BoxGeometry(0.16, 0.46, 0.2), mats.battery));
  for (const s of [-1, 1]) {
    const capm = mesh(new THREE.BoxGeometry(0.165, 0.05, 0.205), mats.dark, false);
    capm.position.y = s * 0.25;
    battery.add(capm);
  }

  // ===== 16 Controller & Wi-Fi board =====
  const pcb = add('pcb', new THREE.Group());
  pcb.position.set(0.62, 0.45, -0.35);
  mats.pcb = new THREE.MeshStandardMaterial({ color: 0x1f7a3d, metalness: 0.2, roughness: 0.6, emissive: 0x000000 });
  pcb.add(mesh(new THREE.BoxGeometry(0.02, 0.58, 0.78), mats.pcb));
  const chip = (y, z, h, d, mat = mats.dark) => { const c = mesh(new THREE.BoxGeometry(0.03, h, d), mat, false); c.position.set(0.02, y, z); pcb.add(c); return c; };
  chip(0.1, -0.15, 0.16, 0.16); chip(-0.12, -0.22, 0.1, 0.1); chip(-0.15, 0.0, 0.07, 0.12); chip(0.18, 0.08, 0.06, 0.06);
  chip(0.02, 0.2, 0.22, 0.2, mats.silver); // Wi-Fi shield
  for (let i = 0; i < 6; i++) chip(0.24, -0.3 + i * 0.045, 0.03, 0.02, mats.silver);
  mats.wifiLed = new THREE.MeshBasicMaterial({ color: 0x00f5e1, toneMapped: false });
  const wl = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 8), mats.wifiLed);
  wl.position.set(0.03, -0.22, 0.3);
  pcb.add(wl);

  // wiring
  const wires = add('wires', new THREE.Group());
  const wire = (pts, color) => { const w = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.009, 6), new THREE.MeshStandardMaterial({ color, roughness: 0.6 }), false); wires.add(w); };
  wire([V(0.5, 0.77, -0.58), V(0.56, 0.7, -0.55), V(0.63, 0.66, -0.5)], 0xc0392b);
  wire([V(0.46, 0.77, -0.6), V(0.5, 0.68, -0.62), V(0.63, 0.62, -0.6)], 0x222222);
  wire([V(0.63, 0.7, -0.1), V(0.6, 1.0, -0.1), V(0.52, 1.25, -0.12)], 0xe0b030);
  wire([V(0.63, 0.72, -0.2), V(0.3, 1.2, -0.3), V(0.1, 1.9, -0.25), V(-0.1, 2.2, -0.05)], 0x2c6fb7);
  wire([V(0.63, 0.5, 0.0), V(0.66, 0.8, 0.05), V(0.74, 1.02, 0.05)], 0x777777);

  // ===== 08 Dispensing bay & cup, 09 cup sensor =====
  const bay = add('bay', new THREE.Group());
  const bayBox = mesh(new THREE.BoxGeometry(1.0, 0.86, 0.8), mats.bay, false);
  bayBox.position.set(0, 0.57, 0.6);
  bay.add(bayBox);
  const frameShape = new THREE.Shape();
  const rr = (s, w, h, r) => { s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.quadraticCurveTo(w, -h, w, -h + r); s.lineTo(w, h - r); s.quadraticCurveTo(w, h, w - r, h); s.lineTo(-w + r, h); s.quadraticCurveTo(-w, h, -w, h - r); s.lineTo(-w, -h + r); s.quadraticCurveTo(-w, -h, -w + r, -h); };
  const rr2 = (s, w, h, rt, rb) => { s.moveTo(-w + rb, -h); s.lineTo(w - rb, -h); s.quadraticCurveTo(w, -h, w, -h + rb); s.lineTo(w, h - rt); s.quadraticCurveTo(w, h, w - rt, h); s.lineTo(-w + rt, h); s.quadraticCurveTo(-w, h, -w, h - rt); s.lineTo(-w, -h + rb); s.quadraticCurveTo(-w, -h, -w + rb, -h); };
  rr2(frameShape, 0.555, 0.485, 0.3, 0.1);
  const hole = new THREE.Path();
  rr2(hole, 0.485, 0.415, 0.24, 0.07);
  frameShape.holes.push(hole);
  const bayFrame = mesh(new THREE.ExtrudeGeometry(frameShape, { depth: 0.05, bevelEnabled: false }), mats.silver, false);
  bayFrame.position.set(0, 0.57, 0.958);
  bay.add(bayFrame);
  mats.bayLight = new THREE.MeshBasicMaterial({ color: 0xffe2b0, toneMapped: false, transparent: true, opacity: 0.25 });
  const strip = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.02, 0.1), mats.bayLight);
  strip.position.set(0, 0.99, 0.75);
  bay.add(strip);
  const nozzle = mesh(new THREE.CylinderGeometry(0.1, 0.075, 0.07, 28), mats.steel, false);
  nozzle.position.set(0, 0.965, 0.62);
  bay.add(nozzle);
  const bayLamp = new THREE.PointLight(0xffd9a0, 0.5, 2.2, 1.6);
  bayLamp.position.set(0, 0.9, 0.7);
  bay.add(bayLamp);
  parts.bayLamp = bayLamp;
  mats.cupSensor = new THREE.MeshBasicMaterial({ color: 0x00f5e1, toneMapped: false, transparent: true, opacity: 0.9 });
  const cupSensor = add('cupSensor', new THREE.Mesh(new THREE.TorusGeometry(0.215, 0.008, 8, 48), mats.cupSensor), bay);
  cupSensor.rotation.x = Math.PI / 2;
  cupSensor.position.set(0, 0.148, 0.62);

  const cupWrap = add('cupWrap', new THREE.Group());
  cupWrap.position.set(0, 0.145, 0.62);
  const cup = add('cup', new THREE.Group(), cupWrap);
  const prof = [[0, 0], [0.13, 0], [0.148, 0.015], [0.2, 0.36], [0.186, 0.365], [0.138, 0.04], [0, 0.04]].map(([x, y]) => new THREE.Vector2(x, y));
  const cupMesh = mesh(new THREE.LatheGeometry(prof, 48), mats.ceramic);
  cupMesh.userData.act = 'cup';
  cup.add(cupMesh);
  interactive.push(cupMesh);
  parts.cupPills = new THREE.Group();
  cup.add(parts.cupPills);

  // ===== 06 Speaker =====
  const speaker = add('speaker', new THREE.Group());
  const sx = towerHW(1.05) + 0.001;
  speaker.position.set(sx, 1.05, 0.05);
  const dotGeo = new THREE.CylinderGeometry(0.0105, 0.0105, 0.006, 10);
  dotGeo.rotateZ(Math.PI / 2);
  const dots = [];
  for (let r = -5; r <= 5; r++) for (let c = -5; c <= 5; c++) {
    const z = c * 0.027 + (r % 2 ? 0.0135 : 0), y = r * 0.0235;
    if (Math.hypot(z, y) < 0.125) dots.push([y, z]);
  }
  const inst = new THREE.InstancedMesh(dotGeo, new THREE.MeshStandardMaterial({ color: 0x0c1f1d, metalness: 0.4, roughness: 0.6 }), dots.length);
  const mtx = new THREE.Matrix4();
  dots.forEach(([y, z], i) => { mtx.makeTranslation(0, y, z); inst.setMatrixAt(i, mtx); });
  speaker.add(inst);
  mats.speakerGlow = new THREE.MeshBasicMaterial({ color: 0x00f5e1, transparent: true, opacity: 0, toneMapped: false, depthWrite: false });
  const glow = new THREE.Mesh(new THREE.CircleGeometry(0.16, 32), mats.speakerGlow);
  glow.rotation.y = Math.PI / 2;
  glow.position.x = 0.006;
  speaker.add(glow);
  parts.waves = [];
  for (let i = 0; i < 3; i++) {
    const wv = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.007, 6, 40), new THREE.MeshBasicMaterial({ color: 0x00f5e1, transparent: true, opacity: 0, toneMapped: false, depthWrite: false }));
    wv.rotation.y = Math.PI / 2;
    speaker.add(wv);
    parts.waves.push(wv);
  }

  // ===== 07 USB-C =====
  const usb = add('usb', new THREE.Group());
  usb.position.set(towerHW(0.72) + 0.001, 0.72, 0.05);
  const usbRim = mesh(new THREE.CapsuleGeometry(0.03, 0.1, 4, 12), mats.silver, false);
  usbRim.rotation.x = Math.PI / 2;
  usbRim.scale.x = 0.12;
  usb.add(usbRim);
  const usbHole = mesh(new THREE.CapsuleGeometry(0.019, 0.09, 4, 12), mats.dark, false);
  usbHole.rotation.x = Math.PI / 2;
  usbHole.scale.x = 0.2;
  usbHole.position.x = 0.003;
  usb.add(usbHole);

  // ---------- hotspot anchors ----------
  root.updateMatrixWorld(true);
  const anchors = [];
  const anchor = (id, part, world, normal, internal = false) => {
    const o = new THREE.Object3D();
    part.add(o);
    o.position.copy(part.worldToLocal(world.clone()));
    anchors.push({ id, obj: o, part, normal, internal });
  };
  const sl = (x, y, z) => screen.localToWorld(V(x, y, z));
  const X = V(1, 0, 0), Z = V(0, 0, 1);
  anchor(1, camMount, sl(-0.03, 0.9, 0.09), SCREEN_NORMAL);
  anchor(2, privacy, sl(0.15, 0.885, 0.05), SCREEN_NORMAL);
  anchor(3, screen, sl(-0.52, -0.3, 0.03), SCREEN_NORMAL);
  anchor(4, doorHinge, V(RX + 0.04, 2.42, 0.12), X);
  anchor(5, shell, V(0.5, 1.5, towerZF(1.5) + 0.02), Z);
  anchor(6, speaker, V(sx + 0.02, 1.05, 0.05), X);
  anchor(7, usb, V(sx + 0.02, 0.72, 0.05), X);
  anchor(8, cupWrap, V(0.3, 0.72, 1.0), Z);
  anchor(9, bay, V(-0.24, 0.17, 0.86), Z);
  anchor(10, carousel, V(0.7, 2.5, -0.05), X, true);
  anchor(11, carousel, V(0.74, 2.2, -0.05), X, true);
  anchor(12, wheel, V(0.58, 1.56, -0.05), X, true);
  anchor(13, ir, V(0.58, 1.3, 0.1), X, true);
  anchor(14, battery, V(0.6, 1.02, -0.58), X, true);
  anchor(15, chute, V(0.3, 1.12, 0.3), X, true);
  anchor(16, pcb, V(0.66, 0.45, -0.35), X, true);

  // ---------- exploded-view directions (ตามทิศประกอบจริง) ----------
  const explode = [
    [shell, V(-1.7, 0, 0)], [screen, SCREEN_NORMAL.clone().multiplyScalar(1.1).add(V(-0.5, 0, 0))], [doorHinge, V(1.9, 0.1, 0)],
    [carousel, V(1.0, 0.55, 0)], [wheel, V(1.1, 0.1, 0.15)], [ir, V(1.35, -0.15, 0.35)], [chute, V(0.95, -0.3, 0.6)],
    [battery, V(0.7, 0.1, -1.1)], [pcb, V(1.2, -0.05, -0.55)], [wires, V(0.35, 0, -0.4)], [frame, V(-0.3, 0, -0.3)],
    [cupWrap, V(0, 0, 1.15)], [bay, V(-0.6, 0, 0.45)], [speaker, V(1.55, 0, 0.5)], [usb, V(1.55, -0.2, 0.5)],
  ].map(([obj, dir]) => ({ obj, dir, base: obj.position.clone() }));

  root.traverse((o) => { if (o.isMesh && o.material && !o.material.userData.shared && o.material.emissive && !o.userData.keepMat) { /* unique materials can be highlighted */ } });

  return { root, parts, interactive, mats, anchors, explode };
}
