// Renderer, camera, lighting, environment, camera transitions
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildKitchen } from './kitchen.js';

export const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const isMobile = () => window.innerWidth < 900;

export const VIEWS = {
  home: { pos: [4.3, 2.9, 7.0], target: [0, 1.72, 0] },
  front: { pos: [0, 2.3, 8.6], target: [0, 1.75, 0] },
  side: { pos: [8.6, 2.1, 0.2], target: [0, 1.75, 0] },
  left: { pos: [-8.6, 2.1, 0.2], target: [0, 1.75, 0] },
  rear: { pos: [-1.5, 2.4, -8.4], target: [0, 1.75, 0] },
  top: { pos: [0.4, 9.6, 1.6], target: [0, 1.5, 0] },
  inside: { pos: [6.6, 2.4, 3.6], target: [0.2, 1.6, 0] },
  refill: { pos: [5.4, 2.7, 1.2], target: [0.5, 2.15, -0.05] },
  screen: { pos: [0.6, 3.6, 5.2], target: [0, 2.45, 0.6] },
  bay: { pos: [1.4, 1.3, 4.6], target: [0, 0.6, 0.6] },
  exploded: { pos: [6.4, 3.6, 8.6], target: [0.1, 1.7, 0] },
};

export function createScene(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobile() ? 1.5 : 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 80);
  camera.position.set(...VIEWS.home.pos);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(...VIEWS.home.target);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 2.2;
  controls.maxDistance = 16;
  controls.maxPolarAngle = Math.PI * 0.53;
  controls.enablePan = false;
  controls.autoRotateSpeed = 1.1;

  // Studio lighting
  const key = new THREE.DirectionalLight(0xfff4e6, 2.3);
  key.position.set(4.5, 8, 5.5);
  key.castShadow = true;
  key.shadow.mapSize.set(isMobile() ? 1024 : 2048, isMobile() ? 1024 : 2048);
  Object.assign(key.shadow.camera, { left: -4, right: 4, top: 5, bottom: -2, near: 1, far: 22 });
  key.shadow.bias = -0.0004;
  key.shadow.radius = 6;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xdff5f0, 0.7);
  fill.position.set(-6, 3, 3);
  scene.add(fill);
  const rim = new THREE.DirectionalLight(0xffffff, 1.2);
  rim.position.set(-2, 5, -7);
  scene.add(rim);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xcfc8b4, 0.35));

  // Floor: soft contact shadow + faint reflection disc
  const floor = new THREE.Mesh(new THREE.CircleGeometry(12, 64), new THREE.ShadowMaterial({ opacity: 0.2 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  floor.visible = false;
  scene.add(floor);
  const kitchen = buildKitchen(scene);
  controls.addEventListener('change', () => kitchen.update(camera));
  kitchen.update(camera);
  const blob = new THREE.Mesh(new THREE.CircleGeometry(1.7, 48), new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, opacity: 0.4 }));
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.003;
  blob.scale.set(1, 1.15, 1);
  scene.add(blob);

  function resize() {
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    // à¸ˆà¸­à¹à¸„à¸š: à¸–à¸­à¸¢à¸à¸¥à¹‰à¸­à¸‡à¹ƒà¸«à¹‰à¹€à¸«à¹‡à¸™à¸—à¸±à¹‰à¸‡à¹€à¸„à¸£à¸·à¹ˆà¸­à¸‡
    camera.fov = w < 260 ? 52 : w / h < 0.8 ? 44 : w / h < 1.15 ? 36 : 30;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(container);
  resize();

  function flyTo(view, dur = 1.25) {
    const v = typeof view === 'string' ? VIEWS[view] : view;
    if (!v) return;
    const d = reducedMotion ? 0.01 : dur;
    gsap.killTweensOf(camera.position);
    gsap.killTweensOf(controls.target);
    gsap.to(camera.position, { x: v.pos[0], y: v.pos[1], z: v.pos[2], duration: d, ease: 'power3.inOut' });
    gsap.to(controls.target, { x: v.target[0], y: v.target[1], z: v.target[2], duration: d, ease: 'power3.inOut' });
  }

  return { renderer, scene, camera, controls, flyTo, floor, blob };
}

function blobTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  grad.addColorStop(0, 'rgba(18,60,48,0.55)');
  grad.addColorStop(0.55, 'rgba(18,60,48,0.18)');
  grad.addColorStop(1, 'rgba(18,60,48,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
