// ฉากครัว: เคาน์เตอร์ ผนังกระเบื้อง หน้าต่าง ตู้แขวน และของใช้ในครัว (procedural ทั้งหมด)
// ผนังจะซ่อนตัวเองเมื่อกล้องหมุนไปอยู่ด้านหลัง เพื่อให้หมุนดูตัวเครื่องได้รอบ 360°
import * as THREE from 'three';

function tex(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  t.anisotropy = 8;
  return t;
}

export function buildKitchen(scene) {
  const g = new THREE.Group();
  g.name = 'Kitchen';
  const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...o });
  const box = (w, h, d, mat, x, y, z, parent = g, shadow = false) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); m.receiveShadow = true; m.castShadow = shadow;
    parent.add(m); return m;
  };

  // --- countertop (หินอ่อนสีครีม) ---
  const marble = tex(512, 512, (c, w, h) => {
    c.fillStyle = '#f1ebdf'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {
      c.strokeStyle = `rgba(150,140,120,${0.05 + (i % 5) * 0.025})`; c.lineWidth = 1 + (i % 3);
      c.beginPath(); let x = (i * 97) % w, y = 0; c.moveTo(x, y);
      while (y < h) { x += Math.sin(y * 0.02 + i) * 14 + 6; y += 40; c.lineTo(x, y); }
      c.stroke();
    }
  }, [3, 1.5]);
  const top = box(16, 0.16, 6.4, new THREE.MeshStandardMaterial({ map: marble, color: 0xc9c2b4, roughness: 0.35, metalness: 0.05 }), 0, -0.08, 0.3);
  box(16, 3.2, 6.1, M(0x86a48b), 0, -1.76, 0.25);
  for (let i = -3; i <= 3; i++) box(0.5, 0.05, 0.06, M(0xc9a45a, { metalness: 0.9, roughness: 0.3 }), i * 2.2 + 0.6, -0.55, 3.33);

  // --- back wall (ซ่อนเมื่อกล้องไปอยู่ด้านหลัง) ---
  const back = new THREE.Group();
  g.add(back);
  const ZW = -2.9;
  const tiles = tex(256, 256, (c, w, h) => {
    c.fillStyle = '#d9d3c4'; c.fillRect(0, 0, w, h);
    for (let r = 0; r < 4; r++) for (let k = -1; k < 2; k++) {
      c.fillStyle = ['#f6f2e8', '#f1ede1', '#f8f5ec'][(r + k + 3) % 3];
      c.fillRect(k * 128 + (r % 2 ? 64 : 0) + 3, r * 64 + 3, 122, 58);
    }
  }, [9, 3]);
  const splash = new THREE.Mesh(new THREE.PlaneGeometry(16, 3), new THREE.MeshStandardMaterial({ map: tiles, color: 0xcfc8ba, roughness: 0.3 }));
  splash.position.set(0, 1.5, ZW); splash.receiveShadow = true; back.add(splash);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(16, 6), M(0xd3c8b0, { roughness: 0.9 }));
  wall.position.set(0, 6, ZW); back.add(wall);
  box(16, 0.1, 0.12, M(0xffffff), 0, 3.0, ZW + 0.06, back);
  // window with daylight
  const view = tex(256, 256, (c, w, h) => {
    const s = c.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#bfe3f7'); s.addColorStop(1, '#f6fbe9');
    c.fillStyle = s; c.fillRect(0, 0, w, h);
    c.fillStyle = '#9ccb86'; [[40, 230, 70], [130, 250, 90], [220, 225, 70]].forEach(([x, y, r]) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); });
    c.fillStyle = '#7db36b'; [[85, 255, 55], [185, 262, 60]].forEach(([x, y, r]) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); });
  });
  const win = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.5), new THREE.MeshBasicMaterial({ map: view, toneMapped: false }));
  win.position.set(-3.6, 4.6, ZW + 0.02); back.add(win);
  const white = M(0xffffff, { roughness: 0.5 });
  box(3.5, 0.14, 0.16, white, -3.6, 5.9, ZW + 0.08, back); box(3.7, 0.16, 0.3, white, -3.6, 3.3, ZW + 0.14, back);
  box(0.14, 2.6, 0.16, white, -5.25, 4.6, ZW + 0.08, back); box(0.14, 2.6, 0.16, white, -1.95, 4.6, ZW + 0.08, back);
  box(0.08, 2.5, 0.1, white, -3.6, 4.6, ZW + 0.06, back); box(3.2, 0.08, 0.1, white, -3.6, 4.6, ZW + 0.06, back);
  // upper cabinets (sage) + brass knobs
  const sage = M(0x9db79a, { roughness: 0.55 });
  for (let i = 0; i < 4; i++) {
    const x = 0.2 + i * 1.92;
    box(1.84, 2.3, 1.1, sage, x, 5.45, ZW + 0.56, back, true);
    box(1.6, 2.02, 0.04, M(0xa9c2a6, { roughness: 0.5 }), x, 5.45, ZW + 1.13, back);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 12), M(0xc9a45a, { metalness: 0.9, roughness: 0.3 }));
    knob.position.set(x + (i % 2 ? -0.65 : 0.65), 4.6, ZW + 1.18); back.add(knob);
  }
  // open shelf with jars under the cabinets
  box(7.6, 0.07, 0.55, M(0xb98a5a), 3.1, 3.75, ZW + 0.3, back, true);
  [[1.2, 0xe8dcc0], [1.75, 0xd9a441], [2.3, 0xc9553f], [4.6, 0xf2efe6], [5.2, 0x9db79a]].forEach(([x, col]) => {
    const j = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.4, 20), M(col, { roughness: 0.4 }));
    j.position.set(x, 3.99, ZW + 0.3); j.castShadow = true; back.add(j);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.165, 0.06, 20), M(0x8a623c));
    lid.position.set(x, 4.22, ZW + 0.3); back.add(lid);
  });

  // --- left wall ---
  const side = new THREE.Group();
  g.add(side);
  const sw = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 9), M(0xcfc4ad, { roughness: 0.9 }));
  sw.rotation.y = Math.PI / 2; sw.position.set(-8, 4.5, 0.4); sw.receiveShadow = true; side.add(sw);

  // --- props on the counter ---
  const props = new THREE.Group();
  g.add(props);
  const cyl = (rt, rb, h, mat, x, y, z, parent = props) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, 28), mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; };
  // potted herb
  cyl(0.36, 0.27, 0.5, M(0xc9744a, { roughness: 0.8 }), -3.4, 0.25, -1.7);
  const leaf = M(0x5d9a57, { roughness: 0.8 });
  [[0, 0.85, 0, 0.34], [-0.24, 0.72, 0.1, 0.24], [0.24, 0.74, -0.05, 0.26], [0.05, 1.08, 0.08, 0.22], [-0.1, 0.98, -0.14, 0.2]].forEach(([x, y, z, r]) => {
    const s = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 12), leaf); s.position.set(-3.4 + x, y, -1.7 + z); s.castShadow = true; props.add(s);
  });
  // utensil crock
  cyl(0.26, 0.24, 0.62, M(0xf2efe6, { roughness: 0.35 }), -4.9, 0.31, -2.0);
  [[-0.1, 0.2, 0x8a623c], [0.08, -0.15, 0xb98a5a], [0.02, 0.1, 0x8a623c]].forEach(([dx, rz, col]) => { const s = cyl(0.025, 0.025, 1.0, M(col), -4.9 + dx, 0.85, -2.0); s.rotation.z = rz; });
  // kettle
  const steel = M(0xd9dde0, { metalness: 0.95, roughness: 0.22 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.5, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.62), steel);
  body.position.set(3.5, 0.32, -1.6); body.scale.y = 1.25; body.castShadow = true; props.add(body);
  cyl(0.16, 0.2, 0.08, M(0x24282c), 3.5, 0.96, -1.6);
  const spout = cyl(0.05, 0.09, 0.5, steel, 3.98, 0.55, -1.6); spout.rotation.z = -0.9;
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.035, 8, 24, Math.PI), M(0x24282c)); handle.position.set(3.5, 0.95, -1.6); props.add(handle);
  // cutting board leaning on the wall
  const board = box(1.0, 1.5, 0.07, M(0xc79a63, { roughness: 0.6 }), 5.3, 0.74, -2.6, props, true); board.rotation.x = -0.16;
  // fruit bowl
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.55, 28, 16, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5), new THREE.MeshStandardMaterial({ color: 0xf6f1e4, roughness: 0.3, side: THREE.DoubleSide }));
  bowl.position.set(4.6, 0.55, 0.5); bowl.scale.y = 0.7; bowl.castShadow = true; props.add(bowl);
  [[4.45, 0.42, 0.45, 0xf0a04b], [4.78, 0.42, 0.6, 0xf2c94c], [4.62, 0.5, 0.25, 0xe07a3c]].forEach(([x, y, z, col]) => { const o = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), M(col, { roughness: 0.6 })); o.position.set(x, y, z); o.castShadow = true; props.add(o); });
  // glass of water for taking the pills
  const glass = cyl(0.17, 0.14, 0.52, new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.28, roughness: 0.05, depthWrite: false }), -1.9, 0.26, 1.2);
  glass.castShadow = false;
  const water = cyl(0.15, 0.13, 0.32, new THREE.MeshPhysicalMaterial({ color: 0xbfe3f7, transparent: true, opacity: 0.5, roughness: 0.05, depthWrite: false }), -1.9, 0.17, 1.2);
  water.castShadow = false;

  // warm daylight spilling from the window
  const sun = new THREE.PointLight(0xfff0d0, 10, 14, 1.8);
  sun.position.set(-3.6, 4.4, -1.6);
  g.add(sun);

  scene.add(g);
  top.name = 'counter';
  return {
    group: g,
    update(camera) {
      back.visible = camera.position.z > ZW + 0.9;
      side.visible = camera.position.x > -7.2;
      props.visible = camera.position.z > ZW + 0.9;
    },
  };
}
