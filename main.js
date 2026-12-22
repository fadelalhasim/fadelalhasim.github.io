import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { DATA } from './data.js?v=21';
import { initSound, sound } from './sound.js?v=21';
import { initOS, APPS, DOCK, ICONS } from './os.js?v=21';

/* ---------- helpers ---------- */
const $ = s => document.querySelector(s);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const isTouch = matchMedia('(pointer:coarse)').matches;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const sleep = ms => new Promise(r => setTimeout(r, ms));

document.querySelectorAll('[data-bind]').forEach(el => { el.textContent = DATA[el.dataset.bind]; });
$('#stackline').textContent = DATA.stack.map(g => g.items.slice(0, 3)).flat().join(' · ');

const os = $('#os');
const maxScroll = () => document.documentElement.scrollHeight - innerHeight;
const osApi = initOS({ onReplay: () => { osApi.close(); scrollTo({ top: 0, behavior: 'instant' }); } });
$('#skip').addEventListener('click', () => scrollTo({ top: maxScroll(), behavior: 'instant' }));
$('#home').addEventListener('click', e => { e.preventDefault(); scrollTo({ top: 0, behavior: 'instant' }); });
const railBtns = [...document.querySelectorAll('#rail button')];
railBtns.forEach(b => b.addEventListener('click', () => scrollTo({ top: +b.dataset.p * maxScroll(), behavior: 'smooth' })));

/* ---------- renderer ---------- */
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: $('#gl'), antialias: false, powerPreference: 'high-performance' });
} catch (e) {
  // No WebGL: open the app straight away.
  document.body.classList.add('nogl');
  $('#loader').classList.add('done');
  $('#scroll').style.height = '0';
  Object.assign(os.style, { left: '0', top: '0', width: '100vw', height: '100vh', borderRadius: '0', opacity: '1', visibility: 'visible' });
  os.style.setProperty('--fs', '16px');
  os.classList.add('live');
  throw e;
}
const DPR = Math.min(devicePixelRatio, isTouch ? 1.5 : 1.75);
renderer.setPixelRatio(DPR);
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const BG = 0x17566a;
scene.background = new THREE.Color(BG);
scene.fog = new THREE.FogExp2(BG, 0.085);

const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.01, 60);

const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: isTouch ? 2 : 4 }));
composer.setPixelRatio(DPR);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.75, 0.5, 1.02);
composer.addPass(bloom);
composer.addPass(new OutputPass());

/* ---------- materials ---------- */
const rim = { value: 0.25 };
function rimMat(color, rough = 0.7, metal = 0.05) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
  m.onBeforeCompile = s => {
    s.uniforms.uRim = rim;
    s.uniforms.uRimC = { value: new THREE.Color(0x8fdde0) };
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uRim;\nuniform vec3 uRimC;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float fr = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.6);
        totalEmissiveRadiance += uRimC * fr * uRim;`);
  };
  return m;
}
const glowBasic = (hex, k = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k) });

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d');
  draw(x, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.userData = { c, x };
  return t;
}
const glowTex = canvasTex(128, 128, (x, w) => {
  const g = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.18, 'rgba(189,233,233,.8)');
  g.addColorStop(.45, 'rgba(143,221,224,.22)'); g.addColorStop(1, 'rgba(143,221,224,0)');
  x.fillStyle = g; x.fillRect(0, 0, w, w);
});

/* ---------- world: floor, dust, lights ---------- */
const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: 0x15424d, roughness: .82, metalness: .1 }));
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const pool = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, opacity: .07, blending: THREE.AdditiveBlending, depthWrite: false }));
pool.rotation.x = -Math.PI / 2; pool.position.set(0, .003, -.4); scene.add(pool);

const dust = (() => {
  const n = isTouch ? 500 : 1100, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = (Math.random() - .5) * 9; a[i * 3 + 1] = Math.random() * 4.5; a[i * 3 + 2] = (Math.random() - .5) * 9; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ size: .014, map: glowTex, color: 0xbbe0d5, transparent: true, opacity: .55, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(p); return p;
})();

scene.add(new THREE.HemisphereLight(0x739b9e, 0x08080a, .2));
const back = new THREE.DirectionalLight(0x7dadab, .75); back.position.set(-1.5, 2.5, 3.5); scene.add(back);
const fill = new THREE.DirectionalLight(0xfff0dc, .55); fill.position.set(1.6, 2.2, -2.6); fill.target.position.set(0, 1.2, -.2); scene.add(fill, fill.target);

/* ---------- back wall with a night window ---------- */
const wallM = new THREE.MeshStandardMaterial({ color: 0x143d47, roughness: .95 });
const wall = new THREE.Mesh(new THREE.PlaneGeometry(9, 5), wallM); wall.position.set(0, 2.5, 2.05); wall.rotation.y = Math.PI; wall.receiveShadow = true; scene.add(wall);
// the window shows the sky over Gaza right now: night, dawn, day or sunset
const gazaHour = () => { const d = new Date(), f = o => +new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Gaza', ...o }).format(d); try { return f({ hour: 'numeric', hourCycle: 'h23' }) + f({ minute: 'numeric' }) / 60; } catch { return d.getHours() + d.getMinutes() / 60; } };
const SKY_Q = new URLSearchParams(location.search).get('sky');
const phaseOf = h => ['night', 'dawn', 'day', 'dusk'].includes(SKY_Q) ? SKY_Q : h >= 5 && h < 7 ? 'dawn' : h >= 7 && h < 17 ? 'day' : h >= 17 && h < 19.5 ? 'dusk' : 'night';
const SKY = {
  night: { sky: ['#0c3742', '#1f5e6e'], sea: ['#114451', '#09313b'], stars: 160, orb: '#f4f1e6', orbR: 34, oy: .26, glow: 'rgba(232,245,228,', refl: '240,240,225', lights: 1, moon: 1, light: [0xabcbc0, 3] },
  dawn: { sky: ['#2b7082', '#f6d58a'], sea: ['#2a6776', '#114451'], stars: 25, orb: '#ffe7b0', orbR: 40, oy: .5, glow: 'rgba(255,220,150,', refl: '255,226,160', lights: .5, moon: 0, light: [0xffe0b0, 3.4] },
  day: { sky: ['#62a8ba', '#b5e3cd'], sea: ['#43899b', '#1d6173'], stars: 0, orb: '#fff8e0', orbR: 38, oy: .22, glow: 'rgba(255,250,225,', refl: '255,252,235', lights: 0, moon: 0, light: [0xfff1d6, 3.8], clouds: 1 },
  dusk: { sky: ['#134b59', '#f2b45a'], sea: ['#1f5664', '#0d3641'], stars: 40, orb: '#ffc46a', orbR: 44, oy: .52, glow: 'rgba(255,190,110,', refl: '255,200,120', lights: 1, moon: 0, light: [0xffcf90, 3.4] },
};
let skyPhase = phaseOf(gazaHour());
const winTex = canvasTex(1024, 600, () => {});
function drawWindow() {
  const { x } = winTex.userData, w = 1024, h = 600, P = SKY[skyPhase], R = mulberry(7);
  const sky = x.createLinearGradient(0, 0, 0, h * .62); sky.addColorStop(0, P.sky[0]); sky.addColorStop(1, P.sky[1]);
  x.fillStyle = sky; x.fillRect(0, 0, w, h * .62);
  for (let i = 0; i < P.stars; i++) { x.fillStyle = `rgba(255,255,255,${(.2 + R() * .7).toFixed(2)})`; x.fillRect(R() * w, R() * h * .5, 1.6, 1.6); }
  const mx = w * .7, my = h * P.oy;
  const glow = x.createRadialGradient(mx, my, 0, mx, my, P.orbR * 4.5); glow.addColorStop(0, P.glow + '.5)'); glow.addColorStop(1, P.glow + '0)');
  x.fillStyle = glow; x.fillRect(0, 0, w, h * .62);
  if (P.clouds) for (let i = 0; i < 6; i++) { const cx = R() * w, cy = h * (.12 + R() * .3), s = 30 + R() * 40; x.fillStyle = 'rgba(255,255,255,.55)'; x.beginPath(); x.ellipse(cx, cy, s * 2, s * .5, 0, 0, 7); x.ellipse(cx + s * .6, cy - s * .3, s, s * .5, 0, 0, 7); x.fill(); }
  x.fillStyle = P.orb; x.beginPath(); x.arc(mx, my, P.orbR, 0, 7); x.fill();
  if (P.moon) { x.fillStyle = 'rgba(0,0,0,.08)'; x.beginPath(); x.arc(mx - 9, my - 6, 8, 0, 7); x.arc(mx + 10, my + 9, 5, 0, 7); x.fill(); }
  const sea = x.createLinearGradient(0, h * .62, 0, h); sea.addColorStop(0, P.sea[0]); sea.addColorStop(1, P.sea[1]);
  x.fillStyle = sea; x.fillRect(0, h * .62, w, h * .38);
  for (let i = 0; i < 70; i++) { const y = h * .63 + i * 3.1, sp = 10 + i * 2.6; x.fillStyle = `rgba(${P.refl},${(.5 - i * .006).toFixed(3)})`; x.fillRect(mx - sp / 2 + Math.sin(i * 1.7) * sp * .4, y, sp * (.4 + R() * .6), 1.4); }
  for (let i = 0; i < 5 * P.lights; i++) { x.fillStyle = 'rgba(255,214,150,.9)'; x.fillRect(80 + i * 190 + R() * 60, h * .615, 3, 2); }
  winTex.needsUpdate = true;
  winTex.userData.onDraw?.(P);
}
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
drawWindow();
const winPane = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.05), new THREE.MeshBasicMaterial({ map: winTex, color: new THREE.Color(1.1, 1.1, 1.1) }));
winPane.position.set(-.35, 1.6, 2.04); winPane.rotation.y = Math.PI; scene.add(winPane);
{
  const fm = new THREE.MeshStandardMaterial({ color: 0xeee3c8, roughness: .7 });
  const bar = (w, h, x, y) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, .05), fm); m.position.set(x, y, 2.02); scene.add(m); };
  bar(1.9, .05, -.35, 2.135); bar(1.9, .05, -.35, 1.065); bar(.05, 1.12, -1.275, 1.6); bar(.05, 1.12, .575, 1.6); bar(.035, 1.05, -.35, 1.6);
  const sill = new THREE.Mesh(new THREE.BoxGeometry(2.0, .04, .16), fm); sill.position.set(-.35, 1.03, 1.96); scene.add(sill);
}
const moon = new THREE.SpotLight(0xabcbc0, 3, 6, .55, .8, 1.2); moon.position.set(.2, 2.1, 1.95); moon.target.position.set(0, .8, -.3); scene.add(moon, moon.target);
winTex.userData.onDraw = P => { moon.color.setHex(P.light[0]); moon.intensity = P.light[1]; }; drawWindow();

/* ---------- desk, chair, props ---------- */
const add = (geo, mat, x, y, z, parent = scene, shadow = true) => {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z);
  m.castShadow = shadow; m.receiveShadow = true; parent.add(m); return m;
};
// toy-style props: soft rounded shapes in clay colours
const RB = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 4, r);
const wood = rimMat(0x9a6638, .85), metalDark = rimMat(0xeee3c8, .65, .02), chairM = rimMat(0x16191b, .75);
const TOP = .7575;
add(RB(1.5, .05, .75, .022), wood, 0, .7325, -.8);
for (const [x, z] of [[-.7, -.47], [.7, -.47], [-.7, -1.13], [.7, -1.13]]) add(new THREE.CylinderGeometry(.028, .022, .72, 16), metalDark, x, .36, z);

// laptop
const laptop = new THREE.Group(); laptop.position.set(.02, TOP, -.62); scene.add(laptop);
const alu = rimMat(0xd8cfbb, .6, .05);
add(RB(.34, .018, .24, .008), alu, 0, .009, 0, laptop);
add(new THREE.PlaneGeometry(.3, .13), new THREE.MeshStandardMaterial({ color: 0x16191b, roughness: .9 }), 0, .0185, -.02, laptop).rotation.x = -Math.PI / 2;
const lid = new THREE.Group(); lid.position.set(0, .014, -.12); lid.rotation.x = -.26; laptop.add(lid);
add(RB(.34, .22, .012, .006), alu, 0, .11, 0, lid);
const CODE = [
  ['import', ' { spark } from "./idea";'], ['', ''], ['export default function', ' App() {'],
  ['  const', ' [live, setLive] = useState(false);'], ['  useEffect', '(() => {'], ['    thread', '.draw({ glow: true });'],
  ['  }, []);'], ['', ''], ['  return', ' ('], ['    <Phone', ' open={live}>'], ['      <Portfolio', ' />'], ['    </Phone>'], ['  );'], ['}', ''],
];
const lapTex = canvasTex(512, 330, () => {});
let typed = 0;
function drawLaptop() {
  const { x } = lapTex.userData, w = 512, h = 330;
  x.fillStyle = '#14404b'; x.fillRect(0, 0, w, h);
  x.fillStyle = '#1a4b57'; x.fillRect(0, 0, w, 26); x.fillRect(0, 26, 46, h);
  ['#ff5f57', '#febc2e', '#00afbc'].forEach((c, i) => { x.fillStyle = c; x.beginPath(); x.arc(16 + i * 16, 13, 4.5, 0, 7); x.fill(); });
  x.font = '15px ui-monospace, Menlo, monospace';
  let left = typed;
  CODE.forEach((ln, i) => {
    const y = 52 + i * 20;
    x.fillStyle = '#3c5153'; x.fillText(String(i + 1).padStart(2, ' '), 14, y);
    const a = ln[0].slice(0, Math.max(0, left)); left -= ln[0].length;
    const b = (ln[1] || '').slice(0, Math.max(0, left)); left -= (ln[1] || '').length;
    x.fillStyle = '#f2c14e'; x.fillText(a, 58, y);
    x.fillStyle = '#b3dede'; x.fillText(b, 58 + x.measureText(a).width, y);
  });
  lapTex.needsUpdate = true;
}
const lapScreen = add(new THREE.PlaneGeometry(.322, .202), new THREE.MeshBasicMaterial({ map: lapTex, color: new THREE.Color(.92, .92, .92) }), 0, .11, .0065, lid, false);
add(new THREE.CircleGeometry(.014, 24), glowBasic(0x8fdde0, 2.2), 0, .12, -.0066, lid, false).rotation.y = Math.PI;
const screenLight = new THREE.PointLight(0xa3cbc4, .7, 1.8, 2); screenLight.position.set(.02, .95, -.5); scene.add(screenLight);

// desk lamp
const lampG = new THREE.Group(); lampG.position.set(-.56, TOP, -1.0); scene.add(lampG);
add(new THREE.CylinderGeometry(.075, .085, .02, 32), metalDark, 0, .01, 0, lampG);
const seg = (m, a, b) => {
  const d = new THREE.Vector3().subVectors(b, a);
  m.position.copy(a).addScaledVector(d, .5);
  m.quaternion.setFromUnitVectors(UP, d.clone().normalize());
  m.scale.set(1, d.length(), 1);
};
const armA = add(new THREE.CylinderGeometry(.016, .016, 1, 12), metalDark, 0, 0, 0, lampG);
const armB = add(new THREE.CylinderGeometry(.016, .016, 1, 12), metalDark, 0, 0, 0, lampG);
const jA = V(0, .02, 0), jB = V(.06, .42, .08), jC = V(.25, .47, .24);
seg(armA, jA, jB); seg(armB, jB, jC);
add(new THREE.SphereGeometry(.026, 16, 12), metalDark, jB.x, jB.y, jB.z, lampG);
const shade = add(new THREE.ConeGeometry(.07, .11, 32, 1, true), rimMat(0xf2c14e, .55, .05), jC.x, jC.y, jC.z, lampG);
shade.material.side = THREE.DoubleSide;
const lampAim = V(.42, 0, .42);
shade.quaternion.setFromUnitVectors(UP, jC.clone().sub(lampAim).normalize());
const bulb = add(new THREE.SphereGeometry(.026, 16, 12), glowBasic(0xffe2c2, 3), 0, 0, 0, lampG, false);
bulb.position.copy(jC).addScaledVector(lampAim.clone().sub(jC).normalize(), .03);
const lamp = new THREE.SpotLight(0xffd9b5, 4.2, 5, .8, .65, 1.6);
lamp.position.copy(bulb.position); lampG.add(lamp);
lamp.target.position.copy(lampAim); lampG.add(lamp.target);
lamp.castShadow = true; lamp.shadow.mapSize.set(isTouch ? 512 : 1024, isTouch ? 512 : 1024); lamp.shadow.bias = -.0004; lamp.shadow.normalBias = .02;
lamp.shadow.camera.near = .05; lamp.shadow.camera.far = 4;

// headphones
{
  const hp = new THREE.Group(); hp.position.set(-.12, TOP, -1.0); hp.rotation.y = .5; scene.add(hp);
  const hm = rimMat(0xe0775a, .6, .02);
  const band = new THREE.Mesh(new THREE.TorusGeometry(.075, .009, 8, 28, Math.PI), hm); band.rotation.x = -Math.PI / 2; band.position.y = .012; band.castShadow = true; hp.add(band);
  for (const sx of [-1, 1]) { const cup = new THREE.Mesh(new THREE.CylinderGeometry(.034, .034, .028, 24), hm); cup.position.set(sx * .075, .014, 0); cup.castShadow = true; hp.add(cup);
    const pad = new THREE.Mesh(new THREE.CircleGeometry(.024, 20), glowBasic(0x8fdde0, 1.2)); pad.rotation.x = -Math.PI / 2; pad.position.set(sx * .075, .0285, 0); hp.add(pad); }
}
// mug, books, plant
add(new THREE.CylinderGeometry(.042, .038, .095, 28), rimMat(0x2a8a99, .55), .42, TOP + .0475, -.56);
add(new THREE.TorusGeometry(.024, .007, 8, 16, Math.PI), rimMat(0x2a8a99, .55), .466, TOP + .05, -.56).rotation.z = -Math.PI / 2;
add(RB(.24, .036, .17, .01), rimMat(0xf2c14e, .7), -.44, TOP + .0175, -.6).rotation.y = .2;
add(RB(.22, .032, .16, .01), rimMat(0xe0775a, .7), -.44, TOP + .05, -.6).rotation.y = .05;
add(new THREE.CylinderGeometry(.068, .052, .11, 28), rimMat(0xd9825b, .8), .6, TOP + .055, -1.0);
const leafM = rimMat(0x5fb98a, .6);
for (let i = 0; i < 8; i++) {
  const g = new THREE.Group(); g.position.set(.6, TOP + .1, -1.0); g.rotation.y = i * 2.4; scene.add(g);
  const l = add(new THREE.SphereGeometry(.05, 12, 8), leafM, .03, .07 + (i % 3) * .015, 0, g);
  l.scale.set(.32, 1.5, .1); l.rotation.z = -.45 - (i % 3) * .2;
}

// chair
const chair = new THREE.Group(); scene.add(chair);
add(RB(.5, .08, .48, .035), chairM, 0, .44, .09, chair);
add(RB(.46, .52, .06, .028), chairM, 0, .8, .35, chair).rotation.x = .12;
add(new THREE.CylinderGeometry(.025, .025, .3, 12), metalDark, 0, .26, .09, chair);
for (let i = 0; i < 5; i++) {
  const a = i / 5 * Math.PI * 2;
  const leg = add(RB(.034, .03, .27, .012), metalDark, Math.sin(a) * .13, .07, .09 + Math.cos(a) * .13, chair);
  leg.rotation.y = a;
  add(new THREE.SphereGeometry(.03, 14, 10), chairM, Math.sin(a) * .26, .026, .09 + Math.cos(a) * .26, chair);
}

/* ---------- the character (keypoint puppet) ---------- */
const SKIN = '#ad7a62';
const faceTex = canvasTex(512, 512, (x, w, h) => { x.fillStyle = SKIN; x.fillRect(0, 0, w, h); });
if (DATA.face) {
  const img = new Image();
  img.onload = () => {
    const w = 512, t = document.createElement('canvas'); t.width = t.height = w;
    const tx = t.getContext('2d');
    tx.drawImage(img, 0, 0, w, w);
    tx.globalCompositeOperation = 'destination-in';
    tx.translate(w * .5, w * .43); tx.scale(w * .37, w * .47);
    const g = tx.createRadialGradient(0, 0, .5, 0, 0, 1);
    g.addColorStop(0, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)');
    tx.fillStyle = g; tx.beginPath(); tx.arc(0, 0, 1, 0, 7); tx.fill();
    faceTex.userData.x.drawImage(t, 0, 0); faceTex.needsUpdate = true;
  };
  img.src = DATA.face;
}
const char = new THREE.Group(); scene.add(char);
const CM = { hood: rimMat(0x8597a8, .9), pants: rimMat(0x2b3a55, .88), skin: rimMat(0xad7a62, .62), hair: rimMat(0x6f757e, .8), brim: rimMat(0x23262d, .7), beard: rimMat(0x3a2c24, 1), hand: rimMat(0x9a6a52, .66), shoe: rimMat(0xe8e6e0, .55) };
const part = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; char.add(m); return m; };
const cyl = (r1, r2, mat) => part(new THREE.CylinderGeometry(r1, r2, 1, 14), mat);
const ball = (r, mat) => part(new THREE.SphereGeometry(r, 20, 14), mat);

const torso = part(new THREE.CapsuleGeometry(.13, .3, 8, 18), CM.hood);
const hood = ball(.1, CM.hood); hood.visible = false;
const pelvisM = ball(.13, CM.pants);
const neck = cyl(.042, .046, CM.skin);
const collar = part(new THREE.TorusGeometry(.058, .013, 8, 28), CM.hood);
const head = new THREE.Group(); char.add(head);
{
  const hg = new THREE.SphereGeometry(.1, 56, 40);
  const pa = hg.attributes.position, ua = hg.attributes.uv;
  const FW = .227, FH = .161, FT = .046;
  for (let i = 0; i < pa.count; i++) {
    let x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i);
    if (y < 0) { const k = 1 - .17 * Math.min(1, -y / .1); x *= k; z *= z > 0 ? 1 + .04 * (-y / .1) : k; }
    if (z > 0) z += .012 * Math.exp(-((x / .016) ** 2 + ((y + .008) / .022) ** 2));
    if (z > 0) z -= .004 * Math.exp(-(((Math.abs(x) - .033) / .014) ** 2 + ((y - .014) / .01) ** 2));
    pa.setXYZ(i, x, y, z);
    if (z > .012) ua.setXY(i, x / FW + .5, (y - (FT - FH)) / FH); else ua.setXY(i, x >= 0 ? .985 : .015, .5);
  }
  hg.computeVertexNormals();
  const faceMat = rimMat(0xffffff, .6); faceMat.map = faceTex;
  const s = new THREE.Mesh(hg, faceMat); s.scale.set(.9, 1.08, .98); s.castShadow = true; head.add(s);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(.108, 28, 16, 0, Math.PI * 2, 0, Math.PI * .5), CM.hair);
  cap.scale.set(.93, 1.0, 1.02); cap.rotation.x = -.18; cap.position.set(0, .018, -.004); cap.castShadow = true; head.add(cap);
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(.088, .088, .007, 28, 1, false, -Math.PI / 2, Math.PI), CM.brim);
  brim.scale.set(.95, 1, 1.05); brim.position.set(0, .03, .03); brim.rotation.x = .2; brim.castShadow = true; head.add(brim);
  const band = new THREE.Mesh(new THREE.TorusGeometry(.099, .005, 6, 40), CM.brim); band.rotation.x = Math.PI / 2 - .18; band.position.set(0, .022, -.004); band.scale.set(.93, 1.02, 1); head.add(band);
  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(.02, 10, 8), CM.skin); ear.position.set(sx * .09, -.005, -.005); head.add(ear);
  }
}
const limbs = {};
for (const s of ['L', 'R']) {
  limbs['sh' + s] = ball(.052, CM.hood);
  limbs['up' + s] = cyl(.038, .043, CM.skin);
  limbs['sl' + s] = cyl(.052, .056, CM.hood);
  limbs['el' + s] = ball(.038, CM.skin);
  limbs['fo' + s] = cyl(.031, .037, CM.skin);
  limbs['ha' + s] = ball(.037, CM.hand);
  limbs['th' + s] = cyl(.062, .072, CM.pants);
  limbs['kn' + s] = ball(.062, CM.pants);
  limbs['sn' + s] = cyl(.048, .06, CM.pants);
  limbs['ft' + s] = part(new THREE.CapsuleGeometry(.042, .13, 6, 12), CM.shoe);
}

// key positions
const P = V(.1, .985, -.42);            // phone in hand
const HEADP = V(0, 1.2, -.04);           // head while looking at phone
const PN = HEADP.clone().sub(P).normalize();
const PUP = UP.clone().addScaledVector(PN, -PN.y).normalize();
const PX = new THREE.Vector3().crossVectors(PUP, PN);

const POSES = {
  type: { pelvis: V(0, .53, .07), chest: V(0, .98, -.1), head: V(0, 1.2, -.15), look: V(.02, .9, -.8),
    hand: [V(-.09, .79, -.565), V(.11, .79, -.565)], pole: [V(-1, -.7, .5), V(1, -.7, .5)], curl: [V(.42, .2, 0), V(.42, .2, 0)] },
  think: { pelvis: V(0, .53, .07), chest: V(0, 1.0, .07), head: V(0, 1.24, .12), look: V(0, 2.5, -.3),
    hand: [V(-.1, 1.27, .21), V(.1, 1.27, .21)], pole: [V(-1, .25, -.4), V(1, .25, -.4)], curl: [V(.55, .35, 0), V(.55, .35, 0)] },
  phone: { pelvis: V(0, .53, .07), chest: V(0, .98, -.02), head: HEADP.clone(), look: P.clone(),
    hand: [P.clone().addScaledVector(PX, -.034).addScaledVector(PUP, -.108).addScaledVector(PN, -.022),
           P.clone().addScaledVector(PX, .034).addScaledVector(PUP, -.108).addScaledVector(PN, -.022)],
    pole: [V(-.8, -1, .3), V(.8, -1, .3)], curl: [V(.9, .1, 0), V(.9, .1, 0)] },
};
const mixPose = (a, b, t) => {
  const o = {};
  for (const k in a) o[k] = Array.isArray(a[k]) ? a[k].map((v, i) => v.clone().lerp(b[k][i], t)) : a[k].clone().lerp(b[k], t);
  return o;
};
const KNEE = [V(-.11, .52, -.37), V(.11, .52, -.37)], FOOT = [V(-.13, .055, -.43), V(.13, .055, -.43)];
const UPPER = .28, FORE = .27;
function ik(S, H, pole, out) {
  const d = new THREE.Vector3().subVectors(H, S);
  const L = Math.min(d.length(), (UPPER + FORE) * .999);
  d.normalize();
  const x = (UPPER * UPPER - FORE * FORE + L * L) / (2 * L);
  const h = Math.sqrt(Math.max(UPPER * UPPER - x * x, 0));
  const pp = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
  out.copy(S).addScaledVector(d, x).addScaledVector(pp, h);
  return S.clone().addScaledVector(d, L);
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
function applyPose(q, t, typing) {
  const breathe = Math.sin(t * 1.7) * .004;
  const chest = q.chest.clone(); chest.y += breathe;
  seg(torso, q.pelvis, chest); torso.scale.x = 1.22; torso.scale.z = .82; torso.scale.y = q.pelvis.distanceTo(chest) / .46;
  hood.position.copy(chest).add(V(0, .02, .085)); hood.scale.set(1.35, .62, .9);
  pelvisM.position.copy(q.pelvis); pelvisM.scale.set(1.28, .72, 1.05);
  _a.copy(chest).add(V(0, .03, 0)); _b.copy(q.head).add(V(0, -.07, 0)); seg(neck, _a, _b);
  collar.position.copy(chest).add(V(0, .04, 0)); collar.quaternion.copy(neck.quaternion); collar.rotateX(Math.PI / 2);
  head.position.copy(q.head); head.lookAt(q.look);
  KP.pelvis.copy(q.pelvis); KP.chest.copy(chest); KP.head.copy(q.head); KP.look.copy(q.look);
  ['L', 'R'].forEach((s, i) => {
    const sx = i ? 1 : -1;
    const sh = chest.clone().add(V(sx * .18, -.02, 0));
    const tgt = q.hand[i].clone();
    if (typing > 0) { tgt.y += typing * Math.max(0, Math.sin(t * 19 + i * 2.1)) * .012; tgt.x += typing * Math.sin(t * 3.1 + i) * .012; }
    const el = new THREE.Vector3();
    const hand = ik(sh, tgt, q.pole[i], el);
    limbs['sh' + s].position.copy(sh);
    seg(limbs['up' + s], sh, el); limbs['el' + s].position.copy(el);
    KP.sh[i].copy(sh); KP.el[i].copy(el); KP.hand[i].copy(hand); KP.curl[i].copy(q.curl[i]);
    seg(limbs['sl' + s], sh, sh.clone().lerp(el, .48));
    seg(limbs['fo' + s], el, hand); limbs['ha' + s].position.copy(hand);
    limbs['ha' + s].scale.set(.85, 1, 1.25); limbs['ha' + s].lookAt(el);
    const hip = q.pelvis.clone().add(V(sx * .1, -.02, 0));
    seg(limbs['th' + s], hip, KNEE[i]); limbs['kn' + s].position.copy(KNEE[i]);
    KP.hip[i].copy(hip);
    seg(limbs['sn' + s], KNEE[i], FOOT[i]);
    const f = limbs['ft' + s]; f.position.copy(FOOT[i]).add(V(0, -.012, -.045)); f.rotation.set(Math.PI / 2, 0, 0);
  });
  driveRig(t, typing);
}

/* ---------- the Blender character: a skinned GLB driven by the same keypoints ---------- */
const KP = { curl: [V(), V()], pelvis: V(), chest: V(), head: V(), look: V(), sh: [V(), V()], el: [V(), V()], hand: [V(), V()], hip: [V(), V()] };
const FACE = { hi: 0 };
const RIG = { ready: false, bones: {}, rest: {}, order: [] };
const BONES = ['hips', 'spine', 'neck', 'head', 'shoulder.L', 'upper_arm.L', 'forearm.L', 'hand.L', 'shoulder.R', 'upper_arm.R',
  'forearm.R', 'hand.R', 'thigh.L', 'shin.L', 'foot.L', 'thigh.R', 'shin.R', 'foot.R', 'eye.L', 'eye.R', 'lid.L', 'lid.R'];
const FINGERS = ['f0', 'f1', 'f2', 'f3', 'th'];
for (const s of ['L', 'R']) for (const f of FINGERS) BONES.push(f + 'a.' + s, f + 'b.' + s);
const LEAF_DIR = { head: V(0, 1, 0), 'eye.L': V(0, 0, -1), 'eye.R': V(0, 0, -1), 'lid.L': V(0, 0, -1), 'lid.R': V(0, 0, -1), 'foot.L': V(0, -.04, -.15).normalize(), 'foot.R': V(0, -.04, -.15).normalize() };
// the page's security policy blocks fetch() of data: URIs, so the embedded buffer is decoded here and handed to
// GLTFLoader as an in-memory GLB; textures then go through <img src=blob:>, which the policy allows
async function loadFadel() {
  const res = await fetch('models/fadel.json?v=21'); if (!res.ok) throw new Error('model ' + res.status);
  const gj = await res.json(), uri = gj.buffers[0].uri, b64 = uri.slice(uri.indexOf(',') + 1);
  const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  gj.buffers = [{ byteLength: bin.byteLength }];
  const js = new TextEncoder().encode(JSON.stringify(gj)), jl = (js.length + 3) & ~3, bl = (bin.length + 3) & ~3;
  const glb = new Uint8Array(12 + 8 + jl + 8 + bl), dv = new DataView(glb.buffer);
  dv.setUint32(0, 0x46546C67, true); dv.setUint32(4, 2, true); dv.setUint32(8, glb.length, true);
  dv.setUint32(12, jl, true); dv.setUint32(16, 0x4E4F534A, true); glb.fill(0x20, 20, 20 + jl); glb.set(js, 20);
  dv.setUint32(20 + jl, bl, true); dv.setUint32(24 + jl, 0x004E4942, true); glb.set(bin, 28 + jl);
  const cib = self.createImageBitmap;
  try { self.createImageBitmap = undefined; } catch {}
  return new Promise((ok, no) => { try { new GLTFLoader().parse(glb.buffer, '', ok, no); } finally { try { self.createImageBitmap = cib; } catch {} } });
}
loadFadel().then(g => {
  const root = g.scene;
  root.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true; o.frustumCulled = false;
    const src = o.material, m = rimMat(src.color, src.roughness, 0);
    if (src.map) { m.map = src.map; m.map.colorSpace = THREE.SRGBColorSpace; m.color.set(0xffffff); }
    if (o.geometry.attributes.color) { m.vertexColors = true; m.color.set(0xffffff); }
    o.material = m;
  });
  char.add(root); root.updateMatrixWorld(true);
  const find = n => root.getObjectByName(n) || root.getObjectByName(n.replace('.', ''));
  for (const n of BONES) RIG.bones[n] = find(n);
  if (BONES.some(n => !RIG.bones[n])) { console.warn('rig: missing bones'); root.removeFromParent(); return; }
  for (const n of BONES) {
    const b = RIG.bones[n], wp = b.getWorldPosition(V()), wq = b.getWorldQuaternion(new THREE.Quaternion());
    const child = BONES.map(c => RIG.bones[c]).find(c => c.parent === b && !/shoulder|thigh|eye|lid/.test(c.name));
    let dir;
    if (child) dir = child.getWorldPosition(V()).sub(wp).normalize();
    else if (LEAF_DIR[n]) dir = LEAF_DIR[n].clone();
    else dir = wp.clone().sub(b.parent.getWorldPosition(V())).normalize();   // hands: continue the forearm
    RIG.rest[n] = { wp, wq, dir, pq: b.parent.getWorldQuaternion(new THREE.Quaternion()) };
    if (/^(f\d|th)[ab]\./.test(n)) {       // curl axis: turns the finger toward the palm (palms face the body at rest)
      const palm = n.endsWith('L') ? V(.77, -.64, 0) : V(-.77, -.64, 0);
      RIG.rest[n].axis = new THREE.Vector3().crossVectors(dir, palm.normalize()).normalize();
    }
  }
  RIG.root = root; RIG.rootRest = root.position.clone(); RIG.ready = true;
  RIG.headMesh = root.getObjectByName('fadel_head');
  RIG.faces = []; root.traverse(o => { if (o.morphTargetInfluences && o.morphTargetDictionary) RIG.faces.push(o); });
  for (const o of [...char.children]) if (o !== root) o.visible = false;
}).catch(e => console.warn('rig: load failed', e));

const _hw = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _wq = {};
function aimWorld(n, want) {                     // world rotation that turns the rest direction to `want`
  const r = RIG.rest[n];
  return _q.setFromUnitVectors(r.dir, want.clone().normalize()).clone().multiply(r.wq);
}
function setWorld(n, wq) {
  const b = RIG.bones[n], pq = _wq[b.parent.name] || RIG.rest[n].pq;
  _wq[b.name] = wq;
  b.quaternion.copy(_q2.copy(pq).invert().multiply(wq));
}
function basisQ(fwd, up) {                       // rotation whose -Z is fwd and +Y is up
  const z = fwd.clone().negate().normalize(), x = new THREE.Vector3().crossVectors(up, z).normalize(), y = new THREE.Vector3().crossVectors(z, x);
  return new THREE.Quaternion().setFromRotationMatrix(_m.makeBasis(x, y, z));
}
function driveRig(t, typing) {
  if (!RIG.ready) return;
  for (const k in _wq) delete _wq[k];
  RIG.root.position.copy(RIG.rootRest).add(KP.pelvis).sub(RIG.rest.hips.wp);
  const torsoDir = KP.chest.clone().sub(KP.pelvis);
  setWorld('hips', aimWorld('hips', torsoDir.clone().normalize().lerp(UP, .35)));
  setWorld('spine', aimWorld('spine', torsoDir.clone().add(V(Math.sin(t * .5) * .012, 0, 0))));
  const fwd = KP.look.clone().sub(KP.head).normalize();
  fwd.x += Math.sin(t * .7) * .035 + Math.sin(t * 1.9) * .01; fwd.y += Math.sin(t * 1.1) * .02; fwd.normalize();   // idle life
  if (fwd.y > .6) { const h = Math.hypot(fwd.x, fwd.z) || 1; if (h < .1) fwd.set(0, 0, -.1); const k = .8 / Math.hypot(fwd.x, fwd.z); fwd.set(fwd.x * k, .6, fwd.z * k); }   // a neck only bends so far back
  const up = KP.head.clone().sub(KP.chest).normalize(); up.addScaledVector(fwd, -up.dot(fwd)).normalize();
  const neckTop = KP.head.clone().addScaledVector(up, -.11);
  setWorld('neck', aimWorld('neck', neckTop.sub(KP.chest).normalize().lerp(torsoDir.clone().normalize(), .5)));
  setWorld('head', basisQ(fwd, up).multiply(basisQ(V(0, 0, -1), UP).invert()).multiply(RIG.rest.head.wq));
  // eyes follow the look target; the upper lids blink, droop a little while typing and open wide at the spark
  const hd = _wq[RIG.bones.head.name].clone().multiply(RIG.rest.head.wq.clone().invert());
  const hfwd = V(0, 0, -1).applyQuaternion(hd), hright = V(1, 0, 0).applyQuaternion(hd);
  let gaze = KP.look.clone().sub(KP.head).normalize();
  const ga = hfwd.angleTo(gaze); if (ga > .42) gaze = hfwd.clone().lerp(gaze, .42 / ga).normalize();
  const bt = (t + 1.3) % 3.9, bt2 = (t + 1.3) % 11.7;
  const blink = Math.max(bt < .17 ? Math.sin(bt / .17 * Math.PI) : 0, bt2 > 3.95 && bt2 < 4.12 ? Math.sin((bt2 - 3.95) / .17 * Math.PI) : 0);
  const wide = ss(.1, .16, ps) * (1 - ss(.3, .4, ps));
  // expressions: a light smile, a big one when he waves or holds the finished app, surprise when the idea lights up
  const smile = clamp(.2 + .8 * FACE.hi + .55 * ss(.6, .68, ps)) * (1 - wide);
  for (const f of RIG.faces) for (const [k, v] of [['smile', smile], ['wow', wide]]) { const i = f.morphTargetDictionary[k]; if (i !== undefined) f.morphTargetInfluences[i] = v; }
  const lidA = .32 * wide - .12 * typing - 1.0 * blink * (1 - wide * .7);
  ['L', 'R'].forEach(s => {
    setWorld('eye.' + s, _q.setFromUnitVectors(hfwd, gaze).clone().multiply(hd).multiply(RIG.rest['eye.' + s].wq));
    setWorld('lid.' + s, new THREE.Quaternion().setFromAxisAngle(hright, lidA).multiply(hd).multiply(RIG.rest['lid.' + s].wq));
  });
  if (RIG.headMesh) {             // first-person shots: hide the head and cap so the camera never sits inside them
    RIG.bones.head.updateWorldMatrix(true, false);
    RIG.headMesh.visible = camera.position.distanceTo(RIG.bones.head.getWorldPosition(_hw)) > .62;
  }
  ['L', 'R'].forEach((s, i) => {
    const fore = KP.hand[i].clone().sub(KP.el[i]);
    setWorld('shoulder.' + s, aimWorld('shoulder.' + s, KP.sh[i].clone().sub(KP.chest)));
    setWorld('upper_arm.' + s, aimWorld('upper_arm.' + s, KP.el[i].clone().sub(KP.sh[i])));
    setWorld('forearm.' + s, aimWorld('forearm.' + s, fore));
    const wrist = fore.normalize().add(V(0, -.25 - .2 * typing, 0));       // relaxed wrists, a little lower while typing
    setWorld('hand.' + s, aimWorld('hand.' + s, wrist));
    setWorld('thigh.' + s, aimWorld('thigh.' + s, KNEE[i].clone().sub(KP.hip[i])));
    setWorld('shin.' + s, aimWorld('shin.' + s, FOOT[i].clone().sub(KNEE[i])));
    setWorld('foot.' + s, aimWorld('foot.' + s, V(0, -.04, -.15)));
    // fingers: curl from the pose (open to wave, gripping the phone), with little key taps while typing
    const hdel = _wq[RIG.bones['hand.' + s].name].clone().multiply(RIG.rest['hand.' + s].wq.clone().invert());
    FINGERS.forEach((f, j) => {
      const th = f === 'th';
      let c = th ? KP.curl[i].y : KP.curl[i].x;
      if (!th && typing > 0) c += typing * .32 * Math.max(0, Math.sin(t * 16 + j * 1.9 + i * 2.6)) ** 3;
      if (!th) c += Math.sin(t * .9 + j * .7 + i) * .02;            // never quite still
      const a1 = c * (th ? .55 : 1.2), a2 = c * (th ? .7 : 1.3);
      [['a', a1], ['b', a1 + a2]].forEach(([seg, ang]) => {
        const n = f + seg + '.' + s, r = RIG.rest[n];
        setWorld(n, new THREE.Quaternion().setFromAxisAngle(r.axis.clone().applyQuaternion(hdel), ang).multiply(hdel).multiply(r.wq));
      });
    });
  });
}

/* ---------- the phone ---------- */
function rrShape(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
const PW = .074, PHh = .155, SW = .068, SH = .149, SR = .0095;
const phone = new THREE.Group(); scene.add(phone);
phone.position.copy(P);
phone.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(PX, PUP, PN));
const phoneMat = rimMat(0x1f5460, .3, .75); phoneMat.transparent = true;
const pbody = new THREE.Mesh(new THREE.ExtrudeGeometry(rrShape(PW, PHh, .012), { depth: .007, bevelEnabled: true, bevelThickness: .0012, bevelSize: .0012, bevelSegments: 3, curveSegments: 10 }), phoneMat);
pbody.position.z = -.0082; pbody.castShadow = true; phone.add(pbody);
const scrGeo = new THREE.ShapeGeometry(rrShape(SW, SH, SR), 10);
{ const p = scrGeo.attributes.position, uv = scrGeo.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + SW / 2) / SW, (p.getY(i) + SH / 2) / SH); }
const phoneTex = canvasTex(540, 1184, () => {});
const scrMat = new THREE.MeshBasicMaterial({ map: phoneTex, transparent: true, opacity: 0 });
const screen = new THREE.Mesh(scrGeo, scrMat); screen.position.z = .0016; phone.add(screen);
const plogo = new THREE.Mesh(new THREE.CircleGeometry(.009, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xf2c14e).multiplyScalar(3), transparent: true, opacity: 0 }));
plogo.position.z = -.0098; plogo.rotation.y = Math.PI; phone.add(plogo);
const phoneLight = new THREE.PointLight(0xc1e2d7, 0, .8, 2); phoneLight.position.copy(P).addScaledVector(PN, .16); scene.add(phoneLight);

// draw the phone home screen (mirrors the HTML app)
const tileImgs = {};
const TONES = { 't-pink': ['#f8d983', '#f2c14e', '#2a1d05'], 't-ice': ['#f6efdc', '#8fdde0', '#003b4a'], 't-white': ['#ffffff', '#e1eae0', '#184753'], 't-dark': ['#2c6473', '#1f5664', '#8fdde0'], 't-glass': ['#346c7a', '#2b616f', '#fff'] };
let avatarImg = null;
function loadTiles() {
  if (DATA.photo) { const im = new Image(); im.onload = () => { avatarImg = im; drawPhone(); }; im.src = DATA.photo; }
  return Promise.all([...APPS, ...DOCK].map(a => new Promise(res => {
    const [c1, c2, fg] = TONES[a.tone];
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><rect width="100" height="100" rx="27" fill="url(#g)"/><g transform="translate(26 26) scale(2)" fill="none" stroke="${fg}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[a.id]}</g></svg>`;
    const img = new Image();
    img.onload = () => { tileImgs[a.id] = img; res(); };
    img.onerror = res;
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  })));
}
function wrap(x, text, maxW) {
  const out = []; let line = '';
  for (const w of text.split(' ')) { const t = line ? line + ' ' + w : w; if (x.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t; }
  out.push(line); return out;
}
function drawPhone() {
  const { x } = phoneTex.userData, w = 540, h = 1184, f = w * .042;
  x.fillStyle = '#17566a'; x.fillRect(0, 0, w, h);
  const blob = (cx, cy, rx, col) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, rx); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); };
  blob(w * .85, h * .08, w * .6, 'rgba(143,221,224,.38)');
  blob(w * .1, h * .92, w * .55, 'rgba(242,193,78,.30)');
  const d = new Date(), time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M$/i, '');
  x.fillStyle = '#f3ecda'; x.font = `600 ${f * .9}px Outfit, sans-serif`; x.textBaseline = 'middle';
  x.fillText(time, f * 1.5, f * 1.75);
  x.fillStyle = '#000'; x.beginPath(); x.roundRect(w / 2 - f * 5, f * 1.1, f * 10, f * 1.35, f * .7); x.fill();
  x.fillStyle = '#01a9d3'; x.beginPath(); x.arc(w / 2 - f * 3.9, f * 1.77, f * .28, 0, 7); x.fill();
  x.fillStyle = '#e2e6df'; x.font = `500 ${f * .72}px "DM Sans", sans-serif`; x.fillText('Available for work', w / 2 - f * 3.3, f * 1.8);
  x.textAlign = 'center'; x.fillStyle = '#f3ecda';
  x.font = `700 ${f * 4.2}px Outfit, sans-serif`; x.fillText(time, w / 2, f * 5.7);
  x.font = `400 ${f * .9}px "DM Sans", sans-serif`; x.fillStyle = '#abc6c6';
  x.fillText(d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' }), w / 2, f * 8.2);
  x.textAlign = 'left';
  const cy = f * 9.6, cw = w - f * 2.3, cx = f * 1.15;
  x.font = `700 ${f * 1.45}px Outfit, sans-serif`;
  const lines = wrap(x, DATA.tagline, cw - f * 2.4 - (avatarImg ? f * 3.8 : 0));
  const ch = f * (4.6 + lines.length * 1.57);
  x.fillStyle = 'rgba(255,255,255,.08)'; x.strokeStyle = 'rgba(255,255,255,.12)'; x.lineWidth = 1.5;
  x.beginPath(); x.roundRect(cx, cy, cw, ch, f * 1.4); x.fill(); x.stroke();
  if (avatarImg) { const r = f * 1.6, ax = cx + cw - f * 1.2 - r, ay = cy + f * 1.1 + r; x.save(); x.beginPath(); x.arc(ax, ay, r, 0, 7); x.clip(); x.drawImage(avatarImg, ax - r, ay - r, r * 2, r * 2); x.restore(); x.strokeStyle = '#8fdde0'; x.lineWidth = 3; x.beginPath(); x.arc(ax, ay, r + 2, 0, 7); x.stroke(); }
  x.fillStyle = '#8fdde0'; x.font = `500 ${f * .85}px Outfit, sans-serif`; x.fillText("Hi, I'm " + DATA.short, cx + f * 1.2, cy + f * 1.7);
  x.fillStyle = '#f3ecda'; x.font = `400 ${f * 1.8}px "Bebas Neue", Outfit, sans-serif`;
  lines.forEach((l, i) => x.fillText(l, cx + f * 1.2, cy + f * (3.3 + i * 1.57)));
  x.fillStyle = '#abc6c6'; x.font = `400 ${f * .85}px "DM Sans", sans-serif`; x.fillText(DATA.role, cx + f * 1.2, cy + f * (3.6 + lines.length * 1.57));
  const iy = cy + ch + f * 1.4, cell = (w - f * 2.7) / 4, sz = f * 3.9;
  APPS.forEach((a, i) => {
    const ix = f * 1.35 + cell * i + cell / 2 - sz / 2;
    if (tileImgs[a.id]) x.drawImage(tileImgs[a.id], ix, iy, sz, sz);
    x.fillStyle = '#ece8dc'; x.textAlign = 'center'; x.font = `400 ${f * .74}px "DM Sans", sans-serif`;
    x.fillText(a.label, ix + sz / 2, iy + sz + f * .95); x.textAlign = 'left';
  });
  const dh = sz + f * 1.5, dy = h - f * .9 - dh;
  x.fillStyle = 'rgba(255,255,255,.1)'; x.beginPath(); x.roundRect(f * .8, dy, w - f * 1.6, dh, f * 1.8); x.fill();
  const dcell = (w - f * 3) / DOCK.length;
  DOCK.forEach((a, i) => { if (tileImgs[a.id]) x.drawImage(tileImgs[a.id], f * 1.5 + dcell * i + dcell / 2 - sz / 2, dy + f * .75, sz, sz); });
  phoneTex.needsUpdate = true;
}

/* ---------- the thread of light ---------- */
const B = V(-1.25, 2.0, -.5), Bn = V(.45, -.05, -1).normalize();
const BX = new THREE.Vector3().crossVectors(UP, Bn).normalize(), BY = new THREE.Vector3().crossVectors(Bn, BX);
const SPARK = V(0, 1.56, .11);
function loop(c, ax, ay, hw, hh, a0, turns, n, dir = 1) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + dir * (i / n) * turns * Math.PI * 2, cs = Math.cos(a), sn = Math.sin(a), k = .25;
    pts.push(c.clone().addScaledVector(ax, hw * Math.sign(cs) * Math.abs(cs) ** k).addScaledVector(ay, hh * Math.sign(sn) * Math.abs(sn) ** k));
  }
  return pts;
}
const free = [SPARK, V(.16, 1.86, .06), V(.55, 2.24, -.22), V(.42, 2.66, -.8), V(-.15, 2.82, -1.05), V(-.55, 2.62, -.7)];
const bLoop = loop(B, BX, BY, .56, .36, Math.PI * .75, 1.04, 120, -1);
const mid = [V(-.75, 1.62, -.85), V(-.3, 1.32, -.75), P.clone().addScaledVector(PUP, .16).addScaledVector(PN, .05)];
const pLoop = loop(P.clone().addScaledVector(PN, .004), PX, PUP, PW / 2 + .004, PHh / 2 + .004, Math.PI / 2, 1.0, 90, -1);
const pts = [...free, ...bLoop, ...mid, ...pLoop];
const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
const DIV = 6000, LENS = curve.getLengths(DIV), TOTAL = LENS[DIV];
const uOfIndex = i => LENS[Math.round(i / (pts.length - 1) * DIV)] / TOTAL;
const uB0 = uOfIndex(free.length), uB1 = uOfIndex(free.length + bLoop.length - 1);
const uP0 = uOfIndex(free.length + bLoop.length + mid.length);
const TMAP = [[.18, 0], [.40, uB0], [.47, uB1], [.525, uP0], [.585, 1]];
function threadAt(p) {
  if (p <= TMAP[0][0]) return 0;
  for (let i = 1; i < TMAP.length; i++) if (p <= TMAP[i][0]) { const [p0, u0] = TMAP[i - 1], [p1, u1] = TMAP[i]; return lerp(u0, u1, (p - p0) / (p1 - p0)); }
  return 1;
}
const TU = { uProg: { value: 0 }, uFade: { value: 1 }, uTime: { value: 0 }, uC: { value: new THREE.Color(0x8fdde0) } };
const threadMat = glow => new THREE.ShaderMaterial({
  uniforms: { ...TU, uGlow: { value: glow } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `uniform float uProg,uFade,uTime,uGlow; uniform vec3 uC; varying vec2 vUv;
    void main(){
      float x = vUv.x; if (x > uProg) discard;
      float tip = smoothstep(uProg - 0.02, uProg, x);
      float pulse = 0.65 + 0.35 * sin(x * 700.0 - uTime * 4.0);
      vec3 c = mix(uC * 1.7, vec3(1.0), tip * 0.85) * (1.0 + tip * 3.5) * pulse;
      gl_FragColor = vec4(c * uFade * uGlow * smoothstep(0.0, 0.004, x), 1.0);
    }`,
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
});
const SEGS = isTouch ? 2400 : 4200;
scene.add(new THREE.Mesh(new THREE.TubeGeometry(curve, SEGS, .0032, 6, false), threadMat(.85)));
scene.add(new THREE.Mesh(new THREE.TubeGeometry(curve, SEGS, .012, 6, false), threadMat(.1)));
const tip = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
tip.scale.setScalar(.22); scene.add(tip);
const tipLight = new THREE.PointLight(0x8fdde0, 0, 1.6, 2); scene.add(tipLight);
const pointsOf = (n, size, color) => {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ size, map: glowTex, color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  pts.frustumCulled = false; scene.add(pts); return pts;
};
const BURST = Array.from({ length: 260 }, () => { const d = new THREE.Vector3().randomDirection(); d.y = Math.abs(d.y) * .8 + .1; return { d: d.normalize(), r: .35 + Math.random() * .75, w: Math.random() * 6 }; });
const burst = pointsOf(BURST.length, .03, 0xeaf4e6);
const TRAIL = Array.from({ length: 90 }, () => ({ lag: Math.random() * .035, j: new THREE.Vector3().randomDirection(), w: Math.random() * 6 }));
const trail = pointsOf(TRAIL.length, .022, 0xbbe0d5);

const spark = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
spark.position.copy(SPARK); scene.add(spark);
const sparkCore = new THREE.Mesh(new THREE.SphereGeometry(.012, 16, 12), glowBasic(0xffffff, 6)); sparkCore.position.copy(SPARK); scene.add(sparkCore);
const sparkLight = new THREE.PointLight(0xbbe0d5, 0, 3, 2); sparkLight.position.copy(SPARK); scene.add(sparkLight);

// browser drawn by the thread
const browserTex = canvasTex(1024, 656, (x, w, h) => {
  x.fillStyle = 'rgba(28,78,90,.92)'; x.beginPath(); x.roundRect(0, 0, w, h, 26); x.fill();
  x.fillStyle = 'rgba(255,255,255,.06)'; x.fillRect(0, 0, w, 54);
  ['#ff5f57', '#febc2e', '#00afbc'].forEach((c, i) => { x.fillStyle = c; x.beginPath(); x.arc(32 + i * 26, 27, 8, 0, 7); x.fill(); });
  x.fillStyle = 'rgba(255,255,255,.08)'; x.beginPath(); x.roundRect(w / 2 - 200, 13, 400, 28, 14); x.fill();
  x.fillStyle = '#c2d9da'; x.font = '500 17px "DM Sans", sans-serif'; x.textAlign = 'center'; x.fillText(DATA.domain, w / 2, 33); x.textAlign = 'left';
  x.fillStyle = '#8fdde0'; x.font = '500 22px Outfit, sans-serif'; x.fillText(DATA.role, 70, 150);
  x.fillStyle = '#f3ecda'; x.font = '400 70px "Bebas Neue", Outfit, sans-serif';
  wrap(x, DATA.tagline, 560).forEach((l, i) => x.fillText(l, 70, 220 + i * 62));
  x.fillStyle = '#8fdde0'; x.beginPath(); x.roundRect(70, 390, 190, 56, 28); x.fill();
  x.fillStyle = '#17566a'; x.font = '600 20px "DM Sans", sans-serif'; x.fillText('See my work', 102, 425);
  const g = x.createLinearGradient(680, 110, 960, 460); g.addColorStop(0, '#f2c14e'); g.addColorStop(1, '#8fdde0');
  x.fillStyle = g; x.beginPath(); x.roundRect(690, 110, 270, 330, 22); x.fill();
  for (let i = 0; i < 3; i++) { x.fillStyle = 'rgba(255,255,255,.07)'; x.beginPath(); x.roundRect(70 + i * 300, 500, 280, 120, 18); x.fill(); x.fillStyle = 'rgba(255,255,255,.2)'; x.fillRect(96 + i * 300, 530, 140, 12); x.fillRect(96 + i * 300, 556, 210, 9); x.fillRect(96 + i * 300, 576, 170, 9); }
});
const browser = new THREE.Mesh(new THREE.PlaneGeometry(1.08, .69), new THREE.MeshBasicMaterial({ map: browserTex, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
browser.position.copy(B); browser.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(BX, BY, Bn)); scene.add(browser);

// floating code + interface pieces along the thread
const SNIPS = [
  ['const idea = spark();'], ['<App />'], ['flutter run'], ['Widget build(context) {', '  return Scaffold();', '}'],
  ['display: grid;'], ['useEffect(() => {', '  thread.draw();', '}, []);'], ['await fetch("/api")'], ['@keyframes glow'],
  ['setState(() => live = true);'], ['export default Hero'], ['<Button onPress={ship} />'], ['git push origin main'],
  ['transform: translateZ(0);'], ['npm run build'],
];
function snipTex(lines) {
  const fs = 30, pad = 22;
  const meas = document.createElement('canvas').getContext('2d'); meas.font = `${fs}px ui-monospace, Menlo, monospace`;
  const w = Math.ceil(Math.max(...lines.map(l => meas.measureText(l).width)) + pad * 2), h = lines.length * (fs * 1.35) + pad * 1.6;
  return canvasTex(w, Math.ceil(h), x => {
    x.fillStyle = 'rgba(23,86,106,.72)'; x.strokeStyle = 'rgba(143,221,224,.35)'; x.lineWidth = 2;
    x.beginPath(); x.roundRect(1, 1, w - 2, h - 2, 14); x.fill(); x.stroke();
    x.font = `${fs}px ui-monospace, Menlo, monospace`; x.textBaseline = 'top';
    lines.forEach((l, i) => {
      const m = l.match(/^(\s*)([\w@<]+)(.*)$/) || ['', '', l, ''];
      const y = pad * .8 + i * fs * 1.35;
      x.fillStyle = '#f8d983'; x.fillText(m[1] + m[2], pad, y);
      x.fillStyle = '#c6e6e4'; x.fillText(m[3], pad + x.measureText(m[1] + m[2]).width, y);
    });
  });
}
function uiTex(kind) {
  return canvasTex(300, 180, (x, w, h) => {
    x.strokeStyle = 'rgba(143,221,224,.8)'; x.fillStyle = 'rgba(143,221,224,.12)'; x.lineWidth = 3;
    x.beginPath(); x.roundRect(4, 4, w - 8, h - 8, 22); x.fill(); x.stroke();
    x.fillStyle = 'rgba(255,255,255,.75)';
    if (kind === 0) { x.beginPath(); x.roundRect(40, 70, 220, 44, 22); x.fillStyle = '#f2c14e'; x.fill(); }
    if (kind === 1) { x.beginPath(); x.roundRect(90, 62, 120, 56, 28); x.fillStyle = '#8fdde0'; x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(182, 90, 22, 0, 7); x.fill(); }
    if (kind === 2) { x.fillRect(30, 40, 90, 90); x.fillRect(140, 46, 120, 14); x.fillRect(140, 74, 90, 10); x.fillRect(140, 96, 110, 10); }
    if (kind === 3) { x.fillRect(30, 88, 240, 6); x.fillStyle = '#8fdde0'; x.fillRect(30, 88, 150, 6); x.beginPath(); x.arc(180, 91, 16, 0, 7); x.fillStyle = '#fff'; x.fill(); }
  });
}
const floaters = [];
function addFloater(tex, u, side, height) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false }));
  const p = curve.getPointAt(u), t = curve.getTangentAt(u);
  const n = new THREE.Vector3().crossVectors(t, UP).normalize();
  if (n.lengthSq() < .01) n.set(1, 0, 0);
  p.addScaledVector(n, side).add(V(0, (Math.random() - .5) * .5, 0));
  s.position.copy(p);
  const img = tex.userData.c;
  s.scale.set(height * img.width / img.height, height, 1);
  s.userData = { u, base: p.clone(), ph: Math.random() * 6 };
  scene.add(s); floaters.push(s);
}

/* ---------- camera path ---------- */
let KEYS = [];
const DEG = Math.PI / 180;
function fitDist(w, h) { const t = Math.tan(camera.fov * DEG / 2); return Math.max((h / 2) / t, (w / 2) / (t * camera.aspect)); }
function buildKeys() {
  const asp = camera.aspect, wk = asp < 1.2 ? Math.min(2.2, 1.3 / asp) : 1;
  const W = (pos, tgt) => ({ pos: tgt.clone().add(pos.clone().sub(tgt).multiplyScalar(wk)), tgt });
  const N = (pos, tgt) => ({ pos, tgt });
  const Wstop = (pos, tgt) => ({ ...W(pos, tgt), stop: true });
  const S = (pos, tgt) => ({ pos, tgt, stop: true });
  const k = [];
  { // opening shot: close on the character, framed to the right of the headline (on phones, above it)
    const tgt = asp < 1.2 ? V(.02, 1.0, -.25) : V(-.22, 1.06, .07), pos = V(1.2, 1.42, -1.02);
    k.push([0, { pos: tgt.clone().add(pos.clone().sub(tgt).multiplyScalar(Math.min(wk, 1.5))), tgt }]);
  }
  k.push([.085, W(V(1.0, 1.33, -.85), V(0, 1.12, -.12))]);
  k.push([.16, W(V(.8, 1.22, -1.1), V(0, 1.4, .05))]);
  const off = V(.42, .1, -1).normalize().multiplyScalar(2.0 * Math.max(1, wk * .8));
  for (let p = .205; p <= .385; p += .045) {
    const u = threadAt(p), tp = curve.getPointAt(u), ah = curve.getPointAt(Math.min(1, u + .025));
    k.push([p, N(tp.clone().add(off), tp.clone().lerp(ah, .5))]);
  }
  const bd = fitDist(1.7, 1.15);
  k.push([.43, S(B.clone().addScaledVector(Bn, bd * 1.04).add(V(0, .03, 0)), B.clone())]);
  k.push([.475, S(B.clone().addScaledVector(Bn, bd).add(V(0, .03, 0)), B.clone())]);
  const pk = Math.max(1, wk * .8);
  k.push([.535, S(P.clone().add(V(.42, .14, -.72).multiplyScalar(pk)), P.clone())]);
  k.push([.585, S(P.clone().add(V(.48, .18, -.82).multiplyScalar(pk)), P.clone())]);
  k.push([.65, Wstop(V(1.3, 1.42, -1.25), V(.03, 1.0, -.25))]);
  k.push([.71, N(V(.85, 1.36, -.6), P.clone().lerp(HEADP, .2))]);
  k.push([.77, N(HEADP.clone().add(V(.27, .13, .05)), P.clone())]);
  const fd = fitDist(PW * 1.07, PHh * 1.07);
  const fin = S(P.clone().addScaledVector(PN, fd), P.clone());
  k.push([.845, fin]); k.push([1, fin]);
  KEYS = k;
}
const camPos = new THREE.Vector3(), camTgt = new THREE.Vector3();
const tan = (i, f) => {
  const k = KEYS[i][1];
  if (k.stop || i === 0 || i === KEYS.length - 1) return new THREE.Vector3();
  const [pa, a] = KEYS[i - 1], [pb, b] = KEYS[i + 1];
  return b[f].clone().sub(a[f]).divideScalar(pb - pa);
};
function herm(i, f, t, d, o) {
  const P1 = KEYS[i][1][f], P2 = KEYS[i + 1][1][f], m1 = tan(i, f).multiplyScalar(d), m2 = tan(i + 1, f).multiplyScalar(d);
  const t2 = t * t, t3 = t2 * t;
  return o.copy(P1).multiplyScalar(2 * t3 - 3 * t2 + 1).addScaledVector(m1, t3 - 2 * t2 + t).addScaledVector(P2, -2 * t3 + 3 * t2).addScaledVector(m2, t3 - t2);
}
function camAt(p) {
  p = clamp(p);
  let i = 0; while (i < KEYS.length - 2 && p > KEYS[i + 1][0]) i++;
  const d = KEYS[i + 1][0] - KEYS[i][0], t = clamp((p - KEYS[i][0]) / (d || 1));
  herm(i, 'pos', t, d, camPos); herm(i, 'tgt', t, d, camTgt);
}

/* ---------- sizing ---------- */
function resize() {
  const w = innerWidth, h = innerHeight;
  camera.aspect = w / h;
  camera.fov = camera.aspect < 1 ? 50 : 40;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h); composer.setSize(w, h);
  bloom.resolution.set(w, h);
  buildKeys();
}
addEventListener('resize', resize);
resize();

/* ---------- interaction state ---------- */
let target = 0, ps = 0, mx = 0, my = 0, smx = 0, smy = 0, waveAt = null;
const hiEl = document.getElementById('hi'), _hp = new THREE.Vector3(), _ray = new THREE.Raycaster(), _pt = new THREE.Vector2();
addEventListener('click', e => {           // click the character in the opening scene and he waves back
  if (!RIG.ready || ps > .04 || e.target.closest('button, a, #os')) return;
  _pt.set(e.clientX / innerWidth * 2 - 1, -e.clientY / innerHeight * 2 + 1);
  _ray.setFromCamera(_pt, camera);
  if (_ray.intersectObject(RIG.root, true).length) waveAt = clock.elapsedTime;
});
const readScroll = () => { const m = maxScroll(); target = m > 0 ? clamp(scrollY / m) : 0; };
addEventListener('scroll', readScroll, { passive: true });
addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5; } });

const caps = [...document.querySelectorAll('.cap')].map(el => ({ el, a: +el.dataset.a, b: +el.dataset.b }));
const top = $('.top'), rail = $('#rail'), fillBar = $('#fill');
const RAIL_P = railBtns.map(b => +b.dataset.p);

/* ---------- start ---------- */
await Promise.race([document.fonts.ready, sleep(2500)]);
await loadTiles();
drawPhone(); drawLaptop();
SNIPS.forEach((s, i) => addFloater(snipTex(s), .015 + (i / SNIPS.length) * (uB0 - .03), (i % 2 ? 1 : -1) * (.42 + Math.random() * .4), s.length > 1 ? .15 : .065));
[0, 1, 2, 3, 0, 2].forEach((k, i) => addFloater(uiTex(k), lerp(uB1 + .01, uP0 - .01, i / 5), (i % 2 ? 1 : -1) * (.3 + Math.random() * .2), .13));
setInterval(() => { typed = (typed + 3) % 420; drawLaptop(); }, 70);
setInterval(drawPhone, 30000);

if (reduce) { scrollTo({ top: maxScroll(), behavior: 'instant' }); }
readScroll();
ps = target;

const clock = new THREE.Clock();
const tmpV = new THREE.Vector3();
let lastRendered = -1, lastTyping = 0, waved = false;
initSound([$('#snd'), $('#snd2')]);
$('#os').addEventListener('click', e => { if (e.target.closest('button[data-app], .back, a')) sound.tap(); });

// the time in Gaza right now, in the hero; the window sky follows it
const WHEN = { night: 'A late night', dawn: 'An early morning', day: 'A quiet afternoon', dusk: 'A long evening' };
const gzEl = $('#gz'), localEl = $('.local'), whenEl = $('#when');
function tickGaza() {
  let txt; try { txt = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Gaza', hour: 'numeric', minute: '2-digit' }).format(new Date()); } catch { txt = ''; }
  const ph = phaseOf(gazaHour());
  gzEl.textContent = txt ? `${txt} in Gaza right now` : 'Gaza, Palestine';
  localEl.dataset.p = ph; whenEl.textContent = WHEN[ph];
  if (ph !== skyPhase) { skyPhase = ph; drawWindow(); }
}
tickGaza(); setInterval(tickGaza, 20000);

// start typing in the opening scene and he codes it for you; Enter ships it
const kbdEl = $('#kbd'), kbdTxt = kbdEl.querySelector('span');
let kbuf = '', keyAt = -9, shipAt = -9, lastAct = 0, stretchAt = -99;
const act = () => { lastAct = clock.elapsedTime; };
['scroll', 'pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(ev => addEventListener(ev, act, { passive: true }));
addEventListener('keydown', e => {
  if (ps > .06 || e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input, textarea, [contenteditable]')) return;
  const t = clock.elapsedTime;
  if (e.key === 'Enter' && kbuf.trim()) { shipAt = t; waveAt = t + .3; kbdEl.classList.add('ok'); kbdTxt.textContent = `shipped: ${kbuf.trim()} ✓`; kbuf = ''; sound.tap(); return; }
  if (e.key === 'Backspace' && kbuf) { kbuf = kbuf.slice(0, -1); }
  else if (e.key.length === 1 && (e.key !== ' ' || kbuf)) { kbuf = (kbuf + e.key).slice(-60); }
  else return;
  e.preventDefault(); keyAt = t; shipAt = -9; kbdEl.classList.remove('ok'); kbdTxt.textContent = kbuf;
});
const _kp = new THREE.Vector3();


function frame() {
  const dt = Math.min(clock.getDelta(), .05), t = clock.elapsedTime;
  ps += (target - ps) * (reduce ? 1 : Math.min(1, dt * 4.2));
  if (Math.abs(target - ps) < 1e-5) ps = target;
  sound.update({ ps, dt, typing: lastTyping });
  smx += (mx - smx) * Math.min(1, dt * 3); smy += (my - smy) * Math.min(1, dt * 3);

  // expansion of the app over the browser
  const ex = ss(.87, .95, ps);
  const settled = ex >= 1 && Math.abs(target - ps) < 1e-5;

  // DOM overlays (story)
  for (const c of caps) {
    const o = ss(c.a, c.a + .025, ps) * (1 - ss(c.b - .025, c.b, ps));
    c.el.style.opacity = o.toFixed(3);
    const center = c.el.classList.contains('center');
    c.el.style.transform = (center ? 'translate(-50%,50%) ' : '') + `translateY(${((1 - o) * 26).toFixed(1)}px)`;
    c.el.style.visibility = o > .001 ? 'visible' : 'hidden';
  }
  top.style.opacity = rail.style.opacity = (1 - ss(.82, .88, ps)).toFixed(3);
  top.style.visibility = rail.style.visibility = ps > .88 ? 'hidden' : 'visible';
  fillBar.style.height = (ps * 100).toFixed(2) + '%';
  let on = 0; RAIL_P.forEach((p, i) => { if (ps >= p - .02) on = i; });
  railBtns.forEach((b, i) => b.classList.toggle('on', i === on));

  if (!settled || lastRendered < 0) {
    // character
    const s1 = ss(.075, .15, ps), s2 = ss(.5, .6, ps);
    const q = mixPose(mixPose(POSES.type, POSES.think, s1), POSES.phone, s2);
    const hf = 1 - ss(.02, .07, ps);
    if (hf > 0) q.look.add(V(-smx * .9, -smy * .6, 0).multiplyScalar(hf)).lerp(camera.position, hf * .35);
    // hello: he waves when the page opens and whenever you click him
    if (waveAt === null && RIG.ready && $('#loader').classList.contains('done')) waveAt = t + .6;
    const wt = waveAt === null ? -1 : t - waveAt, w = reduce ? 0 : ss(0, .45, wt) * (1 - ss(2.5, 3.1, wt)) * (1 - ss(.015, .05, ps));
    FACE.hi = w;
    if (w > 0) {
      const tg = q.chest.clone().add(V(.4, .3, -.04)); tg.x += Math.sin(wt * 11) * .05; tg.y += Math.abs(Math.sin(wt * 5.5)) * .015;
      q.hand[1].lerp(tg, w); q.pole[1].lerp(V(1, -.9, .2), w); q.curl[1].lerp(V(.04, 0, 0), w);
      q.look.lerp(camera.position, w * .7);
    }
    if (w > .05 && !waved) { waved = true; sound.hi(); } else if (w === 0) waved = false;
    hiEl.style.opacity = w.toFixed(3);
    if (w > .01) {
      _hp.copy(KP.head).add(V(-.06, .2, 0)).project(camera);
      hiEl.style.transform = `translate(${((_hp.x * .5 + .5) * innerWidth).toFixed(1)}px, ${((-_hp.y * .5 + .5) * innerHeight).toFixed(1)}px) translate(-100%, -100%) scale(${(.85 + .15 * w).toFixed(3)})`;
    }
    // left alone for a while, he leans back and stretches
    if (!reduce && ps < .03 && w === 0 && t - lastAct > 14 && t - stretchAt > 22 && RIG.ready) stretchAt = t;
    const st = (t - stretchAt < 4 ? ss(0, .8, t - stretchAt) * (1 - ss(2.8, 3.8, t - stretchAt)) : 0) * (1 - ss(.01, .04, ps));
    if (st > 0) {
      const sway = Math.sin((t - stretchAt) * 2.2) * .015;
      q.hand[0].lerp(q.head.clone().add(V(-.16 + sway, .36, .1)), st); q.pole[0].lerp(V(-1, -.4, .3), st);
      q.hand[1].lerp(q.head.clone().add(V(.16 + sway, .36, .1)), st); q.pole[1].lerp(V(1, -.4, .3), st);
      q.curl[0].lerp(V(.1, .05, 0), st); q.curl[1].lerp(V(.1, .05, 0), st);
      q.chest.add(V(0, .02, .05).multiplyScalar(st)); q.head.add(V(0, .02, .06).multiplyScalar(st));
      q.look.lerp(q.head.clone().add(V(0, 1.2, -.3)), st);
    }
    // the code bubble over the laptop
    const kv = shipAt > 0 ? 1 - ss(1.6, 2.2, t - shipAt) : (kbuf ? 1 - ss(5, 6, t - keyAt) : 0);
    kbdEl.style.opacity = (kv * (1 - ss(.03, .06, ps))).toFixed(3);
    if (kv > .01) {
      _kp.set(laptop.position.x, laptop.position.y + .3, laptop.position.z).project(camera);
      kbdEl.style.transform = `translate(${((_kp.x * .5 + .5) * innerWidth).toFixed(1)}px, ${((-_kp.y * .5 + .5) * innerHeight).toFixed(1)}px) translate(-50%, -100%)`;
    }
    const keyType = 1 - ss(.6, 1.4, t - keyAt);
    lastTyping = Math.max((1 - s1) * (1 - w) * (1 - st) * (1 - ss(.03, .07, ps)), keyType * (1 - ss(.03, .07, ps)));
    applyPose(q, t, (1 - s1) * (1 - w) * (1 - st) * (reduce ? 0 : 1));

    // spark
    const sp = ss(.1, .17, ps) * (1 - ss(.55, .66, ps));
    const fl = 1 + Math.sin(t * 9) * .06 + Math.sin(t * 23) * .03;
    spark.scale.setScalar((.03 + .26 * sp) * fl);
    spark.material.opacity = sp;
    sparkCore.visible = sp > .01; sparkCore.scale.setScalar(.3 + sp);
    sparkLight.intensity = sp * 1.1 * fl;
    rim.value = .12 + .3 * sp + .12 * ss(.6, .7, ps) * (1 - ss(.78, .84, ps));

    // thread
    const u = threadAt(ps);
    TU.uProg.value = u > 0 ? u : -1;
    TU.uTime.value = t;
    TU.uFade.value = 1 - .75 * ss(.62, .74, ps) - .25 * ss(.8, .845, ps);
    const live = ss(.18, .2, ps) * (1 - ss(.585, .6, ps));
    {
      const bp = ss(.115, .2, ps), bo = ss(.112, .13, ps) * (1 - ss(.16, .22, ps));
      const a = burst.geometry.attributes.position;
      BURST.forEach((b, i) => { tmpV.copy(SPARK).addScaledVector(b.d, b.r * bp).add(V(0, Math.sin(t * 2 + b.w) * .01 - bp * bp * .15, 0)); a.setXYZ(i, tmpV.x, tmpV.y, tmpV.z); });
      a.needsUpdate = true; burst.material.opacity = bo; burst.visible = bo > .001;
      const ta = trail.geometry.attributes.position;
      if (u > 0) TRAIL.forEach((p, i) => { curve.getPointAt(clamp(u - p.lag), tmpV); tmpV.addScaledVector(p.j, p.lag * 2.2 + Math.sin(t * 3 + p.w) * .004); ta.setXYZ(i, tmpV.x, tmpV.y, tmpV.z); });
      ta.needsUpdate = true; trail.material.opacity = live * .85; trail.visible = live > .001;
      const dim = ss(.1, .15, ps) * (1 - ss(.5, .62, ps));
      const flick = dim > 0 && dim < .98 ? (Math.sin(t * 47) > .3 ? .6 : 1) : 1;
      lamp.intensity = 4.2 * (1 - .6 * dim) * flick;
      bulb.material.color.setScalar(3 * (1 - .6 * dim) * flick).multiply(new THREE.Color(0xffe2c2));
    }
    if (u > 0) { curve.getPointAt(Math.min(u, 1), tmpV); tip.position.copy(tmpV); tipLight.position.copy(tmpV); }
    tip.material.opacity = live; tip.scale.setScalar(.2 * (1 + Math.sin(t * 12) * .1));
    tipLight.intensity = live * .5;

    // floaters
    const fade = 1 - .85 * ss(.6, .72, ps);
    for (const f of floaters) {
      const d = f.userData;
      f.material.opacity = ss(d.u - .004, d.u + .03, u) * fade * .95;
      f.position.copy(d.base); f.position.y += Math.sin(t * .8 + d.ph) * .015;
      f.visible = f.material.opacity > .002;
    }

    // browser fill-in
    browser.material.opacity = ss(.455, .485, ps) * (1 - .8 * ss(.6, .7, ps));

    // phone
    const ph = ss(.575, .615, ps), scr = ss(.6, .67, ps);
    phone.visible = ph > .001;
    phoneMat.opacity = ph; phoneMat.depthWrite = ph > .98;
    phone.scale.setScalar(.85 + .15 * ph);
    scrMat.opacity = ph; scrMat.color.setScalar(.12 + .88 * scr);
    plogo.material.opacity = ph * (1 - scr * .4);
    phoneLight.intensity = scr * .26;
    bloom.strength = .75 * (1 - .8 * ss(.78, .845, ps));

    // camera
    camAt(ps);
    {
      const dr = 1 - ss(0, .07, ps);
      if (dr > 0) camPos.sub(camTgt).applyAxisAngle(UP, Math.sin(t * .13) * .14 * dr).add(camTgt).add(V(0, Math.sin(t * .21) * .04 * dr, 0));
    }
    const par = 1 - ss(.7, .84, ps);
    camera.position.copy(camPos);
    camera.up.copy(UP).lerp(PUP, ss(.74, .845, ps)).normalize();
    camera.lookAt(camTgt);
    if (par > 0) {
      tmpV.set(smx * .12 * par, -smy * .07 * par, 0).applyQuaternion(camera.quaternion);
      camera.position.add(tmpV);
      camera.lookAt(camTgt);
    }
    dust.rotation.y = t * .01;
    
    composer.render();
    lastRendered = t;
    if (!$('#loader').classList.contains('done')) $('#loader').classList.add('done');
  }

  // the phone screen becomes the browser
  const ho = ss(.838, .852, ps);
  if (ho > 0) {
    camera.updateMatrixWorld(); phone.updateMatrixWorld();
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const [cx, cy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      tmpV.set(cx * SW / 2, cy * SH / 2, .0016).applyMatrix4(screen.matrixWorld).project(camera);
      const X = (tmpV.x + 1) / 2 * innerWidth, Y = (1 - tmpV.y) / 2 * innerHeight;
      x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y);
    }
    const e = ex;
    const L = lerp(x0, 0, e), T = lerp(y0, 0, e), Wd = lerp(x1 - x0, innerWidth, e), Ht = lerp(y1 - y0, innerHeight, e);
    const r = lerp(SR / SW * (x1 - x0), 0, e);
    Object.assign(os.style, { left: L + 'px', top: T + 'px', width: Wd + 'px', height: Ht + 'px', borderRadius: r + 'px', opacity: ho.toFixed(3), visibility: 'visible' });
    os.style.setProperty('--fs', Math.min(Wd * .042, 17).toFixed(2) + 'px');
    os.classList.toggle('live', ex > .98);
    os.setAttribute('aria-hidden', ex > .98 ? 'false' : 'true');
  } else if (os.style.visibility !== 'hidden') {
    os.style.visibility = 'hidden'; os.style.opacity = '0'; os.classList.remove('live'); os.setAttribute('aria-hidden', 'true');
    if (osApi.isOpen()) osApi.close();
  }

  requestAnimationFrame(frame);
}
renderer.compile(scene, camera);
requestAnimationFrame(frame);
