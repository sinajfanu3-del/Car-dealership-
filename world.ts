import * as THREE from 'three';
import { ROADS, ROAD_W, SHOWROOM, LOT_RECT, lotSlot, GARAGE, TERMINAL, BUS_STOPS, KEEP_CLEAR, inRect, COMPUTER, type Rect, type BusStop } from './layout';
import { PROPS } from './data';
import { matHead, matTail, buildPerson, rng } from './carBuilder';

export interface Box { x0: number; x1: number; z0: number; z1: number; h: number; glass?: boolean }
export interface Circ { x: number; z: number; r: number }
export interface World {
  boxes: Box[];
  circles: Circ[];
  roofs: { obj: THREE.Object3D; rect: Rect }[];
  night: number;
  propSign: Record<string, { x: number; z: number }>;
  update(hours: number, dt: number, cam: THREE.Vector3, focus: THREE.Vector3): void;
  setLotLevel(n: number): void;
  setPropOwned(id: string, owned: boolean, name: string): void;
  setDealerName(name: string): void;
  setShadowSize(n: number): void;
  sun: THREE.DirectionalLight;
}

const SRGB = THREE.SRGBColorSpace;
function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = SRGB;
  t.anisotropy = 4;
  return { t, cv };
}

function drawSign(cv: HTMLCanvasElement, text: string, bg: string, fg: string, sub?: string, accent = '#f5c518') {
  const c = cv.getContext('2d')!;
  const w = cv.width, h = cv.height;
  c.fillStyle = bg; c.fillRect(0, 0, w, h);
  c.fillStyle = accent; c.fillRect(0, h - 10, w, 10); c.fillRect(0, 0, w, 6);
  c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle';
  let fs = sub ? h * 0.46 : h * 0.55;
  c.font = `900 ${fs}px "Segoe UI", Arial, sans-serif`;
  while (c.measureText(text).width > w * 0.92 && fs > 12) { fs -= 4; c.font = `900 ${fs}px "Segoe UI", Arial, sans-serif`; }
  c.fillText(text, w / 2, sub ? h * 0.42 : h * 0.5);
  if (sub) { c.fillStyle = accent; c.font = `700 ${h * 0.17}px "Segoe UI", Arial, sans-serif`; c.fillText(sub, w / 2, h * 0.78); }
}

export function buildWorld(scene: THREE.Scene, shadowSize: number): World {
  const boxes: Box[] = [];
  const circles: Circ[] = [];
  const roofs: World['roofs'] = [];
  const winMats: THREE.MeshStandardMaterial[] = [];
  const lampMats: THREE.MeshStandardMaterial[] = [];
  const R = rng(777);
  const world = new THREE.Group();
  scene.add(world);

  /* ---------- lights & sky ---------- */
  const hemi = new THREE.HemisphereLight('#bcd4ff', '#6b705c', 0.9);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff3dd', 2.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(shadowSize, shadowSize);
  const sc = sun.shadow.camera;
  sc.left = -45; sc.right = 45; sc.top = 45; sc.bottom = -45; sc.near = 1; sc.far = 260;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target);

  const showLight = new THREE.PointLight('#ffe2b0', 0, 30, 1.6);
  showLight.position.set(-62, 5, 23);
  const garLight = new THREE.PointLight('#fff0d0', 0, 28, 1.6);
  garLight.position.set(-62, 5, 52);
  scene.add(showLight, garLight);

  const skyG = new THREE.Group();
  scene.add(skyG);
  const sunMesh = new THREE.Mesh(new THREE.SphereGeometry(14, 16, 12), new THREE.MeshBasicMaterial({ color: '#fff0b8', fog: false }));
  const moonMesh = new THREE.Mesh(new THREE.SphereGeometry(9, 14, 10), new THREE.MeshBasicMaterial({ color: '#dfe8ff', fog: false }));
  skyG.add(sunMesh, moonMesh);
  const starPos = new Float32Array(600 * 3);
  for (let i = 0; i < 600; i++) {
    const a = R() * Math.PI * 2, e = Math.acos(R() * 0.9 + 0.1), r = 430;
    starPos[i * 3] = Math.sin(e) * Math.cos(a) * r; starPos[i * 3 + 1] = Math.cos(e) * r; starPos[i * 3 + 2] = Math.sin(e) * Math.sin(a) * r;
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({ color: '#ffffff', size: 1.8, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false });
  skyG.add(new THREE.Points(sg, starMat));

  const cloudMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.88, fog: false });
  const clouds: THREE.Group[] = [];
  const cgeo = new THREE.SphereGeometry(1, 8, 6);
  for (let i = 0; i < 14; i++) {
    const g = new THREE.Group();
    for (let k = 0; k < 4; k++) {
      const m = new THREE.Mesh(cgeo, cloudMat);
      m.position.set(k * 14 - 20 + R() * 6, R() * 4, R() * 10 - 5);
      m.scale.set(14 + R() * 8, 5 + R() * 3, 9 + R() * 4);
      g.add(m);
    }
    g.position.set(R() * 700 - 350, 110 + R() * 40, R() * 700 - 350);
    scene.add(g);
    clouds.push(g);
  }

  /* ---------- helpers ---------- */
  const std = (color: string, o: Partial<THREE.MeshStandardMaterialParameters> = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...o });
  const mDark = std('#1c1f24'), mMetal = std('#8d949c', { metalness: 0.6, roughness: 0.4 });
  const mWood = std('#8a5a33'), mAsphalt = std('#2c2e33'), mConcrete = std('#b9b8b2');
  const mGlass = new THREE.MeshStandardMaterial({ color: '#9fd0ff', transparent: true, opacity: 0.24, roughness: 0.05, metalness: 0.1, depthWrite: false });
  const mFloor = std('#d5d9dc', { roughness: 0.35 });
  const mLamp = new THREE.MeshStandardMaterial({ color: '#fff6d8', emissive: '#ffe9a0', emissiveIntensity: 0.4 });
  lampMats.push(mLamp);

  const add = (m: THREE.Object3D, parent: THREE.Object3D = world) => { parent.add(m); return m; };
  const B = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, parent?: THREE.Object3D, cast = true) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = cast; m.receiveShadow = true;
    add(m, parent);
    return m;
  };
  const flat = (w: number, d: number, mat: THREE.Material, x: number, y: number, z: number, parent?: THREE.Object3D) => {
    const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); m.receiveShadow = true; add(m, parent); return m;
  };
  const colC = (cx: number, cz: number, w: number, d: number, h = 6, glass = false) =>
    boxes.push({ x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2, h, glass });
  const signMat = (text: string, bg: string, fg: string, w = 512, h = 128, sub?: string) => {
    const { t, cv } = canvasTex(w, h, () => {});
    drawSign(cv, text, bg, fg, sub); t.needsUpdate = true;
    return { mat: new THREE.MeshBasicMaterial({ map: t, toneMapped: false }), cv, t };
  };
  const signPlane = (text: string, bg: string, fg: string, w: number, h: number, x: number, y: number, z: number, rotY = 0, sub?: string, parent?: THREE.Object3D) => {
    const s = signMat(text, bg, fg, 512, Math.round(512 * (h / w)), sub);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), s.mat);
    m.position.set(x, y, z); m.rotation.y = rotY; add(m, parent);
    return s;
  };

  /* window textures */
  const wm = canvasTex(128, 128, (c) => {
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      c.fillStyle = '#34495e'; c.fillRect(i * 32 + 6, j * 32 + 7, 20, 17);
      c.fillStyle = '#5c7a94'; c.fillRect(i * 32 + 6, j * 32 + 7, 20, 6);
    }
  });
  const we = canvasTex(128, 128, (c) => {
    c.fillStyle = '#000'; c.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if (R() < 0.5) { c.fillStyle = '#ffd27a'; c.fillRect(i * 32 + 6, j * 32 + 7, 20, 17); }
  });
  const texFor = (base: THREE.CanvasTexture, rx: number, ry: number) => {
    const t = base.clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.needsUpdate = true; return t;
  };
  const mRoof = std('#6d7075');
  function facadeMat(color: string, len: number, h: number) {
    const m = new THREE.MeshStandardMaterial({
      color, roughness: 0.8, map: texFor(wm.t, Math.max(1, Math.round(len / 2.4)) / 4, Math.max(1, Math.round(h / 3.3)) / 4),
      emissiveMap: texFor(we.t, Math.max(1, Math.round(len / 2.4)) / 4, Math.max(1, Math.round(h / 3.3)) / 4),
      emissive: new THREE.Color('#ffd9a0'), emissiveIntensity: 0,
    });
    winMats.push(m);
    return m;
  }
  function building(x: number, z: number, w: number, d: number, h: number, color: string) {
    const mx = facadeMat(color, w, h), mz = facadeMat(color, d, h);
    const g = new THREE.BoxGeometry(w, h, d);
    const m = new THREE.Mesh(g, [mz, mz, mRoof, mRoof, mx, mx]);
    m.position.set(x, h / 2, z); m.castShadow = true; m.receiveShadow = true;
    add(m);
    colC(x, z, w, d, h);
    return m;
  }

  /* ---------- ground, roads ---------- */
  flat(900, 900, std('#6f9a5a'), 0, 0, 0);
  const roadTex = canvasTex(256, 64, (c) => {
    c.fillStyle = '#2c2e33'; c.fillRect(0, 0, 256, 64);
    for (let i = 0; i < 500; i++) { c.fillStyle = `rgba(${R() < 0.5 ? 255 : 0},${R() < 0.5 ? 255 : 0},255,0.04)`; c.fillRect(R() * 256, R() * 64, 2, 2); }
    c.fillStyle = '#e8e8e8'; c.fillRect(0, 4, 256, 3); c.fillRect(0, 57, 256, 3);
    c.fillStyle = '#f2c230'; c.fillRect(0, 30, 128, 4);
  });
  roadTex.t.wrapS = roadTex.t.wrapT = THREE.RepeatWrapping; roadTex.t.repeat.set(400 / 16, 1);
  const mRoad = new THREE.MeshStandardMaterial({ map: roadTex.t, roughness: 0.9 });
  const zebra = canvasTex(32, 64, (c) => {
    c.fillStyle = '#2c2e33'; c.fillRect(0, 0, 32, 64);
    c.fillStyle = '#ececec'; for (let i = 0; i < 4; i++) c.fillRect(0, i * 16 + 3, 32, 9);
  });
  zebra.t.wrapS = zebra.t.wrapT = THREE.RepeatWrapping; zebra.t.repeat.set(1, 3.5);
  const mZebra = new THREE.MeshStandardMaterial({ map: zebra.t, roughness: 0.9 });
  for (const c of ROADS) {
    const gx = new THREE.PlaneGeometry(400, ROAD_W); gx.rotateX(-Math.PI / 2);
    const mx = new THREE.Mesh(gx, mRoad); mx.position.set(0, 0.02, c); mx.receiveShadow = true; add(mx);
    const gz = new THREE.PlaneGeometry(400, ROAD_W); gz.rotateX(-Math.PI / 2); gz.rotateY(Math.PI / 2);
    const mz = new THREE.Mesh(gz, mRoad); mz.position.set(c, 0.021, 0); mz.receiveShadow = true; add(mz);
  }
  for (const a of ROADS) for (const b of ROADS) {
    flat(ROAD_W, ROAD_W, mAsphalt, a, 0.03, b);
    for (const s of [-1, 1]) {
      const gx = new THREE.PlaneGeometry(3, ROAD_W - 1); gx.rotateX(-Math.PI / 2);
      const mx = new THREE.Mesh(gx, mZebra); mx.position.set(a + s * 8.8, 0.035, b); add(mx);
      const gz = new THREE.PlaneGeometry(3, ROAD_W - 1); gz.rotateX(-Math.PI / 2); gz.rotateY(Math.PI / 2);
      const mz = new THREE.Mesh(gz, mZebra); mz.position.set(a, 0.035, b + s * 8.8); add(mz);
    }
  }
  const mGrass2 = std('#7ba35f');
  for (const cx of [-150, -50, 50, 150]) for (const cz of [-150, -50, 50, 150]) {
    flat(86, 86, mConcrete, cx, 0.05, cz);
    flat(80, 80, mGrass2, cx, 0.06, cz);
  }

  /* ---------- PLAYER SHOWROOM ---------- */
  const S = SHOWROOM;
  const scx = (S.x0 + S.x1) / 2, scz = (S.z0 + S.z1) / 2, sw = S.x1 - S.x0, sd = S.z1 - S.z0;
  flat(sw + 4, 7, mConcrete, scx, 0.07, S.z0 - 2.5);
  B(sw, 0.2, sd, mFloor, scx, 0.1, scz, undefined, false);
  const mWall = std('#e9eaec');
  B(sw, 6.4, 0.4, mWall, scx, 3.2, S.z1 - 0.2); colC(scx, S.z1 - 0.2, sw, 0.4);
  B(0.4, 6.4, sd, mWall, S.x0 + 0.2, 3.2, scz); colC(S.x0 + 0.2, scz, 0.4, sd);
  B(0.4, 6.4, sd, mWall, S.x1 - 0.2, 3.2, scz); colC(S.x1 - 0.2, scz, 0.4, sd);
  // front glass wall w/ door gap x:[-64,-60]
  const mFrame = std('#2b3138', { metalness: 0.5, roughness: 0.4 });
  const glassSeg = (xa: number, xb: number) => {
    B(xb - xa, 4.6, 0.08, mGlass, (xa + xb) / 2, 2.5, S.z0 + 0.1, undefined, false);
    colC((xa + xb) / 2, S.z0 + 0.1, xb - xa, 0.3, 4.6, true);
    for (let x = xa; x <= xb + 0.01; x += 3.25) B(0.14, 4.7, 0.14, mFrame, x, 2.45, S.z0 + 0.1);
  };
  glassSeg(S.x0, -64); glassSeg(-60, S.x1);
  B(sw, 0.2, 0.2, mFrame, scx, 4.85, S.z0 + 0.1);
  B(sw + 0.4, 1.6, 0.6, std('#16202c'), scx, 5.65, S.z0 - 0.1);
  B(4.2, 0.2, 0.2, mFrame, -62, 4.7, S.z0 + 0.1);
  const roofS = B(sw + 1.2, 0.4, sd + 1.2, std('#555b63'), scx, 6.6, scz);
  roofs.push({ obj: roofS, rect: { x0: S.x0, x1: S.x1, z0: S.z0, z1: S.z1 } });
  const nameSign = signMat('DREAM MOTORS', '#0f172a', '#ffffff', 1024, 192, 'BUY • SELL • TRADE');
  { const m = new THREE.Mesh(new THREE.PlaneGeometry(14, 2.6), nameSign.mat); m.position.set(scx, 8.3, S.z0 - 0.2); m.rotation.y = Math.PI; add(m);
    B(14.4, 3, 0.4, mDark, scx, 8.3, S.z0 + 0.1); }
  const nameSign2 = signMat('DREAM MOTORS', '#0f172a', '#ffffff', 1024, 192, 'BUY • SELL • TRADE');
  { const m = new THREE.Mesh(new THREE.PlaneGeometry(14, 2.6), nameSign2.mat); m.position.set(scx, 8.3, S.z0 + 0.32); add(m); }
  // office partition (glass) at x=-58, door gap z 21.5..24.5
  const part = (za: number, zb: number) => {
    B(0.08, 3.6, zb - za, mGlass, -58, 2.0, (za + zb) / 2, undefined, false);
    colC(-58, (za + zb) / 2, 0.3, zb - za, 3.6, true);
    B(0.14, 3.7, 0.14, mFrame, -58, 2, za); B(0.14, 3.7, 0.14, mFrame, -58, 2, zb);
  };
  part(S.z0, 21.5); part(24.5, S.z1);
  B(0.2, 0.2, 9, mFrame, -58, 3.8, scz);
  // furniture: reception desk, computer desk, chairs, plants, lights
  const mDeskTop = std('#d8c2a0'), mChair = std('#2d3748');
  B(5, 1.0, 1.1, mWood, -67.5, 0.65, 21.5); B(5.2, 0.08, 1.3, mDeskTop, -67.5, 1.2, 21.5); colC(-67.5, 21.5, 5, 1.1, 1.2);
  B(1.0, 0.6, 0.05, mDark, -68.5, 1.55, 21.2); B(0.4, 0.04, 0.2, mDark, -68.5, 1.26, 21.6);
  B(3.6, 0.9, 1.2, mWood, COMPUTER.x, 0.6, 29.3); B(3.8, 0.08, 1.3, mDeskTop, COMPUTER.x, 1.1, 29.3); colC(COMPUTER.x, 29.3, 3.6, 1.2, 1.2);
  // monitor
  B(0.12, 0.3, 0.1, mDark, COMPUTER.x, 1.3, 29.2);
  const screenMat = new THREE.MeshStandardMaterial({ color: '#1e5fbf', emissive: '#2f7bff', emissiveIntensity: 0.9 });
  B(1.1, 0.68, 0.06, mDark, COMPUTER.x, 1.75, 29.3);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.58), screenMat); scr.position.set(COMPUTER.x, 1.75, 29.26); scr.rotation.y = Math.PI; add(scr);
  B(0.5, 0.03, 0.17, mDark, COMPUTER.x, 1.16, 28.9);
  B(0.5, 0.5, 0.5, mChair, COMPUTER.x, 0.55, 27.6); B(0.5, 0.7, 0.08, mChair, COMPUTER.x, 1.0, 27.3);
  for (const x of [-72.5, -71, -69.5]) { B(0.9, 0.45, 0.9, std('#5b6c8f'), x, 0.35, 26.5); }
  B(2.2, 0.06, 1.0, std('#9b2c2c'), -62, 0.13, 20);
  for (const [px, pz] of [[-74, 17], [-50.5, 17.2]]) { B(0.6, 0.6, 0.6, std('#7a5230'), px, 0.45, pz); const l = new THREE.Mesh(new THREE.IcosahedronGeometry(0.6, 0), std('#3f8a3f')); l.position.set(px, 1.3, pz); l.castShadow = true; add(l); }
  for (const x of [-70, -62, -54]) for (const z of [20, 26]) B(2.6, 0.08, 0.5, mLamp, x, 6.35, z, undefined, false);
  // customer-facing welcome sign on floor
  B(0.8, 0.9, 0.8, std('#0f172a'), -60.5, 0.6, 17.2);

  /* parking lot */
  const lotCx = (LOT_RECT.x0 + LOT_RECT.x1) / 2, lotCz = (LOT_RECT.z0 + LOT_RECT.z1) / 2;
  flat(LOT_RECT.x1 - LOT_RECT.x0 + 1, LOT_RECT.z1 - LOT_RECT.z0 + 1, mAsphalt, lotCx, 0.07, lotCz);
  flat(sw + 4, 17, mAsphalt, -62, 0.065, 38.5);
  flat(34, 8, mAsphalt, -31, 0.066, 38);
  const lotLines = new THREE.Group(); world.add(lotLines);
  const mLine = new THREE.MeshBasicMaterial({ color: '#f0f0f0' });
  const mLineOff = new THREE.MeshBasicMaterial({ color: '#555a62' });
  signPlane('PARKING • YOUR CARS', '#1d4ed8', '#ffffff', 7, 1.5, -31.5, 3.6, 14.4, Math.PI, 'List cars on the office computer');
  B(0.2, 3.6, 0.2, mMetal, -34.8, 1.8, 14.3); B(0.2, 3.6, 0.2, mMetal, -28.2, 1.8, 14.3);
  const setLotLevel = (n: number) => {
    lotLines.clear();
    for (let i = 0; i < 16; i++) {
      const s = lotSlot(i);
      const mat = i < n * 4 ? mLine : mLineOff;
      for (const dx of [-1.8, 1.8]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.02, 5.8), mat); m.position.set(s.x + dx, 0.08, s.z); lotLines.add(m); }
      const e = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.02, 0.1), mat); e.position.set(s.x, 0.08, s.z + 2.9); lotLines.add(e);
      if (i >= n * 4 && i % 4 === 0) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.7, 8), std('#ff7a1a')); cone.position.set(s.x - 1.8, 0.4, s.z - 2.9); lotLines.add(cone);
      }
    }
  };
  setLotLevel(1);

  /* ---------- GARAGE ---------- */
  const G0 = GARAGE, gcx = (G0.x0 + G0.x1) / 2, gcz = (G0.z0 + G0.z1) / 2, gw = G0.x1 - G0.x0, gd = G0.z1 - G0.z0;
  B(gw, 0.2, gd, std('#8b8f94', { roughness: 0.7 }), gcx, 0.1, gcz, undefined, false);
  const mGar = std('#c9ccd1');
  B(gw, 6.5, 0.4, mGar, gcx, 3.25, G0.z1 - 0.2); colC(gcx, G0.z1 - 0.2, gw, 0.4);
  B(0.4, 6.5, gd, mGar, G0.x0 + 0.2, 3.25, gcz); colC(G0.x0 + 0.2, gcz, 0.4, gd);
  B(0.4, 6.5, gd, mGar, G0.x1 - 0.2, 3.25, gcz); colC(G0.x1 - 0.2, gcz, 0.4, gd);
  for (const [a, b] of [[-75, -72], [-64, -60], [-52, -49]]) { B(b - a, 6.5, 0.5, std('#d83a2e'), (a + b) / 2, 3.25, G0.z0 + 0.25); colC((a + b) / 2, G0.z0 + 0.25, b - a, 0.5); }
  for (const [a, b] of [[-72, -64], [-60, -52]]) B(b - a, 2, 0.5, std('#d83a2e'), (a + b) / 2, 5.5, G0.z0 + 0.25);
  const roofG = B(gw + 1.2, 0.4, gd + 1.2, std('#4e545c'), gcx, 6.7, gcz);
  roofs.push({ obj: roofG, rect: { x0: G0.x0, x1: G0.x1, z0: G0.z0, z1: G0.z1 } });
  B(16, 2.6, 0.4, mDark, gcx, 8.2, G0.z0 + 0.1);
  signPlane('🔧 CAR REPAIR', '#0b1f3a', '#ffffff', 15.4, 2.3, gcx, 8.2, G0.z0 - 0.12, Math.PI, 'Dream Motors Service Centre');
  for (const x of [-68, -56]) {
    B(5.2, 0.3, 2.6, std('#3b4048'), x, 0.28, 53); B(5.2, 0.05, 0.2, std('#f5c518'), x, 0.46, 52);
  }
  for (let i = 0; i < 5; i++) B(1.4, 1.3, 0.7, std('#c0392b'), -73.5 + i * 1.5, 0.75, 59.4);
  for (let i = 0; i < 3; i++) { const t = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.25, 12), mDark); t.position.set(-50.8, 0.25 + i * 0.25, 57); t.castShadow = true; add(t); }
  for (const x of [-71.5, -64.5, -59.5, -52.5]) B(0.3, 0.3, 0.3, mLamp, x, 6.3, 52);
  // terminal kiosk
  B(0.9, 1.5, 0.6, std('#14213d'), TERMINAL.x, 0.85, TERMINAL.z, undefined, true);
  const tscr = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.5), new THREE.MeshStandardMaterial({ color: '#16a34a', emissive: '#22c55e', emissiveIntensity: 0.9 }));
  tscr.position.set(TERMINAL.x, 1.25, TERMINAL.z - 0.31); tscr.rotation.y = Math.PI; add(tscr);
  signPlane('REPAIR', '#16a34a', '#ffffff', 1.3, 0.4, TERMINAL.x, 1.8, TERMINAL.z - 0.31, Math.PI);
  colC(TERMINAL.x, TERMINAL.z, 0.9, 0.6, 1.6);
  const mech = buildPerson({ shirt: '#1d4ed8', pants: '#1e293b', hair: '#3b2a1a' });
  mech.position.set(-65.5, 0.12, 56.5); mech.rotation.y = Math.PI * 0.8; add(mech);
  // yard sign
  signPlane('REPAIR GARAGE →', '#1d4ed8', '#fff', 5, 1.2, -62, 3.2, 41, Math.PI, undefined);

  /* ---------- USED CAR MARKET ---------- */
  flat(76, 70, mAsphalt, 50, 0.07, 46);
  B(76, 0.5, 0.3, std('#6b7280'), 50, 0.3, 11.8);
  { const s = signMat('BUDGET WHEELS', '#b91c1c', '#ffffff', 512, 160, 'USED CARS • CHEAP DEALS');
    const m = new THREE.Mesh(new THREE.PlaneGeometry(14, 4.3), s.mat); m.position.set(50, 8, 12.8); add(m);
    const m2 = m.clone(); m2.position.z = 12.4; m2.rotation.y = Math.PI; add(m2);
    B(0.4, 8, 0.4, mMetal, 43.5, 4, 12.6); B(0.4, 8, 0.4, mMetal, 56.5, 4, 12.6); }
  B(10, 3.6, 6, std('#d6c9a8'), 50, 1.8, 84); colC(50, 84, 10, 6, 3.6);
  B(10.6, 0.3, 6.6, std('#7a2e1e'), 50, 3.7, 84);
  signPlane('OFFICE', '#1e293b', '#fff', 3, 0.8, 50, 2.6, 80.9, Math.PI);
  for (let i = 0; i < 24; i++) { // pennant string
    const m = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.7, 3), std(['#ef4444', '#facc15', '#3b82f6', '#22c55e'][i % 4]));
    m.position.set(14 + i * 3.2, 5.2 - Math.sin((i / 24) * Math.PI) * -0.1, 12.5); m.rotation.z = Math.PI; add(m);
  }

  /* ---------- LUXURY STREET ---------- */
  flat(84, 24, std('#d6d2c8', { roughness: 0.4 }), -50, 0.07, -64);
  const shop = (cx: number, cz: number, w: number, d: number, h: number, wall: string, name: string, bg: string, fg: string, sub?: string, accent?: string) => {
    B(w, h, d, std(wall), cx, h / 2, cz); colC(cx, cz, w, d, h);
    const gl = new THREE.MeshStandardMaterial({ color: '#1f2e3d', emissive: '#ffd9a0', emissiveIntensity: 0, roughness: 0.1, metalness: 0.6 });
    winMats.push(gl);
    const gm = new THREE.Mesh(new THREE.BoxGeometry(w - 3, 3.8, 0.15), gl); gm.position.set(cx, 2.3, cz + d / 2 + 0.05); add(gm);
    B(w + 1, 0.5, 2, std(wall), cx, h + 0.25, cz + 0.5);
    const s = signMat(name, bg, fg, 1024, 160, sub); if (accent) drawSign(s.cv, name, bg, fg, sub, accent); s.t.needsUpdate = true;
    const sp = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.7, w * 0.7 * 0.156), s.mat); sp.position.set(cx, h - 1.3, cz + d / 2 + 0.12); add(sp);
  };
  shop(-68, -80, 30, 12, 7.5, '#2a2a30', 'PRESTIGE MOTORS', '#0b0b0f', '#e8c766', 'LUXURY • PERFORMANCE', '#e8c766');
  shop(-32, -80, 30, 12, 7.5, '#d9d9de', 'ELITE AUTOS', '#111827', '#ffffff', 'SPORTS & SUPERCARS', '#06b6d4');
  signPlane('LUXURY CAR STREET', '#1c1917', '#e8c766', 16, 2.4, -50, 9.5, -9.5, 0, 'VIP LICENSE REQUIRED');
  B(0.5, 9, 0.5, mMetal, -58, 4.5, -9.5); B(0.5, 9, 0.5, mMetal, -42, 4.5, -9.5);
  for (let i = 0; i < 12; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.9, 8), std('#e8c766', { metalness: 0.8, roughness: 0.3 })); b.position.set(-88 + i * 7, 0.5, -54); add(b); }

  /* ---------- NEW CAR DEALERSHIPS ---------- */
  flat(82, 44, mAsphalt, 50, 0.07, -57);
  shop(26, -82, 22, 12, 6.5, '#e8ecf1', 'AUTO WORLD', '#0f172a', '#ffffff', 'NEW CARS', '#38bdf8');
  shop(52, -82, 22, 12, 6.5, '#f1e4e4', 'CAR ZONE', '#b91c1c', '#ffffff', 'SUV • PICKUP', '#fde047');
  shop(78, -82, 22, 12, 6.5, '#e6eaf5', 'SPEED CARS', '#1d4ed8', '#ffffff', 'VANS • BUSES • SPORTS', '#f97316');

  /* ---------- CITY CENTRE (east) ---------- */
  const palette = ['#c8ccd2', '#b7c3cf', '#d8c8b0', '#a9b4c2', '#cfd6de', '#c2b8a8'];
  for (const zc of [50, -50]) {
    for (const x of [132, 156, 180]) for (const z of [zc - 28, zc, zc + 28]) {
      if (zc === 50 && x === 156 && z === 50) continue;
      building(x, z, 16, 16, 20 + Math.floor(R() * 42), palette[Math.floor(R() * palette.length)]);
    }
  }
  // plaza + fountain
  flat(26, 26, std('#d8d2c4'), 156, 0.08, 50);
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(5, 5.4, 0.9, 20), std('#cbd0d6')); basin.position.set(156, 0.45, 50); add(basin);
  const water = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.6, 0.05, 20), new THREE.MeshStandardMaterial({ color: '#3aa6d9', emissive: '#1b6ea8', emissiveIntensity: 0.3, roughness: 0.1 })); water.position.set(156, 0.9, 50); add(water);
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.6, 3, 10), std('#cbd0d6')); col.position.set(156, 1.8, 50); add(col);
  circles.push({ x: 156, z: 50, r: 5.4 });
  const shopNames = [['CAFÉ AROMA', '#7c2d12'], ['MART 24', '#15803d'], ['PIZZA HUB', '#b91c1c'], ['CITY BANK', '#1e3a8a'], ['PHARMACY', '#0f766e'], ['FIT GYM', '#6d28d9'], ['BOOKS', '#92400e'], ['SUSHI BAR', '#be123c']];
  let si = 0;
  for (const z of [14, 46, 62, 78, -14, -30, -62, -78]) {
    const [nm, colr] = shopNames[si++];
    const s = building(115, z, 10, 12, 6, '#e5e0d6');
    s.castShadow = true;
    signPlane(nm, colr, '#ffffff', 8, 1.6, 109.8, 4.6, z, -Math.PI / 2);
    B(0.8, 0.25, 8, std(colr), 109.5, 3.3, z, undefined, false);
  }

  /* ---------- RESIDENTIAL (instanced houses) ---------- */
  const houseSpots: { x: number; z: number; rot: number }[] = [];
  const resBlocks: [number, number][] = [[-50, -150], [50, -150], [-50, 150], [50, 150], [-150, -150], [150, -150], [-150, 150], [150, 150]];
  for (const [cx, cz] of resBlocks) for (const dx of [-30, -10, 10, 30]) for (const sgn of [-1, 1]) {
    houseSpots.push({ x: cx + dx, z: cz + sgn * 30, rot: sgn < 0 ? Math.PI : 0 });
  }
  {
    const n = houseSpots.length;
    const wTex = texFor(wm.t, 0.85, 0.35), eTex = texFor(we.t, 0.85, 0.35);
    const hm = new THREE.MeshStandardMaterial({ color: '#ffffff', map: wTex, emissiveMap: eTex, emissive: new THREE.Color('#ffd9a0'), emissiveIntensity: 0, roughness: 0.85 });
    winMats.push(hm);
    const bodyG = new THREE.BoxGeometry(8, 4.5, 7); bodyG.translate(0, 2.25, 0);
    const roofG2 = new THREE.ConeGeometry(5.9, 2.6, 4); roofG2.rotateY(Math.PI / 4); roofG2.translate(0, 5.8, 0);
    const doorG = new THREE.BoxGeometry(1.1, 2.1, 0.14); doorG.translate(0, 1.05, 3.55);
    const bodies = new THREE.InstancedMesh(bodyG, hm, n);
    const roofsI = new THREE.InstancedMesh(roofG2, std('#8c3b2a'), n);
    const doors = new THREE.InstancedMesh(doorG, std('#5a3a1e'), n);
    const dummy = new THREE.Object3D();
    const pal = ['#f2e6d0', '#e8d5b5', '#d9e4ea', '#e9d1d1', '#dfe8d2', '#f4efe6', '#cfd8e8'];
    const rpal = ['#8c3b2a', '#4b5563', '#7c2d12', '#334155', '#6b2c2c'];
    houseSpots.forEach((h, i) => {
      dummy.position.set(h.x, 0, h.z); dummy.rotation.set(0, h.rot, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
      bodies.setMatrixAt(i, dummy.matrix); doors.setMatrixAt(i, dummy.matrix);
      bodies.setColorAt(i, new THREE.Color(pal[i % pal.length]));
      dummy.scale.set(1, 1, 0.85); dummy.updateMatrix();
      roofsI.setMatrixAt(i, dummy.matrix); roofsI.setColorAt(i, new THREE.Color(rpal[(i * 3) % rpal.length]));
      boxes.push({ x0: h.x - 4, x1: h.x + 4, z0: h.z - 3.5, z1: h.z + 3.5, h: 5 });
    });
    for (const m of [bodies, roofsI, doors]) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; add(m); }
  }

  /* ---------- PROPERTIES ---------- */
  const propSign: World['propSign'] = {};
  const propSigns: Record<string, { cv: HTMLCanvasElement; t: THREE.CanvasTexture; glow?: THREE.Mesh[] }> = {};
  const propStuff: Record<string, THREE.Group> = {};
  for (const p of PROPS) {
    const face = p.id === 'west' ? -1 : 1;
    flat(30, 24, mAsphalt, p.x, 0.07, p.z);
    const og = new THREE.Group(); world.add(og); propStuff[p.id] = og;
    if (p.id !== 'annex') {
      const bz = p.z - face * 6;
      B(22, 7, 10, std('#dfe3e8'), p.x, 3.5, bz); colC(p.x, bz, 22, 10, 7);
      const gl = new THREE.MeshStandardMaterial({ color: '#1f2e3d', emissive: '#ffd9a0', emissiveIntensity: 0, roughness: 0.1, metalness: 0.6 });
      winMats.push(gl);
      const gm = new THREE.Mesh(new THREE.BoxGeometry(18, 3.6, 0.15), gl); gm.position.set(p.x, 2.2, bz + face * 5.05); add(gm);
    } else {
      for (let i = -7; i <= 7; i++) { B(0.15, 1.4, 0.15, mMetal, p.x + i * 2, 0.8, p.z - 12, undefined, false); B(0.15, 1.4, 0.15, mMetal, p.x + i * 2, 0.8, p.z + 12, undefined, false); }
    }
    const sx = p.x, sz = p.z + face * (p.id === 'annex' ? 11 : 11.5);
    B(0.2, 3.2, 0.2, mMetal, sx - 3, 1.6, sz); B(0.2, 3.2, 0.2, mMetal, sx + 3, 1.6, sz);
    const s = signMat('FOR SALE', '#b91c1c', '#ffffff', 512, 192, '');
    const m = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 2.4), s.mat); m.position.set(sx, 3.4, sz); m.rotation.y = face > 0 ? 0 : Math.PI; add(m);
    const m2 = m.clone(); m2.rotation.y += Math.PI; m2.position.z += face > 0 ? -0.05 : 0.05; add(m2);
    propSigns[p.id] = { cv: s.cv, t: s.t };
    propSign[p.id] = { x: sx, z: sz };
    drawSign(s.cv, 'FOR SALE', '#b91c1c', '#fff', `${p.name} — ${p.price.toLocaleString()}`); s.t.needsUpdate = true;
    og.visible = true;
  }
  const setPropOwned = (id: string, owned: boolean, name: string) => {
    const s = propSigns[id]; const p = PROPS.find((q) => q.id === id)!;
    if (!s) return;
    if (owned) drawSign(s.cv, name.toUpperCase(), '#0f172a', '#ffffff', p.name, '#22c55e');
    else drawSign(s.cv, 'FOR SALE', '#b91c1c', '#fff', `${p.name} — ${p.price.toLocaleString()}`);
    s.t.needsUpdate = true;
  };
  const setDealerName = (name: string) => {
    for (const s of [nameSign, nameSign2]) { drawSign(s.cv, name.toUpperCase(), '#0f172a', '#ffffff', 'BUY • SELL • TRADE'); s.t.needsUpdate = true; }
  };

  /* ---------- BUS SHELTERS ---------- */
  const mShelter = std('#2b6cb0', { metalness: 0.4 });
  const shelter = (st: BusStop) => {
    const g = new THREE.Group();
    g.position.set(st.x, 0.1, st.z);
    g.rotation.y = st.axis === 'x' ? (st.side > 0 ? Math.PI : 0) : (st.side > 0 ? -Math.PI / 2 : Math.PI / 2);
    B(4.2, 0.12, 2, mShelter, 0, 2.6, 0, g);
    B(4.2, 2.5, 0.06, mGlass, 0, 1.3, -0.9, g, false);
    B(0.06, 2.5, 1.8, mGlass, -2.05, 1.3, 0, g, false); B(0.06, 2.5, 1.8, mGlass, 2.05, 1.3, 0, g, false);
    for (const x of [-2.05, 2.05]) for (const z of [-0.9, 0.9]) B(0.08, 2.6, 0.08, mShelter, x, 1.3, z, g);
    B(2.6, 0.1, 0.5, mWood, 0, 0.5, -0.55, g); B(2.6, 0.05, 0.3, mWood, 0, 0.9, -0.8, g);
    B(0.1, 3.4, 0.1, mMetal, 2.8, 1.7, 0.3, g);
    const s = signMat('🚌 BUS', '#1d4ed8', '#ffffff', 256, 160, st.name);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.95), s.mat); m.position.set(2.8, 3.1, 0.38); g.add(m);
    const m2 = m.clone(); m2.position.z = 0.22; m2.rotation.y = Math.PI; g.add(m2);
    world.add(g);
  };
  BUS_STOPS.forEach(shelter);

  /* ---------- street lights (instanced) ---------- */
  const lightPos: [number, number][] = [];
  const near = (v: number) => ROADS.some((r) => Math.abs(v - r) < 12);
  for (const c of ROADS) for (let t = -105; t <= 105; t += 30) {
    for (const s of [-1, 1]) {
      if (!near(t)) { lightPos.push([t, c + s * 8]); lightPos.push([c + s * 8, t]); }
    }
  }
  {
    const poleG = new THREE.CylinderGeometry(0.1, 0.14, 7, 6); poleG.translate(0, 3.5, 0);
    const armG = new THREE.BoxGeometry(1.6, 0.12, 0.12); armG.translate(0.7, 7, 0);
    const lampG = new THREE.BoxGeometry(0.8, 0.14, 0.35); lampG.translate(1.4, 6.93, 0);
    const poles = new THREE.InstancedMesh(poleG, mMetal, lightPos.length);
    const arms = new THREE.InstancedMesh(armG, mMetal, lightPos.length);
    const lamps = new THREE.InstancedMesh(lampG, mLamp, lightPos.length);
    const d = new THREE.Object3D();
    lightPos.forEach(([x, z], i) => {
      d.position.set(x, 0, z);
      // arm points toward the road
      const toRoad = ROADS.reduce((b, r) => (Math.abs(x - r) < Math.abs(x - b) ? r : b), ROADS[0]);
      const toRoadZ = ROADS.reduce((b, r) => (Math.abs(z - r) < Math.abs(z - b) ? r : b), ROADS[0]);
      const alongX = Math.abs(z - toRoadZ) < Math.abs(x - toRoad);
      d.rotation.y = alongX ? (z > toRoadZ ? Math.PI / 2 : -Math.PI / 2) : (x > toRoad ? Math.PI : 0);
      d.updateMatrix();
      poles.setMatrixAt(i, d.matrix); arms.setMatrixAt(i, d.matrix); lamps.setMatrixAt(i, d.matrix);
    });
    poles.castShadow = true;
    for (const m of [poles, arms, lamps]) { m.frustumCulled = false; add(m); }
  }

  /* ---------- trees (instanced, scattered) ---------- */
  {
    const spots: { x: number; z: number; s: number }[] = [];
    const blocked = (x: number, z: number) =>
      boxes.some((b) => x > b.x0 - 3 && x < b.x1 + 3 && z > b.z0 - 3 && z < b.z1 + 3) ||
      KEEP_CLEAR.some((r) => inRect(r, x, z)) || circles.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + 3) ||
      BUS_STOPS.some((s) => Math.hypot(s.x - x, s.z - z) < 6) || Math.hypot(x - 156, z - 50) < 15 ||
      PROPS.some((p) => Math.abs(p.x - x) < 17 && Math.abs(p.z - z) < 15);
    for (const cx of [-150, -50, 50, 150]) for (const cz of [-150, -50, 50, 150]) {
      for (let i = 0; i < 26; i++) {
        const x = cx + (R() - 0.5) * 78, z = cz + (R() - 0.5) * 78;
        if (!blocked(x, z)) spots.push({ x, z, s: 0.8 + R() * 0.7 });
      }
    }
    const n = spots.length;
    const trunkG = new THREE.CylinderGeometry(0.2, 0.3, 2.6, 6); trunkG.translate(0, 1.3, 0);
    const leafG = new THREE.IcosahedronGeometry(1.7, 0); leafG.translate(0, 3.6, 0);
    const leaf2G = new THREE.IcosahedronGeometry(1.2, 0); leaf2G.translate(0.2, 5.0, 0);
    const trunks = new THREE.InstancedMesh(trunkG, std('#5b4030'), n);
    const leaves = new THREE.InstancedMesh(leafG, std('#ffffff', { flatShading: true }), n);
    const leaves2 = new THREE.InstancedMesh(leaf2G, std('#ffffff', { flatShading: true }), n);
    const d = new THREE.Object3D();
    const greens = ['#3f8a3f', '#4a9a45', '#2f7a3a', '#5aa650', '#6aa84f'];
    spots.forEach((s, i) => {
      d.position.set(s.x, 0, s.z); d.rotation.y = R() * 6; d.scale.setScalar(s.s); d.updateMatrix();
      trunks.setMatrixAt(i, d.matrix); leaves.setMatrixAt(i, d.matrix); leaves2.setMatrixAt(i, d.matrix);
      const c = new THREE.Color(greens[i % greens.length]);
      leaves.setColorAt(i, c); leaves2.setColorAt(i, c);
      circles.push({ x: s.x, z: s.z, r: 0.45 * s.s });
    });
    for (const m of [trunks, leaves, leaves2]) { m.castShadow = true; m.frustumCulled = false; add(m); }
  }

  /* ---------- update (time of day) ---------- */
  const skyDay = new THREE.Color('#8ec9ff'), skyDusk = new THREE.Color('#ff9a62'), skyNight = new THREE.Color('#050a18');
  const tmp = new THREE.Color();
  const cHemiDay = new THREE.Color('#bcd4ff'), cHemiNight = new THREE.Color('#33407a');
  const cSunDay = new THREE.Color('#fff3dd'), cSunNight = new THREE.Color('#9db6ff'), cSunDusk = new THREE.Color('#ffb070');
  const cCloudDay = new THREE.Color('#ffffff'), cCloudNight = new THREE.Color('#2a3350');
  const vSd = new THREE.Vector3(), vSun = new THREE.Vector3();
  const bg = scene.background as THREE.Color;
  const fog = scene.fog as THREE.Fog;
  const world_: World = {
    boxes, circles, roofs, night: 0, propSign,
    setLotLevel, setPropOwned, setDealerName, sun,
    setShadowSize(n) { sun.shadow.mapSize.set(n, n); sun.shadow.map?.dispose(); (sun.shadow as any).map = null; },
    update(hours, dt, cam, focus) {
      const a = ((hours - 6) / 12) * Math.PI;
      const s = Math.sin(a);
      const day = THREE.MathUtils.clamp((s + 0.12) / 0.45, 0, 1);
      const dusk = THREE.MathUtils.clamp(1 - Math.abs(s) / 0.32, 0, 1);
      const night = 1 - day;
      world_.night = night;
      tmp.copy(skyNight).lerp(skyDay, day).lerp(skyDusk, dusk * 0.55);
      bg.copy(tmp); fog.color.copy(tmp);
      const sd = vSd.set(Math.cos(a) * 0.85, Math.max(0.0001, Math.abs(s)) + 0.05, 0.4).normalize();
      const flipped = s < -0.05;
      sun.position.copy(focus).addScaledVector(sd, 110);
      sun.target.position.copy(focus);
      sun.intensity = flipped ? 0.45 * night : 2.4 * day + 0.15;
      sun.color.copy(flipped ? cSunNight : cSunDay).lerp(cSunDusk, dusk * 0.7);
      hemi.intensity = 0.2 + day * 0.8;
      hemi.color.copy(cHemiDay).lerp(cHemiNight, night);
      const sunDir = vSun.set(Math.cos(a) * 0.85, s, 0.4).normalize();
      skyG.position.copy(cam);
      sunMesh.position.copy(sunDir).multiplyScalar(380);
      moonMesh.position.copy(sunDir).multiplyScalar(-380);
      starMat.opacity = night * 0.95;
      cloudMat.color.copy(cCloudDay).lerp(cCloudNight, night * 0.85);
      cloudMat.opacity = 0.9 - night * 0.25;
      for (const c of clouds) { c.position.x += dt * 1.4; if (c.position.x > 380) c.position.x = -380; }
      for (const m of winMats) m.emissiveIntensity = night * 1.1;
      for (const m of lampMats) m.emissiveIntensity = 0.3 + night * 2.2;
      matHead.emissiveIntensity = 0.15 + night * 1.3;
      matTail.emissiveIntensity = 0.25 + night * 0.9;
      showLight.intensity = night * 22 + 2; garLight.intensity = night * 22 + 2;
      screenMat.emissiveIntensity = 0.7 + night * 0.4;
    },
  };
  return world_;
}
