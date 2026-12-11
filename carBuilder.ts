import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Body, Dmg } from './data';

export interface Dims {
  L: number; W: number; c: number; hh: number; bh: number; rh: number; th: number;
  xf: number; xr: number; ws: number; rs: number; wr: number; winFrac: number;
  open?: boolean; segWin?: boolean;
}

const PRE: Record<Body, Dims> = {
  mini: { L: 3.3, W: 1.55, c: 0.2, hh: 0.82, bh: 0.95, rh: 1.5, th: 0.95, xf: 0.77, xr: 0.03, ws: 0.6, rs: 0.35, wr: 0.27, winFrac: 1 },
  hatch: { L: 3.9, W: 1.7, c: 0.2, hh: 0.85, bh: 1.0, rh: 1.48, th: 1.0, xf: 0.755, xr: 0.03, ws: 0.8, rs: 0.45, wr: 0.3, winFrac: 1 },
  sedan: { L: 4.6, W: 1.8, c: 0.2, hh: 0.88, bh: 1.0, rh: 1.45, th: 0.98, xf: 0.73, xr: 0.2, ws: 0.95, rs: 0.7, wr: 0.33, winFrac: 1 },
  wagon: { L: 4.7, W: 1.8, c: 0.2, hh: 0.88, bh: 1.0, rh: 1.5, th: 1.0, xf: 0.73, xr: 0.03, ws: 0.95, rs: 0.35, wr: 0.33, winFrac: 1 },
  coupe: { L: 4.4, W: 1.82, c: 0.18, hh: 0.78, bh: 0.92, rh: 1.34, th: 0.92, xf: 0.7, xr: 0.22, ws: 1.05, rs: 0.75, wr: 0.33, winFrac: 1 },
  sport: { L: 4.3, W: 1.92, c: 0.14, hh: 0.66, bh: 0.8, rh: 1.2, th: 0.82, xf: 0.62, xr: 0.18, ws: 1.2, rs: 0.5, wr: 0.34, winFrac: 1 },
  super: { L: 4.5, W: 2.0, c: 0.12, hh: 0.58, bh: 0.75, rh: 1.1, th: 0.8, xf: 0.6, xr: 0.18, ws: 1.3, rs: 0.5, wr: 0.35, winFrac: 1 },
  suv: { L: 4.6, W: 1.9, c: 0.28, hh: 1.1, bh: 1.28, rh: 1.82, th: 1.28, xf: 0.75, xr: 0.03, ws: 0.75, rs: 0.3, wr: 0.4, winFrac: 1 },
  pickup: { L: 5.3, W: 1.95, c: 0.3, hh: 1.08, bh: 1.25, rh: 1.8, th: 1.08, xf: 0.72, xr: 0.42, ws: 0.7, rs: 0.12, wr: 0.4, winFrac: 1 },
  van: { L: 4.9, W: 1.95, c: 0.25, hh: 1.1, bh: 1.3, rh: 2.1, th: 1.3, xf: 0.8, xr: 0.02, ws: 0.5, rs: 0.05, wr: 0.35, winFrac: 1 },
  bus: { L: 9, W: 2.5, c: 0.35, hh: 1.15, bh: 1.15, rh: 3.1, th: 1.15, xf: 0.97, xr: 0.02, ws: 0.15, rs: 0.1, wr: 0.5, winFrac: 1, segWin: true },
  truck: { L: 6.2, W: 2.2, c: 0.4, hh: 1.3, bh: 1.5, rh: 2.35, th: 0.95, xf: 0.96, xr: 0.7, ws: 0.45, rs: 0.05, wr: 0.45, winFrac: 1 },
  limo: { L: 6.6, W: 1.85, c: 0.2, hh: 0.9, bh: 1.0, rh: 1.45, th: 1.0, xf: 0.76, xr: 0.12, ws: 0.95, rs: 0.6, wr: 0.33, winFrac: 1 },
  spider: { L: 4.2, W: 1.9, c: 0.14, hh: 0.68, bh: 0.82, rh: 1.05, th: 0.82, xf: 0.6, xr: 0.35, ws: 0.45, rs: 0.2, wr: 0.34, winFrac: 1, open: true },
};

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hashStr(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/* shared materials (night lights toggled from world) */
export const matHead = new THREE.MeshStandardMaterial({ color: '#fffbe6', emissive: '#ffe9a8', emissiveIntensity: 0.15 });
export const matTail = new THREE.MeshStandardMaterial({ color: '#a01010', emissive: '#ff1010', emissiveIntensity: 0.25 });
const matTrim = new THREE.MeshStandardMaterial({ color: '#16181b', roughness: 0.7, metalness: 0.2 });
const matWheel = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
const matSign = new THREE.MeshStandardMaterial({ color: '#ffd27a', emissive: '#ffaa22', emissiveIntensity: 0.7 });
const matCrack = new THREE.MeshBasicMaterial({ color: '#eef8ff', transparent: true, opacity: 0.9 });
const colMats = new Map<string, THREE.MeshStandardMaterial>();
const colMat = (c: string) => {
  let m = colMats.get(c);
  if (!m) { m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, metalness: 0.1 }); colMats.set(c, m); }
  return m;
};

function bx(w: number, h: number, d: number, x: number, y: number, z: number, rz = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  return g;
}

const wheelCache = new Map<number, THREE.BufferGeometry>();
function wheelGeo(wr: number) {
  const key = Math.round(wr * 100);
  let g = wheelCache.get(key);
  if (g) return g;
  const tire = new THREE.CylinderGeometry(wr, wr, 0.27, 14);
  tire.rotateX(Math.PI / 2);
  const rim = new THREE.CylinderGeometry(wr * 0.62, wr * 0.62, 0.285, 10);
  rim.rotateX(Math.PI / 2);
  const paintCol = (geo: THREE.BufferGeometry, c: THREE.Color) => {
    const n = geo.attributes.position.count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
    geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  };
  paintCol(tire, new THREE.Color('#141414'));
  paintCol(rim, new THREE.Color('#b9bcc2'));
  g = mergeGeometries([tire, rim])!;
  wheelCache.set(key, g);
  return g;
}

function quad(p: THREE.Vector3[]) {
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array(12);
  p.forEach((v, i) => { pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z; });
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.computeVertexNormals();
  return g;
}

function slopedGlass(ax: number, ay: number, bx_: number, by: number, hw: number, outSign: 1 | -1) {
  const dx = bx_ - ax, dy = by - ay, len = Math.hypot(dx, dy);
  const nx = (outSign * dy) / len, ny = (-outSign * dx) / len;
  const o = 0.012;
  const P = (t: number) => [ax + dx * t + nx * o, ay + dy * t + ny * o];
  const a = P(0.08), b = P(0.92);
  return quad([
    new THREE.Vector3(a[0], a[1], -hw), new THREE.Vector3(a[0], a[1], hw),
    new THREE.Vector3(b[0], b[1], hw), new THREE.Vector3(b[0], b[1], -hw),
  ]);
}

export interface CarSpec { body: Body; color: string; extras: string[]; o: Record<string, number | boolean> }

export function buildCar(m: CarSpec, dmg: Dmg, seed: number): THREE.Group {
  const d: Dims = { ...PRE[m.body], ...(m.o as Partial<Dims>) };
  const ex = m.extras || [];
  const has = (k: string) => ex.includes(k);
  const getEx = (k: string) => ex.find((x) => x.startsWith(k + ':'))?.split(':')[1];
  const lift = has('lift');
  if (lift) { d.wr += 0.08; d.c += 0.12; }
  const yo = lift ? 0.12 : 0;
  const { L, W, c, hh, bh, rh, th } = d;
  const x0 = -L / 2, x1 = L / 2;
  const xf = x0 + d.xf * L, xr = x0 + d.xr * L;

  const root = new THREE.Group();
  const inner = new THREE.Group();
  inner.rotation.y = -Math.PI / 2;
  root.add(inner);
  const bodyG = new THREE.Group();
  bodyG.position.y = yo;
  inner.add(bodyG);

  const paint = new THREE.MeshStandardMaterial({ color: m.color, metalness: 0.35, roughness: 0.4 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#1d2b38', metalness: 0.7, roughness: 0.12, side: THREE.DoubleSide });

  /* lower body */
  const pts: [number, number][] = [[x0, c], [x1, c], [x1, hh - 0.15], [x1 - 0.2, hh], [xf, bh], [xr, bh]];
  if (Math.abs(bh - th) > 0.03) pts.push([xr, th]);
  if (xr - x0 > 0.3) pts.push([x0 + 0.1, th]);
  pts.push([x0, th - 0.1]);
  const sh = new THREE.Shape();
  pts.forEach(([x, y], i) => (i ? sh.lineTo(x, y) : sh.moveTo(x, y)));
  sh.closePath();
  const bg = new THREE.ExtrudeGeometry(sh, { depth: W - 0.1, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 1, steps: 1, curveSegments: 1 });
  bg.translate(0, 0, -(W - 0.1) / 2);
  const body = new THREE.Mesh(bg, paint);
  body.castShadow = true;
  bodyG.add(body);

  /* cabin */
  const boxy = m.body === 'bus' || m.body === 'van' || m.body === 'truck';
  const Wc = boxy ? W * 0.96 : W * 0.9;
  const A = xr, B = xf;
  let C = xf - d.ws, D = xr + d.rs;
  if (D > C - 0.1) { const mid = (C + D) / 2; C = mid + 0.05; D = mid - 0.05; }
  const glass: THREE.BufferGeometry[] = [];
  if (!d.open) {
    const cs = new THREE.Shape();
    cs.moveTo(A, bh - 0.02); cs.lineTo(B, bh - 0.02); cs.lineTo(C, rh); cs.lineTo(D, rh); cs.closePath();
    const cg = new THREE.ExtrudeGeometry(cs, { depth: Wc, bevelEnabled: false, curveSegments: 1 });
    cg.translate(0, 0, -Wc / 2);
    const shell = new THREE.Mesh(cg, paint);
    shell.castShadow = true;
    bodyG.add(shell);

    const shapes: THREE.Shape[] = [];
    if (d.segWin) {
      const n = Math.max(3, Math.floor((B - A) / 1.5));
      const seg = (B - A - 0.5) / n;
      for (let i = 0; i < n; i++) {
        const sx = A + 0.3 + i * seg + 0.1, ex2 = A + 0.3 + (i + 1) * seg - 0.1;
        const s = new THREE.Shape();
        s.moveTo(sx, bh + 0.4); s.lineTo(ex2, bh + 0.4); s.lineTo(ex2, rh - 0.3); s.lineTo(sx, rh - 0.3); s.closePath();
        shapes.push(s);
      }
    } else {
      const xl = B - d.winFrac * (B - A);
      const q: [number, number][] = [[Math.max(A, xl), bh], [B, bh], [C, rh], [Math.max(D, xl), rh]];
      const cx = q.reduce((a, p) => a + p[0], 0) / 4, cy = q.reduce((a, p) => a + p[1], 0) / 4;
      const sx = boxy ? 0.94 : 0.9, sy = boxy ? 0.7 : 0.74;
      const s = new THREE.Shape();
      q.forEach((p, i) => {
        const X = cx + (p[0] - cx) * sx, Y = cy + (p[1] - cy) * sy;
        if (i) s.lineTo(X, Y); else s.moveTo(X, Y);
      });
      s.closePath();
      shapes.push(s);
    }
    for (const s of shapes) {
      const g1 = new THREE.ShapeGeometry(s); g1.translate(0, 0, Wc / 2 + 0.006);
      const g2 = new THREE.ShapeGeometry(s); g2.translate(0, 0, -Wc / 2 - 0.006);
      glass.push(g1, g2);
    }
    glass.push(slopedGlass(B, bh, C, rh, Wc / 2 - 0.1, 1));
    if (m.body !== 'truck') glass.push(slopedGlass(A, bh, D, rh, Wc / 2 - 0.1, -1));
  } else {
    glass.push(slopedGlass(B, bh, C, rh, W / 2 - 0.22, 1));
  }
  const glassMesh = new THREE.Mesh(mergeGeometries(glass)!, glassMat);
  bodyG.add(glassMesh);

  /* trim (dark parts) */
  const trim: THREE.BufferGeometry[] = [
    bx(L * 0.92, 0.12, W * 0.8, 0, c + 0.06, 0),
    bx(0.22, 0.28, W * 0.97, x1 - 0.04, c + 0.2, 0),
    bx(0.22, 0.28, W * 0.97, x0 + 0.04, c + 0.2, 0),
    bx(L * 0.5, 0.08, W + 0.02, (xf + xr) / 2, c + 0.06, 0),
    bx(0.06, 0.2, W * 0.45, x1 + 0.02, hh - 0.2, 0),
  ];
  const axF = x1 - Math.max(0.7, L * 0.19), axR = x0 + Math.max(0.65, L * 0.17);
  for (const ax of [axF, axR]) {
    for (const s of [-1, 1]) {
      const a = new THREE.CircleGeometry(d.wr + 0.06, 14, 0, Math.PI);
      if (s < 0) a.rotateY(Math.PI);
      a.translate(ax, d.wr, s * (W / 2 + 0.004));
      trim.push(a);
    }
  }
  if (m.body === 'pickup') trim.push(bx(xr - x0 - 0.3, 0.02, W - 0.34, (x0 + xr) / 2 + 0.02, th + 0.05, 0));
  if (d.open) {
    for (const s of [-1, 1]) {
      trim.push(bx(0.5, 0.12, 0.45, xf - 1.0, bh - 0.02, s * 0.45));
      trim.push(bx(0.1, 0.45, 0.45, xf - 1.3, bh + 0.2, s * 0.45));
    }
  }
  if (has('rack')) {
    for (const s of [-1, 1]) trim.push(bx(Math.max(0.3, (C - D) * 0.9), 0.04, 0.05, (C + D) / 2, rh + 0.07, s * (Wc / 2 - 0.12)));
    for (const t of [-0.35, 0, 0.35]) trim.push(bx(0.05, 0.05, Wc * 0.85, (C + D) / 2 + t * (C - D), rh + 0.07, 0));
  }
  if (has('scoop')) trim.push(bx(0.5, 0.08, 0.45, (x1 - 0.2 + xf) / 2, (hh + bh) / 2 + 0.1, 0));
  if (has('bullbar')) {
    for (const s of [-1, 1]) trim.push(bx(0.05, 0.55, 0.05, x1 + 0.15, c + 0.45, s * W * 0.28));
    trim.push(bx(0.05, 0.05, W * 0.6, x1 + 0.15, c + 0.72, 0));
  }
  if (has('spoiler') || has('wing')) {
    const hgt = has('wing') ? 0.5 : 0.3;
    for (const s of [-1, 1]) trim.push(bx(0.06, hgt, 0.06, x0 + 0.32, th + hgt / 2, s * W * 0.3));
  }
  const trimMesh = new THREE.Mesh(mergeGeometries(trim)!, matTrim);
  bodyG.add(trimMesh);
  trimMesh.castShadow = true;

  /* lights */
  const hy = Math.max(hh - 0.14, c + 0.3);
  const heads = mergeGeometries([bx(0.05, 0.13, 0.3, x1 + 0.012, hy, W / 2 - 0.32), bx(0.05, 0.13, 0.3, x1 + 0.012, hy, -(W / 2 - 0.32))])!;
  bodyG.add(new THREE.Mesh(heads, matHead));
  const ty = Math.max(th - 0.16, c + 0.3);
  const tails = mergeGeometries([bx(0.05, 0.12, 0.36, x0 - 0.012, ty, W / 2 - 0.3), bx(0.05, 0.12, 0.36, x0 - 0.012, ty, -(W / 2 - 0.3))])!;
  bodyG.add(new THREE.Mesh(tails, matTail));

  /* paint-colored extras */
  const pe: THREE.BufferGeometry[] = [];
  if (has('spoiler')) pe.push(bx(0.4, 0.05, W * 0.8, x0 + 0.3, th + 0.3, 0));
  if (has('wing')) pe.push(bx(0.6, 0.06, W * 0.95, x0 + 0.25, th + 0.5, 0));
  if (pe.length) { const mm = new THREE.Mesh(mergeGeometries(pe)!, paint); mm.castShadow = true; bodyG.add(mm); }

  const stripe = ex.find((e) => e.startsWith('stripes'));
  if (stripe) {
    const sc = stripe.split(':')[1] || '#f2f2f2';
    const sg: THREE.BufferGeometry[] = [];
    const dxh = xf - (x1 - 0.2), dyh = bh - hh, lh = Math.hypot(dxh, dyh), ang = Math.atan2(dyh, dxh);
    for (const s of [-0.2, 0.2]) {
      const g = new THREE.BoxGeometry(lh, 0.01, 0.18);
      g.rotateZ(ang); g.translate((x1 - 0.2 + xf) / 2, (hh + bh) / 2 + 0.055, s);
      sg.push(g);
      if (!d.open) sg.push(bx(Math.max(0.2, C - D), 0.01, 0.18, (C + D) / 2, rh + 0.012, s));
      if (xr - x0 > 0.5) sg.push(bx(xr - x0 - 0.3, 0.01, 0.18, (x0 + xr) / 2 + 0.05, th + 0.055, s));
    }
    bodyG.add(new THREE.Mesh(mergeGeometries(sg)!, colMat(sc)));
  }
  const band = getEx('band');
  if (band) bodyG.add(new THREE.Mesh(bx(L - 0.5, 0.3, W + 0.014, 0, c + 0.55, 0), colMat(band)));
  if (has('taxi')) bodyG.add(new THREE.Mesh(bx(0.5, 0.16, 0.6, (C + D) / 2, rh + 0.1, 0), matSign));
  if (has('lightbar')) bodyG.add(new THREE.Mesh(bx(0.14, 0.1, Wc * 0.6, C - 0.2, rh + 0.07, 0), matSign));
  if (has('busSign')) bodyG.add(new THREE.Mesh(bx(0.12, 0.22, W * 0.55, B - 0.08, rh - 0.25, 0), matSign));
  const cargo = getEx('cargo');
  if (cargo !== undefined || (m.body === 'truck')) {
    const hgt = rh + 0.4 - 0.9;
    const cm = new THREE.Mesh(bx(xr - 0.08 - x0, hgt, W * 0.98, (x0 + xr - 0.08) / 2, 0.9 + hgt / 2, 0), colMat(cargo || '#e8e8e8'));
    cm.castShadow = true;
    bodyG.add(cm);
  }

  /* wheels */
  const wheels: THREE.Mesh[] = [];
  const wg = wheelGeo(d.wr);
  for (const ax of [axF, axR]) {
    for (const s of [-1, 1]) {
      const w = new THREE.Mesh(wg, matWheel);
      w.position.set(ax, d.wr, s * (W / 2 - 0.14));
      inner.add(w);
      wheels.push(w);
    }
  }

  root.userData = {
    d, L, W, H: rh + yo, wheels, paint, glass: glassMat, bodyG, base: new THREE.Color(m.color), seed, wr: d.wr,
    geo: { A, B, C, D, Wc, xf, xr, x0, x1, bh, rh, c, hh, th },
  };
  applyDamage(root, dmg);
  return root;
}

function rod(len: number, thick: number, pos: THREE.Vector3, dir: THREE.Vector3) {
  const g = new THREE.BoxGeometry(len, thick, thick);
  g.translate(len / 2, 0, 0);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir.clone().normalize());
  g.applyQuaternion(q);
  g.translate(pos.x, pos.y, pos.z);
  return g;
}

export function applyDamage(car: THREE.Group, dmg: Dmg) {
  const u = car.userData;
  const bodyG: THREE.Group = u.bodyG;
  const old: THREE.Group | undefined = u.dm;
  if (old) {
    old.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
    });
    (u.dmMats as THREE.Material[] | undefined)?.forEach((m) => m.dispose());
    bodyG.remove(old);
  }
  const base: THREE.Color = u.base;
  const col = base.clone();
  col.lerp(new THREE.Color('#6b5a45'), Math.min(0.6, dmg.dirt * 0.55));
  const lum = col.r * 0.3 + col.g * 0.59 + col.b * 0.11;
  col.lerp(new THREE.Color(lum, lum, lum), dmg.rust * 0.35);
  (u.paint as THREE.MeshStandardMaterial).color.copy(col);
  (u.paint as THREE.MeshStandardMaterial).roughness = 0.4 + dmg.dirt * 0.5 + dmg.scratch * 0.1;
  (u.paint as THREE.MeshStandardMaterial).metalness = 0.35 - dmg.dirt * 0.25;
  (u.glass as THREE.MeshStandardMaterial).color.set(dmg.glass > 0 ? '#5d7384' : dmg.dirt > 0.5 ? '#2e3a44' : '#1d2b38');

  const dm = new THREE.Group();
  const mats: THREE.Material[] = [];
  const R = rng(u.seed);
  const { L, W } = u;
  const g = u.geo;
  const mk = (geos: THREE.BufferGeometry[], mat: THREE.Material) => {
    if (!geos.length) return;
    const m = new THREE.Mesh(mergeGeometries(geos)!, mat);
    dm.add(m);
    mats.push(mat);
  };
  const side = () => (R() < 0.5 ? -1 : 1);

  // dents
  if (dmg.dents > 0.02) {
    const geos: THREE.BufferGeometry[] = [];
    const n = Math.ceil(dmg.dents * 6);
    for (let i = 0; i < n; i++) {
      const sg = new THREE.SphereGeometry(0.16 + R() * 0.2, 6, 5);
      sg.scale(1.4, 0.9, 0.3);
      sg.translate(g.x0 + 0.7 + R() * (L - 1.4), g.c + 0.3 + R() * (g.bh - g.c - 0.35), side() * (W / 2));
      geos.push(sg);
    }
    if (dmg.dents > 0.5) {
      const cr = new THREE.BoxGeometry(0.18, 0.28, W * 0.5);
      cr.rotateY((R() - 0.5) * 0.5);
      cr.translate(g.x1 - 0.02, g.hh - 0.1, (R() - 0.5) * 0.4);
      geos.push(cr);
    }
    mk(geos, new THREE.MeshStandardMaterial({ color: col.clone().multiplyScalar(0.55), roughness: 0.7, metalness: 0.2 }));
  }
  // scratches
  if (dmg.scratch > 0.02) {
    const geos: THREE.BufferGeometry[] = [];
    const n = Math.ceil(dmg.scratch * 9);
    for (let i = 0; i < n; i++) {
      const ang = (R() - 0.5) * 0.7 + (R() < 0.3 ? 1.0 : 0);
      const dir = new THREE.Vector3(Math.cos(ang), Math.sin(ang), 0);
      const p = new THREE.Vector3(g.x0 + 0.8 + R() * (L - 2), g.c + 0.3 + R() * (g.bh - g.c - 0.35), side() * (W / 2 + 0.014));
      geos.push(rod(0.3 + R() * 0.6, 0.016, p, dir));
    }
    mk(geos, new THREE.MeshBasicMaterial({ color: '#d9dde0' }));
  }
  // rust
  if (dmg.rust > 0.02) {
    const geos: THREE.BufferGeometry[] = [];
    const n = Math.ceil(dmg.rust * 7);
    for (let i = 0; i < n; i++) {
      const gg = new THREE.BoxGeometry(0.2 + R() * 0.3, 0.1 + R() * 0.18, 0.012);
      gg.translate(g.x0 + 0.5 + R() * (L - 1), g.c + 0.2 + R() * 0.4, side() * (W / 2 + 0.012));
      geos.push(gg);
    }
    mk(geos, new THREE.MeshStandardMaterial({ color: '#7a3b16', roughness: 1 }));
  }
  // mud
  if (dmg.dirt > 0.2) {
    const h = 0.25 + dmg.dirt * 0.2;
    mk([bx(L * 0.8, h, 0.02, 0, g.c + h / 2, W / 2 + 0.01), bx(L * 0.8, h, 0.02, 0, g.c + h / 2, -W / 2 - 0.01)], new THREE.MeshStandardMaterial({ color: '#5a4630', roughness: 1 }));
  }
  // cracked glass
  if (dmg.glass > 0 && !u.d.open) {
    const geos: THREE.BufferGeometry[] = [];
    const star = (center: THREE.Vector3, e1: THREE.Vector3, e2: THREE.Vector3, rays: number, size: number) => {
      for (let i = 0; i < rays; i++) {
        const a = (i / rays) * Math.PI * 2 + R() * 0.4;
        const dir = e1.clone().multiplyScalar(Math.cos(a)).add(e2.clone().multiplyScalar(Math.sin(a)));
        geos.push(rod(size * (0.5 + R() * 0.7), 0.014, center, dir));
      }
    };
    const dx = g.C - g.B, dy = g.rh - g.bh, len = Math.hypot(dx, dy);
    const nx = dy / len, ny = -dx / len;
    const wc = new THREE.Vector3(g.B + dx * 0.5 + nx * 0.025, g.bh + dy * 0.5 + ny * 0.025, (R() - 0.5) * 0.5);
    star(wc, new THREE.Vector3(dx / len, dy / len, 0), new THREE.Vector3(0, 0, 1), 9, 0.5);
    const sx = (g.A + g.B) / 2;
    const sy = g.bh + (g.rh - g.bh) * 0.5;
    for (const s of [-1, 1]) {
      if (R() < 0.8) star(new THREE.Vector3(sx + (R() - 0.5) * 0.5, sy, s * (g.Wc / 2 + 0.02)), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), 7, 0.4);
    }
    mk(geos, matCrack.clone());
  }
  u.dm = dm;
  u.dmMats = mats;
  bodyG.add(dm);
}

/* floating price tag */
export function makeTag(l1: string, l2: string, color = '#22c55e', locked = false) {
  const cv = document.createElement('canvas');
  cv.width = 320; cv.height = 120;
  const x = cv.getContext('2d')!;
  x.fillStyle = 'rgba(10,14,24,0.88)';
  x.beginPath(); x.roundRect(4, 4, 312, 112, 18); x.fill();
  x.strokeStyle = color; x.lineWidth = 4; x.stroke();
  x.fillStyle = '#fff'; x.font = 'bold 30px sans-serif'; x.textAlign = 'center';
  x.fillText(l1, 160, 46, 296);
  x.fillStyle = locked ? '#fca5a5' : color; x.font = 'bold 34px sans-serif';
  x.fillText(l2, 160, 90, 296);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, fog: false }));
  s.scale.set(3.2, 1.2, 1);
  return s;
}

/* simple humanoid */
export function buildPerson(o: { shirt: string; pants: string; skin?: string; hair?: string; hood?: boolean }) {
  const g = new THREE.Group();
  const M = (c: string) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 });
  const skin = M(o.skin || '#e0ac82');
  const shirt = M(o.shirt), pants = M(o.pants), hair = M(o.hair || '#2a1a10');
  const part = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; return m;
  };
  const torso = part(new THREE.BoxGeometry(0.5, 0.62, 0.28), shirt, 0, 1.15, 0);
  g.add(torso);
  const head = part(new THREE.SphereGeometry(0.15, 10, 8), skin, 0, 1.62, 0);
  g.add(head);
  const cap = part(new THREE.SphereGeometry(0.16, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), o.hood ? shirt : hair, 0, 1.64, -0.01);
  g.add(cap);
  if (o.hood) g.add(part(new THREE.BoxGeometry(0.34, 0.1, 0.12), shirt, 0, 1.5, -0.12));
  const mkLimb = (w: number, len: number, mat: THREE.Material, x: number, y: number) => {
    const piv = new THREE.Group(); piv.position.set(x, y, 0);
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, len, w), mat); m.position.y = -len / 2; m.castShadow = true;
    piv.add(m); g.add(piv); return piv;
  };
  const legL = mkLimb(0.19, 0.84, pants, -0.13, 0.84);
  const legR = mkLimb(0.19, 0.84, pants, 0.13, 0.84);
  const armL = mkLimb(0.14, 0.6, shirt, -0.33, 1.43);
  const armR = mkLimb(0.14, 0.6, shirt, 0.33, 1.43);
  g.userData = { legL, legR, armL, armR };
  return g;
}
