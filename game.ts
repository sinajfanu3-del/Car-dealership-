import * as THREE from 'three';
import {
  MODEL, MODELS, SHOPS, G, commit, newGameData, readSave, writeSave, marketValue, conditionOf, repairOptions, applyRepairTo,
  r10, fmt, clamp, cleanDmg, newStock, PROPS, SHOWROOM_COST, PARKING_COST, GARAGE_COST, PREMIUM_COST, MAX_LVL,
  TRAFFIC_BY_SHOWROOM, MAX_CUSTOMERS, levelOf, clockStr, pickType, maxPayFor, firstOffer, CUST_NAMES, rr,
  type OwnedCar, type CustType, type GameData, type VModel, type Tx, type RepairOpt,
} from './data';
import { buildCar, applyDamage, makeTag, buildPerson, hashStr } from './carBuilder';
import {
  ROADS, SHOWROOM, COMPUTER, SPAWN, LOT_RECT, lotSlot, GARAGE_ZONE, TERMINAL, BUS_STOPS, STOCK_POS, ZONES, inRect, type BusStop,
} from './layout';
import { buildWorld, type World } from './world';
import { U, H, IS_TOUCH, saveSettings, type Panel, type CustView } from './uiStore';

const V3 = THREE.Vector3;
const TAU = Math.PI * 2;
const angDiff = (a: number, b: number) => {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
};

interface Ent { uid: string; mesh: THREE.Group; model: VModel; speed: number; steer: number; data: OwnedCar }
interface StockEnt { mid: string; mesh: THREE.Group; tag: THREE.Sprite | null }
interface Cust {
  id: number; name: string; type: CustType; mesh: THREE.Group; state: 'walkIn' | 'browse' | 'toCar' | 'inspect' | 'waiting' | 'leaving';
  path: [number, number][]; timer: number; carUid: string; maxPay: number; offer: number; askSnap: number;
  patience: number; msg: string; t: number; wait: number; ang: number; color: string;
}
interface TCar { mesh: THREE.Group; a: [number, number]; b: [number, number]; i: number; j: number; pi: number; pj: number; t: number; v: number; wait: number; cv: number }
interface Path { pts: [number, number][]; cum: number[]; total: number }
interface BusEnt { mesh: THREE.Group; phase: 'arriving' | 'ready' | 'travel' | 'arrived' | 'leaving'; t: number; dur: number; path: Path; stop: BusStop; dest: BusStop | null; wait: number; heading: number }

function mkPath(pts: [number, number][]): Path {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return { pts, cum, total: cum[cum.length - 1] };
}
function samplePath(p: Path, s: number) {
  s = clamp(s, 0, p.total);
  let i = 1;
  while (i < p.pts.length - 1 && p.cum[i] < s) i++;
  const a = p.pts[i - 1], b = p.pts[i];
  const seg = p.cum[i] - p.cum[i - 1] || 1;
  const t = (s - p.cum[i - 1]) / seg;
  return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, h: Math.atan2(b[0] - a[0], b[1] - a[1]) };
}
function busRoute(A: BusStop, B: BusStop): [number, number][] {
  const grid = ROADS;
  const ahead = (s: BusStop, sign: number): [number, number] => {
    const dirv = (s.axis === 'x' ? s.dir.x : s.dir.z) * sign;
    const cand = grid.filter((g) => (dirv > 0 ? g > s.along : g < s.along));
    const g = dirv > 0 ? Math.min(...cand) : Math.max(...cand);
    return s.axis === 'x' ? [g, s.c] : [s.c, g];
  };
  const dA = A.axis === 'x' ? A.dir.x : A.dir.z;
  const dB = B.axis === 'x' ? B.dir.x : B.dir.z;
  if (A.axis === B.axis && A.c === B.c && A.side === B.side && (B.along - A.along) * dA > 0) {
    return [[A.lane.x, A.lane.z], [B.lane.x, B.lane.z]];
  }
  void dB;
  const I1 = ahead(A, 1), I2 = ahead(B, -1);
  const pts: [number, number][] = [[A.lane.x, A.lane.z], I1];
  if (I1[0] !== I2[0]) pts.push([I2[0], I1[1]]);
  if (I1[1] !== I2[1]) pts.push([I2[0], I2[1]]);
  pts.push([B.lane.x, B.lane.z]);
  return pts.filter((p, i) => i === 0 || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 0.01);
}

const MISSIONS: { t: string; reward: number; done: (d: GameData, g: Game) => boolean }[] = [
  { t: 'Buy your first car — take the bus or walk to the Used Car Market (see the map)', reward: 250, done: (d) => d.owned.length > 0 || d.sold > 0 },
  { t: 'Drive your car to the Repair Garage behind your showroom', reward: 250, done: (d, g) => g.anyCarInGarage() || d.spentRepairs > 0 || d.sold > 0 },
  { t: 'Use the garage terminal to clean or repair it', reward: 300, done: (d) => d.spentRepairs > 0 || d.sold > 0 },
  { t: 'Park it in the showroom lot, then list it on the office computer', reward: 400, done: (d) => d.owned.some((c) => c.listed) || d.sold > 0 },
  { t: 'Wait for customers, talk to them and sell your first car', reward: 600, done: (d) => d.sold > 0 },
  { t: 'Reach Business Level 3', reward: 1000, done: (d) => levelOf(d) >= 3 },
  { t: 'Buy a showroom, parking or garage upgrade on the computer', reward: 1500, done: (d) => d.up.showroom > 1 || d.up.parking > 1 || d.up.garage > 1 },
  { t: 'Buy a property to expand your empire', reward: 2500, done: (d) => d.props.length > 0 },
  { t: 'Unlock the Premium License and sell a luxury car', reward: 5000, done: (d) => d.up.premium && d.history.some((h) => h.kind === 'sell' && h.amount >= 25000) },
  { t: 'Become a millionaire!', reward: 0, done: (d) => d.money >= 1_000_000 },
];

const TRAFFIC_MODELS = ['zippy', 'urbano', 'civica', 'aurelia', 'terra', 'ranger', 'titan', 'cargo', 'estate', 'mpv', 'gti', 'taxi'];
const SHIRTS = ['#e11d48', '#2563eb', '#16a34a', '#f59e0b', '#7c3aed', '#0891b2', '#475569', '#db2777'];

export class Game {
  renderer!: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera!: THREE.PerspectiveCamera;
  world!: World;
  canvas!: HTMLCanvasElement;
  mini: HTMLCanvasElement | null = null;
  miniStatic: HTMLCanvasElement | null = null;
  inited = false;
  started = false;
  player = { pos: new V3(SPAWN.x, 0, SPAWN.z), heading: 0, mesh: null as unknown as THREE.Group, state: 'foot' as 'foot' | 'car' | 'bus', car: null as Ent | null, walk: 0 };
  cam = { yaw: Math.PI, pitch: 0.32, dist: 6, lookIdle: 99 };
  keys = new Set<string>();
  joy = { x: 0, y: 0 };
  handbrake = false;
  dragging = false;
  cars = new Map<string, Ent>();
  stock = new Map<string, StockEnt>();
  customers: Cust[] = [];
  traffic: TCar[] = [];
  leaving: { mesh: THREE.Group; t: number }[] = [];
  bus: BusEnt | null = null;
  obst: { x: number; z: number; r: number }[] = [];
  custTimer = 12;
  custId = 1;
  hudT = 0; saveT = 0; miniT = 0; cullT = 0; missionT = 0;
  lastTime = 0;
  toastId = 1;
  headSpot!: THREE.SpotLight;
  menuAng = 0;
  clock = new THREE.Clock();
  msgFlash = '';

  get d(): GameData { return G.get().d; }

  /* ================== INIT ================== */
  init(canvas: HTMLCanvasElement, mini: HTMLCanvasElement | null) {
    if (this.inited) { this.canvas = canvas; this.mini = mini; return; }
    this.inited = true;
    this.canvas = canvas; this.mini = mini;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !IS_TOUCH, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.scene.background = new THREE.Color('#8ec9ff');
    this.scene.fog = new THREE.Fog('#8ec9ff', 70, 420);
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.3, 700);
    const q = U.get().settings.quality;
    this.world = buildWorld(this.scene, q === 'low' ? 1024 : q === 'medium' ? 1536 : 2048);
    this.applyQuality();
    this.player.mesh = buildPerson({ shirt: '#d62828', pants: '#1f3a5f', hood: true, hair: '#2a1a10' });
    this.scene.add(this.player.mesh);
    this.headSpot = new THREE.SpotLight('#fff2cc', 0, 60, 0.55, 0.5, 1.2);
    this.scene.add(this.headSpot, this.headSpot.target);
    this.buildMiniStatic();
    this.initTraffic();
    this.bind();
    this.resize();
    this.world.setDealerName(this.d.name);
    this.spawnAllStock();
    this.clock.start();
    const loop = () => {
      requestAnimationFrame(loop);
      const dt = Math.min(0.05, this.clock.getDelta());
      this.update(dt);
      this.renderer.render(this.scene, this.camera);
    };
    loop();
  }

  applyQuality() {
    const q = U.get().settings.quality;
    const dpr = window.devicePixelRatio || 1;
    this.renderer.setPixelRatio(Math.min(dpr, q === 'low' ? 1 : q === 'medium' ? 1.5 : 2));
    this.world?.setShadowSize(q === 'low' ? 1024 : q === 'medium' ? 1536 : 2048);
    this.resize();
  }

  resize = () => {
    if (!this.renderer || !this.canvas) return;
    const w = this.canvas.clientWidth || window.innerWidth, h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  };

  bind() {
    window.addEventListener('resize', this.resize);
    window.addEventListener('keydown', (e) => {
      const t = e.target as HTMLElement;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
      this.keys.add(e.code);
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      if (e.code === 'KeyE') this.pressE();
      else if (e.code === 'KeyF') this.pressF();
      else if (e.code === 'Escape' || e.code === 'KeyP') this.togglePause();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
    this.canvas.addEventListener('mousedown', () => {
      this.dragging = true;
      if (this.started && !U.get().panel && !IS_TOUCH) this.canvas.requestPointerLock?.();
    });
    window.addEventListener('mouseup', () => (this.dragging = false));
    window.addEventListener('mousemove', (e) => {
      if (!this.started || U.get().panel) return;
      if (document.pointerLockElement === this.canvas || this.dragging) this.look(e.movementX, e.movementY);
    });
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.started) this.save(); });
  }

  look(dx: number, dy: number) {
    const s = U.get().settings.sens;
    this.cam.yaw -= dx * 0.0045 * s;
    this.cam.pitch = clamp(this.cam.pitch + dy * 0.0035 * s, 0.05, 1.25);
    this.cam.lookIdle = 0;
  }

  /* ================== GAME START ================== */
  clearEntities() {
    for (const e of this.cars.values()) this.scene.remove(e.mesh);
    for (const s of this.stock.values()) this.scene.remove(s.mesh);
    for (const c of this.customers) this.scene.remove(c.mesh);
    for (const l of this.leaving) this.scene.remove(l.mesh);
    if (this.bus) this.scene.remove(this.bus.mesh);
    this.cars.clear(); this.stock.clear(); this.customers = []; this.leaving = []; this.bus = null;
  }

  startGame(load: boolean) {
    this.clearEntities();
    const d = (load && readSave()) || newGameData();
    G.set({ d, rev: 0 });
    this.spawnAllStock();
    for (const c of d.owned) this.spawnOwned(c);
    this.world.setLotLevel(d.up.parking);
    this.world.setDealerName(d.name);
    for (const p of PROPS) this.world.setPropOwned(p.id, d.props.includes(p.id), d.name);
    this.player.pos.set(SPAWN.x, 0, SPAWN.z);
    this.player.heading = 0; this.player.state = 'foot'; this.player.car = null; this.player.mesh.visible = true;
    this.cam.yaw = Math.PI; this.cam.pitch = 0.3;
    this.custTimer = 14;
    this.started = true;
    U.set({ screen: 'game', panel: null, sub: null });
    H.set({ fade: 0, bus: null });
    this.refreshTags();
    this.toast(load ? `Welcome back to ${d.name}!` : `Welcome to ${d.name}! You have ${fmt(d.money)} coins.`, 'info');
  }

  exitToMenu() {
    this.save();
    this.started = false;
    this.clearEntities();
    U.set({ screen: 'menu', panel: null, sub: null });
    document.exitPointerLock?.();
  }

  save() {
    if (!this.started) return false;
    this.syncPositions();
    const ok = writeSave(this.d);
    return ok;
  }

  syncPositions() {
    for (const e of this.cars.values()) {
      e.data.x = +e.mesh.position.x.toFixed(2);
      e.data.z = +e.mesh.position.z.toFixed(2);
      e.data.rot = +e.mesh.rotation.y.toFixed(3);
    }
  }

  /* ================== VEHICLES ================== */
  carMesh(m: VModel, color: string, dmg: OwnedCar['dmg'], seed: string) {
    return buildCar({ body: m.body, color, extras: m.extras, o: m.o }, dmg, hashStr(seed));
  }

  spawnAllStock() {
    for (const s of this.stock.values()) this.scene.remove(s.mesh);
    this.stock.clear();
    for (const m of MODELS) if (this.d.stock[m.id]) this.spawnStock(m.id);
  }

  tagFor(mid: string) {
    const m = MODEL[mid], st = this.d.stock[mid]!;
    const c = conditionOf(st.dmg);
    const locked = SHOPS[m.shop].premium && !this.d.up.premium;
    const colr = c >= 76 ? '#22c55e' : c >= 56 ? '#eab308' : c >= 36 ? '#f97316' : '#ef4444';
    return makeTag(`${m.name} • ${c}%`, locked ? '🔒 VIP License' : `${fmt(st.price)} coins`, locked ? '#a78bfa' : colr, locked);
  }

  spawnStock(mid: string) {
    const m = MODEL[mid], st = this.d.stock[mid]!;
    const pos = STOCK_POS[mid];
    const mesh = this.carMesh(m, st.color, st.dmg, mid + st.price);
    mesh.position.set(pos.x, 0, pos.z);
    mesh.rotation.y = pos.rot;
    const tag = this.tagFor(mid);
    tag.position.set(0, mesh.userData.H + 1.1, 0);
    mesh.add(tag);
    this.scene.add(mesh);
    this.stock.set(mid, { mid, mesh, tag });
  }

  refreshTags() {
    for (const s of this.stock.values()) {
      if (s.tag) { s.mesh.remove(s.tag); s.tag.material.map?.dispose(); s.tag.material.dispose(); }
      s.tag = this.tagFor(s.mid);
      s.tag.position.set(0, s.mesh.userData.H + 1.1, 0);
      s.mesh.add(s.tag);
    }
  }

  spawnOwned(c: OwnedCar) {
    const m = MODEL[c.mid];
    const mesh = this.carMesh(m, c.color, c.dmg, c.uid);
    mesh.position.set(c.x, 0, c.z);
    mesh.rotation.y = c.rot;
    this.scene.add(mesh);
    this.cars.set(c.uid, { uid: c.uid, mesh, model: m, speed: 0, steer: 0, data: c });
  }

  anyCarInGarage() {
    for (const e of this.cars.values()) if (inRect(GARAGE_ZONE, e.mesh.position.x, e.mesh.position.z)) return true;
    return false;
  }

  where(c: OwnedCar) {
    const e = this.cars.get(c.uid);
    if (!e) return 'Unknown';
    if (this.player.car === e) return 'Driving';
    const { x, z } = e.mesh.position;
    if (c.parked) return 'Showroom lot';
    if (inRect(GARAGE_ZONE, x, z)) return 'Repair garage';
    if (inRect(LOT_RECT, x, z)) return 'Showroom lot (not parked)';
    return 'On the street';
  }

  inGarage(uid: string) {
    const e = this.cars.get(uid);
    return !!e && inRect(GARAGE_ZONE, e.mesh.position.x, e.mesh.position.z);
  }

  /* ---- buying ---- */
  buyStock(mid: string, drive: boolean) {
    const d = this.d, st = d.stock[mid], m = MODEL[mid];
    if (!st) return false;
    if (SHOPS[m.shop].premium && !d.up.premium) { this.toast('You need the Premium License to buy luxury cars.', 'bad'); return false; }
    if (d.money < st.price) { this.toast(`Not enough coins! You need ${fmt(st.price - d.money)} more.`, 'bad'); return false; }
    const ent = this.stock.get(mid);
    if (!ent) return false;
    d.money -= st.price;
    const uid = 'c' + d.uid++;
    const pos = ent.mesh.position;
    const car: OwnedCar = {
      uid, mid, color: st.color, dmg: { ...st.dmg }, paid: st.price, invested: st.price, listed: false,
      price: r10(marketValue(m, st.dmg) * 1.2), x: pos.x, z: pos.z, rot: ent.mesh.rotation.y, parked: false,
    };
    d.owned.push(car);
    d.stock[mid] = null;
    if (ent.tag) { ent.mesh.remove(ent.tag); ent.tag.material.map?.dispose(); ent.tag.material.dispose(); }
    this.stock.delete(mid);
    const e: Ent = { uid, mesh: ent.mesh, model: m, speed: 0, steer: 0, data: car };
    this.cars.set(uid, e);
    this.tx('buy', `Bought ${m.name} (${conditionOf(car.dmg)}% condition)`, -st.price);
    this.toast(`Purchased ${m.name} for ${fmt(st.price)} coins!`, 'good');
    this.closePanel();
    commit();
    this.save();
    if (drive) this.enterCar(e);
    return true;
  }

  tx(kind: Tx['kind'], text: string, amount: number, profit?: number) {
    const d = this.d;
    d.history.unshift({ id: d.txId++, day: d.day, clock: clockStr(d.time), kind, text, amount, profit });
    if (d.history.length > 250) d.history.length = 250;
  }

  /* ---- computer actions ---- */
  rename(name: string) {
    name = name.trim().slice(0, 24);
    if (!name) return false;
    this.d.name = name;
    this.world.setDealerName(name);
    for (const p of PROPS) if (this.d.props.includes(p.id)) this.world.setPropOwned(p.id, true, name);
    this.toast(`Dealership renamed to "${name}"`, 'good');
    commit(); this.save();
    return true;
  }

  listCar(uid: string, price: number) {
    const e = this.cars.get(uid);
    if (!e) return false;
    price = Math.round(price);
    if (!(price > 0)) { this.toast('Enter a valid selling price.', 'bad'); return false; }
    if (!e.data.parked) { this.toast('Park the car in your showroom parking lot first (get out of the car inside the lot).', 'bad'); return false; }
    e.data.listed = true; e.data.price = price;
    this.custTimer = Math.min(this.custTimer, 8);
    this.toast(`${e.model.name} listed for ${fmt(price)} coins. Customers will visit soon.`, 'good');
    commit(); this.save();
    return true;
  }
  setPrice(uid: string, price: number) {
    const e = this.cars.get(uid);
    price = Math.round(price);
    if (!e || !(price > 0)) return;
    e.data.price = price;
    commit(); this.save();
  }
  unlistCar(uid: string) {
    const e = this.cars.get(uid);
    if (!e) return;
    e.data.listed = false;
    this.toast(`${e.model.name} removed from sale.`, 'info');
    commit(); this.save();
  }
  tradeIn(uid: string) {
    const e = this.cars.get(uid);
    if (!e) return;
    const val = r10(marketValue(e.model, e.data.dmg) * 0.7);
    if (this.player.car === e) { this.toast('Get out of the car first.', 'bad'); return; }
    this.removeOwned(uid);
    const d = this.d;
    const profit = val - e.data.invested;
    d.money += val; d.earned += val; d.totalProfit += profit;
    this.tx('trade', `Trade-in: ${e.model.name}`, val, profit);
    this.toast(`Trade-in complete: +${fmt(val)} coins (${profit >= 0 ? '+' : ''}${fmt(profit)} profit)`, profit >= 0 ? 'good' : 'bad');
    commit(); this.save();
  }
  removeOwned(uid: string) {
    const e = this.cars.get(uid);
    if (!e) return;
    this.scene.remove(e.mesh);
    this.cars.delete(uid);
    const i = this.d.owned.findIndex((c) => c.uid === uid);
    if (i >= 0) this.d.owned.splice(i, 1);
  }

  repair(uid: string, id: RepairOpt['id']) {
    const e = this.cars.get(uid);
    if (!e) return false;
    if (!this.inGarage(uid)) { this.toast('The car must be inside the garage area.', 'bad'); return false; }
    const opt = repairOptions(e.model, e.data.dmg, this.d.up.garage).find((o) => o.id === id);
    if (!opt || !opt.needed) { this.toast('Nothing to repair there.', 'info'); return false; }
    if (this.d.money < opt.cost) { this.toast('Not enough coins for this repair.', 'bad'); return false; }
    const beforeC = conditionOf(e.data.dmg), beforeV = marketValue(e.model, e.data.dmg);
    this.d.money -= opt.cost;
    applyRepairTo(e.data.dmg, id);
    e.data.invested += opt.cost;
    this.d.spentRepairs += opt.cost;
    applyDamage(e.mesh, e.data.dmg);
    const afterC = conditionOf(e.data.dmg), afterV = marketValue(e.model, e.data.dmg);
    this.tx('repair', `${opt.label}: ${e.model.name}`, -opt.cost);
    this.toast(`${opt.label} done! Condition ${beforeC}% → ${afterC}%, value +${fmt(afterV - beforeV)}`, 'good');
    commit(); this.save();
    return true;
  }

  buyUpgrade(id: 'showroom' | 'parking' | 'garage' | 'premium') {
    const d = this.d;
    let cost = 0;
    if (id === 'premium') {
      if (d.up.premium) return false;
      cost = PREMIUM_COST;
    } else {
      const lvl = d.up[id];
      if (lvl >= MAX_LVL) return false;
      cost = (id === 'showroom' ? SHOWROOM_COST : id === 'parking' ? PARKING_COST : GARAGE_COST)[lvl + 1];
    }
    if (d.money < cost) { this.toast(`Not enough coins (${fmt(cost)} needed).`, 'bad'); return false; }
    d.money -= cost;
    if (id === 'premium') d.up.premium = true; else d.up[id]++;
    if (id === 'parking') this.world.setLotLevel(d.up.parking);
    if (id === 'premium') this.refreshTags();
    this.tx('upgrade', `Upgrade: ${id}`, -cost);
    this.toast('Upgrade purchased!', 'good');
    commit(); this.save();
    return true;
  }

  buyProperty(id: string) {
    const p = PROPS.find((q) => q.id === id), d = this.d;
    if (!p || d.props.includes(id)) return false;
    if (d.money < p.price) { this.toast(`Not enough coins (${fmt(p.price)} needed).`, 'bad'); return false; }
    d.money -= p.price;
    d.props.push(id);
    this.world.setPropOwned(id, true, d.name);
    this.tx('property', `Purchased ${p.name}`, -p.price);
    this.toast(`You now own the ${p.name}!`, 'good');
    commit(); this.save();
    return true;
  }

  /* ================== PLAYER / VEHICLE STATE ================== */
  nearestOwnedCar() {
    let best: Ent | null = null, bd = 1e9;
    const p = this.player.pos;
    for (const e of this.cars.values()) {
      const d = Math.hypot(e.mesh.position.x - p.x, e.mesh.position.z - p.z) - e.mesh.userData.L / 2;
      if (d < bd) { bd = d; best = e; }
    }
    return bd < 2.8 ? best : null;
  }

  enterCar(e: Ent) {
    if (this.player.state !== 'foot') return;
    if (e.data.listed) { e.data.listed = false; this.toast('Car taken off the lot — listing cancelled.', 'info'); }
    e.data.parked = false;
    this.player.state = 'car'; this.player.car = e; this.player.mesh.visible = false;
    this.cam.yaw = e.mesh.rotation.y + Math.PI; this.cam.pitch = 0.28; this.cam.lookIdle = 99;
    commit();
  }

  exitCar() {
    const e = this.player.car;
    if (!e) return;
    if (Math.abs(e.speed) > 5) { this.toast('Slow down before getting out!', 'bad'); return; }
    const h = e.mesh.rotation.y;
    const m = e.mesh.position;
    let ex = m.x + Math.cos(h) * (e.mesh.userData.W / 2 + 1.0), ez = m.z - Math.sin(h) * (e.mesh.userData.W / 2 + 1.0);
    e.speed = 0; e.steer = 0;
    if (inRect(LOT_RECT, m.x, m.z)) {
      const n = this.d.up.parking * 4;
      let best = -1, bd = 1e9;
      for (let i = 0; i < n; i++) {
        const s = lotSlot(i);
        const taken = [...this.cars.values()].some((o) => o !== e && o.data.parked && Math.hypot(o.mesh.position.x - s.x, o.mesh.position.z - s.z) < 1.5);
        if (taken) continue;
        const dd = Math.hypot(s.x - m.x, s.z - m.z);
        if (dd < bd) { bd = dd; best = i; }
      }
      if (best >= 0) {
        const s = lotSlot(best);
        m.set(s.x, 0, s.z);
        e.mesh.rotation.y = Math.abs(angDiff(h, Math.PI)) < Math.PI / 2 ? Math.PI : 0;
        e.data.parked = true;
        ex = s.x + 1.8; ez = s.z + 0.5;
        this.toast(`Parked! Open the office computer to list the ${e.model.name} for sale.`, 'good');
      } else this.toast('Parking lot full — upgrade parking spaces on the computer.', 'bad');
    }
    this.player.state = 'foot'; this.player.car = null;
    this.player.pos.set(ex, 0, ez);
    this.player.mesh.visible = true;
    this.player.heading = h;
    this.cam.yaw = h + Math.PI;
    this.syncPositions();
    commit(); this.save();
  }

  /* ================== PANELS & TOASTS ================== */
  openPanel(p: Panel) {
    if (p && (p.type === 'computer' || p.type === 'garage')) this.syncPositions();
    this.keys.clear(); this.joy.x = 0; this.joy.y = 0;
    document.exitPointerLock?.();
    U.set({ panel: p });
    this.syncCustomers();
  }
  closePanel() {
    U.set({ panel: null });
    (document.activeElement as HTMLElement | null)?.blur?.();
  }
  togglePause() {
    if (!this.started) return;
    const p = U.get().panel;
    if (p?.type === 'pause') this.closePanel();
    else if (!p) this.openPanel({ type: 'pause' });
    else this.closePanel();
  }
  toast(text: string, kind: 'good' | 'bad' | 'info' = 'info') {
    const id = this.toastId++;
    U.set((s) => ({ toasts: [...s.toasts.slice(-3), { id, text, kind }] }));
    setTimeout(() => U.set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), 4800);
  }
  setSettings(p: Partial<ReturnType<typeof U.get>['settings']>) {
    const s = { ...U.get().settings, ...p };
    U.set({ settings: s });
    saveSettings(s);
    if (p.quality) this.applyQuality();
  }

  /* ================== INPUT ================== */
  moveInput() {
    let x = 0, y = 0;
    const k = this.keys;
    if (k.has('KeyW') || k.has('ArrowUp')) y += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) y -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) x += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) x -= 1;
    x += this.joy.x; y += this.joy.y;
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    const run = k.has('ShiftLeft') || k.has('ShiftRight') || Math.hypot(this.joy.x, this.joy.y) > 0.88;
    return { x, y, run };
  }

  pressE() {
    if (!this.started || U.get().panel) return;
    if (this.player.state === 'bus') { if (this.bus?.phase === 'arrived') this.exitBus(); return; }
    if (this.player.state !== 'foot') return;
    const c = this.bestCandidate();
    c?.run();
  }
  pressF() {
    if (!this.started || U.get().panel) return;
    if (this.player.state === 'bus') { if (this.bus?.phase === 'arrived') this.exitBus(); return; }
    if (this.player.state === 'car') { this.exitCar(); return; }
    const e = this.nearestOwnedCar();
    if (e) this.enterCar(e);
    else this.toast('No vehicle of yours nearby. Buy one from a market!', 'info');
  }

  bestCandidate() {
    const p = this.player.pos;
    const out: { text: string; d: number; run: () => void }[] = [];
    const dc = Math.hypot(p.x - COMPUTER.x, p.z - COMPUTER.z);
    if (dc < 4.2) out.push({ text: 'Use Office Computer', d: dc - 1, run: () => this.openPanel({ type: 'computer' }) });
    const dt = Math.hypot(p.x - TERMINAL.x, p.z - TERMINAL.z);
    if (dt < 6) out.push({ text: 'Repair Garage Terminal', d: dt - 1, run: () => this.openPanel({ type: 'garage' }) });
    for (const st of BUS_STOPS) {
      const d = Math.hypot(p.x - st.x, p.z - st.z);
      if (d < 5.5) {
        const bus = this.bus;
        if (bus && bus.phase === 'ready' && bus.stop === st) out.push({ text: `Board bus to ${bus.dest?.name}`, d: d - 2, run: () => this.boardBus() });
        else out.push({ text: `Bus Stop — ${st.name}`, d, run: () => this.stopInteract(st) });
      }
    }
    if (this.bus && this.bus.phase === 'ready') {
      const bp = this.bus.mesh.position, d = Math.hypot(p.x - bp.x, p.z - bp.z);
      if (d < 12) out.push({ text: `Board bus to ${this.bus.dest?.name}`, d: d - 8, run: () => this.boardBus() });
    }
    for (const s of this.stock.values()) {
      const d = Math.hypot(p.x - s.mesh.position.x, p.z - s.mesh.position.z) - s.mesh.userData.L / 2;
      if (d < 2.8) {
        const st = this.d.stock[s.mid]!;
        out.push({ text: `Inspect & Buy: ${MODEL[s.mid].name} — ${fmt(st.price)}`, d, run: () => this.openPanel({ type: 'market', mid: s.mid }) });
      }
    }
    for (const pr of PROPS) {
      const sp = this.world.propSign[pr.id];
      const d = Math.hypot(p.x - sp.x, p.z - sp.z);
      if (d < 6) out.push({ text: this.d.props.includes(pr.id) ? `${pr.name} (owned)` : `${pr.name} — For Sale`, d, run: () => this.openPanel({ type: 'computer', tab: 'props' }) });
    }
    for (const c of this.customers) {
      if (c.state !== 'waiting') continue;
      const d = Math.hypot(p.x - c.mesh.position.x, p.z - c.mesh.position.z);
      if (d < 5) out.push({ text: `Talk to ${c.name}`, d: d - 3, run: () => this.openNego(c.id) });
    }
    out.sort((a, b) => a.d - b.d);
    return out[0];
  }

  /* ================== UPDATE LOOP ================== */
  update(dt: number) {
    const paused = U.get().panel?.type === 'pause';
    const sim = this.started && !paused ? dt : 0;
    if (this.started) {
      if (sim > 0) {
        this.tickTime(sim);
        this.rebuildObstacles();
        this.updatePlayer(sim);
        this.updateCustomers(sim);
        this.updateTraffic(sim);
        this.updateBus(sim);
        this.updateLeaving(sim);
        this.timers(sim);
      }
      this.updateCamera(dt);
    } else this.menuCamera(dt);
    const hours = this.started ? this.d.time : 10.5;
    this.world.update(hours, dt, this.camera.position, this.started ? this.player.pos : new V3(-55, 0, 25));
    // roofs hidden when player is inside
    const pp = this.player.pos;
    for (const r of this.world.roofs) r.obj.visible = !(this.started && this.player.state === 'foot' && inRect(r.rect, pp.x, pp.z));
    this.cullT -= dt;
    if (this.cullT <= 0) { this.cullT = 0.4; this.cull(); }
    this.hudT -= dt;
    if (this.hudT <= 0 && this.started) { this.hudT = 0.1; this.updateHud(); }
    this.miniT -= dt;
    if (this.miniT <= 0) { this.miniT = 0.07; this.drawMini(); }
  }

  tickTime(dt: number) {
    const d = this.d;
    d.time += dt * (24 / 600);
    if (d.time >= 24) {
      d.time -= 24; d.day++;
      this.newDay();
    }
  }

  newDay() {
    const d = this.d;
    let inc = 0;
    for (const id of d.props) inc += PROPS.find((p) => p.id === id)?.income || 0;
    if (inc > 0) { d.money += inc; d.earned += inc; this.tx('income', 'Daily income from properties', inc); this.toast(`Day ${d.day}: properties earned ${fmt(inc)} coins`, 'good'); }
    else this.toast(`Day ${d.day} begins.`, 'info');
    for (const m of MODELS) {
      if (!d.stock[m.id] && Math.random() < 0.6) { d.stock[m.id] = newStock(m); this.spawnStock(m.id); }
    }
    commit(); this.save();
  }

  timers(dt: number) {
    this.saveT += dt;
    if (this.saveT > 40) { this.saveT = 0; this.save(); }
    this.missionT -= dt;
    if (this.missionT <= 0) {
      this.missionT = 1;
      const d = this.d;
      while (d.mission < MISSIONS.length && MISSIONS[d.mission].done(d, this)) {
        const m = MISSIONS[d.mission];
        d.money += m.reward;
        this.toast(`Mission complete! ${m.reward ? '+' + fmt(m.reward) + ' coins' : ''}`, 'good');
        d.mission++;
        commit(); this.save();
      }
    }
    // customer spawning
    const d = this.d;
    this.custTimer -= dt;
    if (this.custTimer <= 0) {
      const traffic = TRAFFIC_BY_SHOWROOM[d.up.showroom] + d.props.reduce((a, id) => a + (PROPS.find((p) => p.id === id)?.traffic || 0), 0);
      this.custTimer = rr(24, 46) / traffic;
      const h = d.time;
      if (h > 7 && h < 21 && this.customers.length < MAX_CUSTOMERS[d.up.showroom]) {
        const cars = d.owned.filter((c) => c.listed && c.parked && !this.customers.some((q) => q.carUid === c.uid));
        if (cars.length) this.spawnCustomer(cars[Math.floor(Math.random() * cars.length)]);
      }
    }
  }

  rebuildObstacles(exclude?: THREE.Object3D) {
    const o = this.obst;
    o.length = 0;
    const add = (mesh: THREE.Object3D) => {
      const u = mesh.userData;
      const n = Math.max(2, Math.round(u.L / 2.2));
      const r = u.W * 0.5 + 0.08;
      const h = mesh.rotation.y;
      const fx = Math.sin(h), fz = Math.cos(h);
      for (let i = 0; i < n; i++) {
        const t = (i / (n - 1) - 0.5) * (u.L - 2 * r);
        o.push({ x: mesh.position.x + fx * t, z: mesh.position.z + fz * t, r });
      }
    };
    const ex = exclude ?? this.player.car?.mesh;
    for (const e of this.cars.values()) if (e.mesh !== ex) add(e.mesh);
    for (const s of this.stock.values()) add(s.mesh);
    for (const t of this.traffic) add(t.mesh);
  }

  pushOut(x: number, z: number, r: number) {
    let px = x, pz = z;
    for (const b of this.world.boxes) {
      if (px < b.x0 - r || px > b.x1 + r || pz < b.z0 - r || pz > b.z1 + r) continue;
      const cx = clamp(px, b.x0, b.x1), cz = clamp(pz, b.z0, b.z1);
      const dx = px - cx, dz = pz - cz, d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 > 1e-9) { const d = Math.sqrt(d2), k = (r - d) / d; px += dx * k; pz += dz * k; }
      else {
        const l = px - b.x0, rt = b.x1 - px, t = pz - b.z0, bt = b.z1 - pz, m = Math.min(l, rt, t, bt);
        if (m === l) px = b.x0 - r; else if (m === rt) px = b.x1 + r; else if (m === t) pz = b.z0 - r; else pz = b.z1 + r;
      }
    }
    const circ = (c: { x: number; z: number; r: number }) => {
      const dx = px - c.x, dz = pz - c.z, rr2 = r + c.r;
      if (Math.abs(dx) > rr2 || Math.abs(dz) > rr2) return;
      const d2 = dx * dx + dz * dz;
      if (d2 < rr2 * rr2 && d2 > 1e-9) { const d = Math.sqrt(d2), k = (rr2 - d) / d; px += dx * k; pz += dz * k; }
    };
    for (const c of this.world.circles) circ(c);
    for (const c of this.obst) circ(c);
    return { dx: px - x, dz: pz - z };
  }

  updatePlayer(dt: number) {
    const P = this.player;
    const panel = U.get().panel;
    const frozen = !!panel;
    if (P.state === 'foot') {
      const inp = frozen ? { x: 0, y: 0, run: false } : this.moveInput();
      const yaw = this.cam.yaw;
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
      const mx = fx * inp.y + rx * inp.x, mz = fz * inp.y + rz * inp.x;
      const mag = Math.min(1, Math.hypot(inp.x, inp.y));
      const speed = (inp.run ? 6.6 : 3.4) * (inp.run ? 1 : Math.max(0.5, mag));
      if (mag > 0.05) {
        const l = Math.hypot(mx, mz);
        P.pos.x += (mx / l) * speed * dt; P.pos.z += (mz / l) * speed * dt;
        P.heading += angDiff(P.heading, Math.atan2(mx, mz)) * Math.min(1, dt * 12);
        P.walk += dt * speed * 1.9;
      } else P.walk *= 0.9;
      const r = this.pushOut(P.pos.x, P.pos.z, 0.42);
      P.pos.x += r.dx; P.pos.z += r.dz;
      P.pos.x = clamp(P.pos.x, -198, 198); P.pos.z = clamp(P.pos.z, -198, 198);
      P.mesh.position.set(P.pos.x, 0, P.pos.z);
      P.mesh.rotation.y = P.heading;
      this.animate(P.mesh, P.walk, mag > 0.05 ? 1 : 0);
    } else if (P.state === 'car' && P.car) {
      this.drive(P.car, dt, frozen);
      P.pos.set(P.car.mesh.position.x, 0, P.car.mesh.position.z);
    }
  }

  animate(m: THREE.Group, t: number, amp: number) {
    const u = m.userData;
    const s = Math.sin(t) * 0.7 * amp;
    u.legL.rotation.x = s; u.legR.rotation.x = -s;
    u.armL.rotation.x = -s * 0.8; u.armR.rotation.x = s * 0.8;
  }

  drive(e: Ent, dt: number, frozen: boolean) {
    const u = e.mesh.userData;
    const vmax = Math.min(48, Math.max(13, e.model.vmax * 0.17));
    const inp = frozen ? { x: 0, y: 0 } : this.moveInput();
    const hb = !frozen && (this.keys.has('Space') || this.handbrake);
    const acc = vmax / 5;
    if (inp.y > 0.05) {
      if (e.speed < -0.5) e.speed += 22 * dt * inp.y;
      else e.speed += acc * inp.y * dt * (1 - (Math.max(0, e.speed) / vmax) * 0.85);
    } else if (inp.y < -0.05) {
      if (e.speed > 0.5) e.speed -= 18 * dt * -inp.y;
      else e.speed += inp.y * acc * 0.55 * dt;
    } else {
      const drag = Math.min(Math.abs(e.speed), (1.6 + Math.abs(e.speed) * 0.1) * dt);
      e.speed -= Math.sign(e.speed) * drag;
    }
    if (hb) e.speed -= Math.sign(e.speed) * Math.min(Math.abs(e.speed), 24 * dt);
    e.speed = clamp(e.speed, -vmax * 0.3, vmax);
    const maxSteer = 0.62 / (1 + Math.abs(e.speed) * 0.06);
    e.steer += (inp.x * maxSteer - e.steer) * Math.min(1, dt * 8);
    const wb = u.L * 0.62;
    let h = e.mesh.rotation.y;
    h -= (e.speed / wb) * Math.tan(e.steer) * (hb && Math.abs(e.speed) > 4 ? 1.5 : 1) * dt;
    e.mesh.rotation.y = h;
    e.mesh.position.x += Math.sin(h) * e.speed * dt;
    e.mesh.position.z += Math.cos(h) * e.speed * dt;
    // collisions
    const n = Math.max(2, Math.round(u.L / 2.2)), r = u.W * 0.5 + 0.08;
    let hit = 0;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < n; i++) {
        const t = (i / (n - 1) - 0.5) * (u.L - 2 * r);
        const res = this.pushOut(e.mesh.position.x + Math.sin(h) * t, e.mesh.position.z + Math.cos(h) * t, r);
        if (res.dx || res.dz) { e.mesh.position.x += res.dx; e.mesh.position.z += res.dz; hit = Math.max(hit, Math.hypot(res.dx, res.dz)); }
      }
    }
    if (hit > 0.003 && Math.abs(e.speed) > 1) e.speed *= 0.6;
    e.mesh.position.x = clamp(e.mesh.position.x, -198, 198);
    e.mesh.position.z = clamp(e.mesh.position.z, -198, 198);
    for (const w of u.wheels as THREE.Mesh[]) w.rotation.z -= (e.speed * dt) / u.wr;
    e.mesh.rotation.z = -e.steer * e.speed * 0.004;
    // headlights
    const night = this.world.night;
    this.headSpot.intensity = night * 90;
    this.headSpot.position.set(e.mesh.position.x, 1, e.mesh.position.z).addScaledVector(new V3(Math.sin(h), 0, Math.cos(h)), u.L / 2);
    this.headSpot.target.position.copy(this.headSpot.position).addScaledVector(new V3(Math.sin(h), -0.1, Math.cos(h)), 20);
  }

  /* ================== CAMERA ================== */
  updateCamera(dt: number) {
    const P = this.player, C = this.cam;
    C.lookIdle += dt;
    const target = new V3();
    let dist = 5.5;
    if (P.state === 'car' && P.car) {
      target.set(P.car.mesh.position.x, 1.4, P.car.mesh.position.z);
      dist = 6.5 + P.car.mesh.userData.L * 0.75;
      if (C.lookIdle > 1.4 && Math.abs(P.car.speed) > 1) {
        const want = P.car.mesh.rotation.y + (P.car.speed < 0 ? 0 : Math.PI);
        C.yaw += angDiff(C.yaw, want) * (1 - Math.exp(-2.2 * dt));
      }
    } else if (P.state === 'bus' && this.bus) {
      target.set(this.bus.mesh.position.x, 1.8, this.bus.mesh.position.z);
      dist = 17;
      C.yaw += angDiff(C.yaw, this.bus.mesh.rotation.y + Math.PI + 0.35) * (1 - Math.exp(-2 * dt));
      C.pitch += (0.3 - C.pitch) * (1 - Math.exp(-2 * dt));
    } else target.set(P.pos.x, 1.55, P.pos.z);
    const cp = Math.cos(C.pitch), off = new V3(Math.sin(C.yaw) * cp, Math.sin(C.pitch), Math.cos(C.yaw) * cp);
    // clip vs buildings
    let use = dist;
    const own = P.state === 'foot' ? 1 : 0;
    for (let k = 1; k <= 12; k++) {
      const t = (k / 12) * dist;
      const px = target.x + off.x * t, py = target.y + off.y * t, pz = target.z + off.z * t;
      let blocked = false;
      for (const b of this.world.boxes) {
        if (b.glass || py > b.h || px < b.x0 - 0.2 || px > b.x1 + 0.2 || pz < b.z0 - 0.2 || pz > b.z1 + 0.2) continue;
        blocked = true; break;
      }
      if (blocked) { use = Math.max(own ? 1.6 : 3, t - 0.6); break; }
    }
    this.camDist = this.camDist === undefined ? use : this.camDist + (use - this.camDist) * (use < this.camDist ? 1 : 1 - Math.exp(-4 * dt));
    this.camera.position.set(target.x + off.x * this.camDist, Math.max(0.6, target.y + off.y * this.camDist), target.z + off.z * this.camDist);
    this.camera.lookAt(target);
    const fovT = P.state === 'car' && P.car ? 62 + Math.min(14, Math.abs(P.car.speed) * 0.35) : 62;
    if (Math.abs(this.camera.fov - fovT) > 0.1) { this.camera.fov += (fovT - this.camera.fov) * Math.min(1, dt * 4); this.camera.updateProjectionMatrix(); }
  }
  camDist: number | undefined = undefined;

  menuCamera(dt: number) {
    this.menuAng += dt * 0.12;
    const cx = -50, cz = 22;
    this.camera.position.set(cx + Math.sin(this.menuAng) * 40, 11 + Math.sin(this.menuAng * 0.7) * 2, cz - Math.cos(this.menuAng) * 40 - 12);
    this.camera.lookAt(cx, 2.5, cz);
    this.camDist = undefined;
  }

  cull() {
    const c = this.camera.position;
    for (const s of this.stock.values()) s.mesh.visible = Math.hypot(s.mesh.position.x - c.x, s.mesh.position.z - c.z) < 150;
    for (const t of this.traffic) t.mesh.visible = Math.hypot(t.mesh.position.x - c.x, t.mesh.position.z - c.z) < 190;
  }

  /* ================== CUSTOMERS ================== */
  spawnCustomer(car: OwnedCar) {
    const type = pickType();
    const mv = marketValue(MODEL[car.mid], car.dmg);
    const color = SHIRTS[Math.floor(Math.random() * SHIRTS.length)];
    const mesh = buildPerson({ shirt: color, pants: ['#1e293b', '#44403c', '#1e3a5f', '#3f3f46'][Math.floor(Math.random() * 4)], hair: ['#1a1a1a', '#4a2c10', '#8a6a3a', '#111'][Math.floor(Math.random() * 4)], skin: ['#e0ac82', '#c68642', '#8d5524', '#f1c27d'][Math.floor(Math.random() * 4)] });
    mesh.position.set(-12, 0, 9.5);
    this.scene.add(mesh);
    const c: Cust = {
      id: this.custId++, name: CUST_NAMES[Math.floor(Math.random() * CUST_NAMES.length)], type, mesh, state: 'walkIn',
      path: [[-62, 10.5], [-62, 14.2], [-62, 19.5]], timer: 0, carUid: car.uid, maxPay: maxPayFor(type, mv, this.d.up.showroom), offer: 0,
      askSnap: car.price, patience: 3, msg: 'Just browsing... 👀', t: 0, wait: 0, ang: 0, color,
    };
    this.customers.push(c);
  }

  walk(c: Cust, dt: number, speed = 1.7) {
    const tgt = c.path[0];
    if (!tgt) return true;
    const m = c.mesh.position;
    const dx = tgt[0] - m.x, dz = tgt[1] - m.z, d = Math.hypot(dx, dz);
    if (d < 0.15) { c.path.shift(); return c.path.length === 0; }
    const s = Math.min(d, speed * dt);
    m.x += (dx / d) * s; m.z += (dz / d) * s;
    c.mesh.rotation.y += angDiff(c.mesh.rotation.y, Math.atan2(dx, dz)) * Math.min(1, dt * 8);
    c.t += dt * speed * 3.2;
    this.animate(c.mesh, c.t, 1);
    return false;
  }

  custLeave(c: Cust, msg: string) {
    if (c.state === 'leaving') return;
    c.state = 'leaving'; c.msg = msg;
    const m = c.mesh.position;
    c.path = inRect(SHOWROOM, m.x, m.z) ? [[-62, 17], [-62, 12], [-12, 9.5]] : [[m.x, 12], [-12, 9.5]];
    this.syncCustomers();
  }

  updateCustomers(dt: number) {
    let changed = false;
    for (let i = this.customers.length - 1; i >= 0; i--) {
      const c = this.customers[i];
      const ent = this.cars.get(c.carUid);
      if (c.state !== 'leaving' && (!ent || !ent.data.listed || !ent.data.parked)) {
        this.custLeave(c, 'Oh, the car is gone… maybe next time.');
        const p = U.get().panel;
        if (p?.type === 'nego' && p.cid === c.id) this.closePanel();
      }
      switch (c.state) {
        case 'walkIn':
          if (this.walk(c, dt)) { c.state = 'browse'; c.timer = 3.5; c.msg = 'Nice showroom! 🙂'; changed = true; }
          break;
        case 'browse':
          c.timer -= dt; c.mesh.rotation.y += dt * 0.5; this.animate(c.mesh, 0, 0);
          if (c.timer <= 0 && ent) {
            const s = ent.mesh.position;
            c.path = [[-62, 14.2], [s.x + 1.8, 13], [s.x + 1.8, s.z]];
            c.state = 'toCar'; c.msg = 'Let me look at that car…'; changed = true;
          }
          break;
        case 'toCar':
          if (this.walk(c, dt)) {
            c.state = 'inspect'; c.timer = 6; c.msg = 'Hmm, nice! Let me inspect it. 🔍'; changed = true;
            if (ent) {
              const h = ent.mesh.rotation.y, dx = c.mesh.position.x - ent.mesh.position.x, dz = c.mesh.position.z - ent.mesh.position.z;
              const lx = dx * Math.cos(h) - dz * Math.sin(h), lz = dx * Math.sin(h) + dz * Math.cos(h);
              c.ang = Math.atan2(lz / (ent.mesh.userData.L / 2 + 1.1), lx / (ent.mesh.userData.W / 2 + 1.1));
            }
          }
          break;
        case 'inspect':
          if (ent) {
            c.timer -= dt; c.ang += dt * 1.3;
            const L = ent.mesh.userData.L / 2 + 1.1, W = ent.mesh.userData.W / 2 + 1.1, h = ent.mesh.rotation.y;
            const lx = Math.cos(c.ang) * W, lz = Math.sin(c.ang) * L;
            const wx = ent.mesh.position.x + lx * Math.cos(h) + lz * Math.sin(h);
            const wz = ent.mesh.position.z - lx * Math.sin(h) + lz * Math.cos(h);
            c.mesh.position.x += (wx - c.mesh.position.x) * Math.min(1, dt * 6);
            c.mesh.position.z += (wz - c.mesh.position.z) * Math.min(1, dt * 6);
            c.mesh.rotation.y = Math.atan2(ent.mesh.position.x - wx, ent.mesh.position.z - wz);
            c.t += dt * 4; this.animate(c.mesh, c.t, 1);
            if (c.timer <= 0) this.customerDecides(c, ent.data);
          }
          break;
        case 'waiting':
          c.wait -= dt; this.animate(c.mesh, 0, 0);
          if (ent) c.mesh.rotation.y += angDiff(c.mesh.rotation.y, Math.atan2(this.player.pos.x - c.mesh.position.x, this.player.pos.z - c.mesh.position.z)) * Math.min(1, dt * 4);
          if (c.wait <= 0) { this.custLeave(c, 'I can’t wait any longer. Bye!'); const p = U.get().panel; if (p?.type === 'nego' && p.cid === c.id) this.closePanel(); }
          break;
        case 'leaving':
          if (this.walk(c, dt, 2.1)) { this.scene.remove(c.mesh); this.customers.splice(i, 1); changed = true; }
          break;
      }
    }
    if (changed) this.syncCustomers();
  }

  customerDecides(c: Cust, car: OwnedCar) {
    const ask = car.price;
    c.askSnap = ask;
    if (ask > c.maxPay * 1.18) {
      this.custLeave(c, 'That’s WAY too expensive! No deal. 😠');
      this.toast(`${c.name} walked away — your price on the ${MODEL[car.mid].name} is too high.`, 'bad');
      return;
    }
    c.offer = firstOffer(c.type, ask, c.maxPay);
    c.state = 'waiting'; c.wait = 110; c.patience = 3;
    c.msg = c.offer >= ask ? `I’ll pay ${fmt(c.offer)} for it!` : `I’d offer ${fmt(c.offer)} for it. Interested?`;
    this.toast(`${c.name} wants to talk about the ${MODEL[car.mid].name}!`, 'info');
    this.syncCustomers();
  }

  custById(id: number) { return this.customers.find((c) => c.id === id); }

  openNego(cid: number) {
    const c = this.custById(cid);
    if (!c || c.state !== 'waiting') { this.toast('That customer is not ready to talk yet.', 'info'); return; }
    const ent = this.cars.get(c.carUid);
    if (ent && ent.data.price !== c.askSnap) {
      c.askSnap = ent.data.price;
      if (ent.data.price > c.maxPay * 1.18) { this.custLeave(c, 'You changed the price… too high for me!'); return; }
      c.offer = firstOffer(c.type, ent.data.price, c.maxPay);
      c.msg = `With the new price, I’d offer ${fmt(c.offer)}.`;
    }
    this.openPanel({ type: 'nego', cid });
  }

  negoAccept(cid: number) {
    const c = this.custById(cid);
    if (!c || c.state !== 'waiting') return;
    this.completeSale(c, c.offer);
  }
  negoReject(cid: number) {
    const c = this.custById(cid);
    if (!c) return;
    this.custLeave(c, 'Fine. Goodbye! 👋');
    this.closePanel();
    this.toast(`You rejected ${c.name}'s offer.`, 'info');
  }
  negoCounter(cid: number, amount: number) {
    const c = this.custById(cid);
    if (!c || c.state !== 'waiting') return;
    amount = Math.round(amount);
    if (!(amount > c.offer)) { this.toast(`Your counter must be higher than their offer (${fmt(c.offer)}).`, 'bad'); return; }
    const ask = this.cars.get(c.carUid)?.data.price ?? amount;
    if (amount <= c.maxPay * 0.95 || (amount <= c.maxPay && Math.random() < 0.55)) {
      c.msg = 'Deal! You drive a hard bargain. 🤝';
      this.completeSale(c, amount);
      return;
    }
    c.patience--;
    if (c.patience <= 0 || amount > c.maxPay * 1.22) {
      this.custLeave(c, amount > c.maxPay * 1.22 ? 'No way! That’s outrageous. 😤' : 'I’m done negotiating. Goodbye!');
      this.closePanel();
      this.toast(`${c.name} left the negotiation.`, 'bad');
      return;
    }
    const target = Math.min(amount, c.maxPay, ask);
    c.offer = Math.max(c.offer + 1, Math.round(c.offer + (target - c.offer) * rr(0.3, 0.55)));
    c.msg = `Hmm… how about ${fmt(c.offer)}? That’s my best.`;
    this.syncCustomers();
  }

  completeSale(c: Cust, price: number) {
    const ent = this.cars.get(c.carUid);
    if (!ent) return;
    const d = this.d, car = ent.data;
    const profit = price - car.invested;
    const lvlBefore = levelOf(d);
    d.money += price; d.earned += price; d.totalProfit += profit; d.sold++; d.customersServed++;
    this.tx('sell', `Sold ${ent.model.name} to ${c.name}`, price, profit);
    this.cars.delete(c.carUid);
    const i = d.owned.findIndex((q) => q.uid === c.carUid);
    if (i >= 0) d.owned.splice(i, 1);
    this.leaving.push({ mesh: ent.mesh, t: 0 });
    c.msg = 'Thank you! Pleasure doing business! 😀';
    c.state = 'waiting';
    this.custLeave(c, c.msg);
    this.closePanel();
    this.toast(`SOLD! ${ent.model.name} for ${fmt(price)} coins — profit ${profit >= 0 ? '+' : ''}${fmt(profit)}`, profit >= 0 ? 'good' : 'bad');
    const lvl = levelOf(d);
    if (lvl > lvlBefore) this.toast(`🎉 Business Level ${lvl} reached!`, 'good');
    commit(); this.save();
  }

  updateLeaving(dt: number) {
    for (let i = this.leaving.length - 1; i >= 0; i--) {
      const l = this.leaving[i];
      l.t += dt;
      const h = l.mesh.rotation.y, v = Math.min(14, l.t * 4);
      l.mesh.position.x += Math.sin(h) * v * dt; l.mesh.position.z += Math.cos(h) * v * dt;
      for (const w of l.mesh.userData.wheels as THREE.Mesh[]) w.rotation.z -= (v * dt) / l.mesh.userData.wr;
      if (l.t > 6) { this.scene.remove(l.mesh); this.leaving.splice(i, 1); }
    }
  }

  syncCustomers() {
    const list: CustView[] = this.customers.map((c) => {
      const ent = this.cars.get(c.carUid);
      const m = ent ? MODEL[ent.data.mid] : null;
      return {
        id: c.id, name: c.name, type: c.type, state: c.state, carUid: c.carUid, carName: m?.name || '—',
        ask: ent?.data.price || 0, offer: c.offer, msg: c.msg, patience: c.patience,
        mv: ent && m ? marketValue(m, ent.data.dmg) : 0, invested: ent?.data.invested || 0, color: c.color,
      };
    });
    H.set({ customers: list });
  }

  /* ================== TRAFFIC ================== */
  initTraffic() {
    const pick = () => {
      const m = MODEL[TRAFFIC_MODELS[Math.floor(Math.random() * TRAFFIC_MODELS.length)]];
      const mesh = buildCar({ body: m.body, color: ['#e5e7eb', '#1f2937', '#2563eb', '#dc2626', '#ca8a04', '#16a34a', '#7c3aed'][Math.floor(Math.random() * 7)], extras: m.extras.filter((e) => e !== 'lift'), o: m.o }, cleanDmg(), Math.floor(Math.random() * 99999));
      this.scene.add(mesh);
      return mesh;
    };
    for (let n = 0; n < 9; n++) {
      const i = Math.floor(Math.random() * 3), j = Math.floor(Math.random() * 3);
      const t: TCar = { mesh: pick(), a: [0, 0], b: [0, 0], i, j, pi: -9, pj: -9, t: Math.random(), v: rr(8, 12), wait: 0, cv: 0 };
      this.nextSeg(t);
      this.traffic.push(t);
    }
  }

  nextSeg(t: TCar) {
    const oi = t.i, oj = t.j;
    const nb: [number, number][] = [];
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = oi + di, nj = oj + dj;
      if (ni < 0 || ni > 2 || nj < 0 || nj > 2) continue;
      nb.push([ni, nj]);
    }
    const fwd = nb.filter(([ni, nj]) => !(ni === t.pi && nj === t.pj));
    const arr = fwd.length ? fwd : nb;
    const c = arr[Math.floor(Math.random() * arr.length)];
    t.pi = oi; t.pj = oj; t.a = [ROADS[oi], ROADS[oj]];
    t.i = c[0]; t.j = c[1]; t.b = [ROADS[c[0]], ROADS[c[1]]];
  }

  updateTraffic(dt: number) {
    const pp = this.player.pos;
    for (const t of this.traffic) {
      const dx = t.b[0] - t.a[0], dz = t.b[1] - t.a[1], len = Math.hypot(dx, dz);
      const ux = dx / len, uz = dz / len;
      const px = t.a[0] + dx * t.t + -uz * 3.4, pz = t.a[1] + dz * t.t + ux * 3.4;
      // stop for player / other things ahead
      let stop = false;
      const rel = [pp.x - t.mesh.position.x, pp.z - t.mesh.position.z];
      const ahead = rel[0] * ux + rel[1] * uz, lat = Math.abs(-rel[0] * uz + rel[1] * ux);
      if (ahead > 0 && ahead < 10 && lat < 2.6) stop = true;
      for (const o of this.traffic) {
        if (o === t) continue;
        const r2 = [o.mesh.position.x - t.mesh.position.x, o.mesh.position.z - t.mesh.position.z];
        const a2 = r2[0] * ux + r2[1] * uz, l2 = Math.abs(-r2[0] * uz + r2[1] * ux);
        if (a2 > 0 && a2 < 8 && l2 < 2.4) stop = true;
      }
      const tv = stop ? 0 : t.v;
      const nv = t.cv + (tv - t.cv) * Math.min(1, dt * 2.5);
      t.cv = nv;
      t.t += (nv * dt) / len;
      if (t.t >= 1) { t.t = 0; this.nextSeg(t); }
      const m = t.mesh;
      if (m.position.lengthSq() === 0) m.position.set(px, 0, pz);
      m.position.x += (px - m.position.x) * Math.min(1, dt * 6);
      m.position.z += (pz - m.position.z) * Math.min(1, dt * 6);
      const want = Math.atan2(ux, uz);
      m.rotation.y += angDiff(m.rotation.y, want) * Math.min(1, dt * 5);
      for (const w of m.userData.wheels as THREE.Mesh[]) w.rotation.z -= (nv * dt) / m.userData.wr;
    }
  }

  /* ================== BUS ================== */
  stopInteract(st: BusStop) {
    if (this.bus) { this.toast('A bus is already on its way.', 'info'); return; }
    this.openPanel({ type: 'bus', stopId: st.id });
  }

  callBus(stopId: string, destId: string) {
    const st = BUS_STOPS.find((s) => s.id === stopId)!, dest = BUS_STOPS.find((s) => s.id === destId)!;
    this.closePanel();
    if (this.bus || st === dest) return;
    const m = MODEL['citybus'];
    const mesh = buildCar({ body: m.body, color: '#2563eb', extras: ['busSign', 'band:#ffffff'], o: m.o }, cleanDmg(), 7);
    const back = 90;
    const path = mkPath([[st.lane.x - st.dir.x * back, st.lane.z - st.dir.z * back], [st.lane.x, st.lane.z]]);
    mesh.position.set(path.pts[0][0], 0, path.pts[0][1]);
    mesh.rotation.y = st.heading;
    this.scene.add(mesh);
    this.bus = { mesh, phase: 'arriving', t: 0, dur: 5, path, stop: st, dest, wait: 0, heading: st.heading };
    this.toast(`🚌 The bus to ${dest.name} is arriving at ${st.name}…`, 'info');
  }

  boardBus() {
    const b = this.bus;
    if (!b || b.phase !== 'ready' || !b.dest) return;
    const route = mkPath(busRoute(b.stop, b.dest));
    H.set({ fade: 1 });
    setTimeout(() => {
      if (!this.bus) return;
      b.path = route; b.phase = 'travel'; b.t = 0; b.dur = clamp(route.total / 22, 5, 11);
      this.player.state = 'bus'; this.player.mesh.visible = false;
      this.cam.yaw = b.mesh.rotation.y + Math.PI; this.cam.pitch = 0.3;
      H.set({ fade: 0 });
      this.toast(`Travelling to ${b.dest!.name}…`, 'info');
    }, 450);
  }

  exitBus() {
    const b = this.bus;
    if (!b || b.phase !== 'arrived') return;
    const st = b.dest!;
    H.set({ fade: 1 });
    setTimeout(() => {
      const spot = st.axis === 'x' ? { x: st.along + 3.2, z: st.c + st.side * 8.2 } : { x: st.c + st.side * 8.2, z: st.along + 3.2 };
      this.player.pos.set(spot.x, 0, spot.z);
      this.player.state = 'foot'; this.player.mesh.visible = true;
      this.player.heading = Math.atan2(-st.dir.x, -st.dir.z);
      this.cam.yaw = this.player.heading + Math.PI; this.cam.pitch = 0.3;
      b.phase = 'leaving'; b.t = 0; b.dur = 6;
      b.path = mkPath([[st.lane.x, st.lane.z], [st.lane.x + st.dir.x * 110, st.lane.z + st.dir.z * 110]]);
      H.set({ fade: 0, bus: null });
      this.toast(`You arrived at ${st.name}.`, 'good');
    }, 450);
  }

  updateBus(dt: number) {
    const b = this.bus;
    if (!b) return;
    b.t += dt;
    const u = Math.min(1, b.t / b.dur);
    const m = b.mesh;
    const place = (s: number, smooth: boolean) => {
      const p = samplePath(b.path, s);
      m.position.set(p.x, 0, p.z);
      if (smooth) m.rotation.y += angDiff(m.rotation.y, p.h) * Math.min(1, dt * 5);
      else m.rotation.y = p.h;
    };
    switch (b.phase) {
      case 'arriving': {
        place(b.path.total * (1 - Math.pow(1 - u, 3)), false);
        if (u >= 1) { b.phase = 'ready'; b.wait = 60; this.toast('The bus has arrived — walk to it and press E / tap Interact to board.', 'info'); }
        break;
      }
      case 'ready':
        b.wait -= dt;
        if (b.wait <= 0) { b.phase = 'leaving'; b.t = 0; b.dur = 6; b.path = mkPath([[b.stop.lane.x, b.stop.lane.z], [b.stop.lane.x + b.stop.dir.x * 110, b.stop.lane.z + b.stop.dir.z * 110]]); this.toast('The bus left without you.', 'info'); }
        break;
      case 'travel': {
        const e = u * u * u * (u * (u * 6 - 15) + 10);
        place(b.path.total * e, true);
        for (const w of m.userData.wheels as THREE.Mesh[]) w.rotation.z -= (b.path.total / b.dur) * dt / m.userData.wr;
        if (u >= 1) {
          b.phase = 'arrived';
          this.toast(`Arrived at ${b.dest!.name}! Press E / tap Exit to get off.`, 'good');
        }
        break;
      }
      case 'leaving':
        place(b.path.total * u * u * u, false);
        if (u >= 1) { this.scene.remove(m); this.bus = null; H.set({ bus: null }); }
        break;
      default: break;
    }
  }

  /* ================== HUD ================== */
  missionText() {
    const d = this.d;
    return d.mission < MISSIONS.length ? MISSIONS[d.mission].t : 'You have mastered the dealership business!';
  }

  updateHud() {
    const P = this.player, d = this.d;
    let loc = 'Dream Town';
    for (const z of ZONES) if (inRect(z.r, P.pos.x, P.pos.z)) { loc = z.name === 'Dream Motors Showroom' ? d.name + ' Showroom' : z.name; break; }
    if (loc === 'Dream Town' && (ROADS.some((r) => Math.abs(P.pos.x - r) < 7) || ROADS.some((r) => Math.abs(P.pos.z - r) < 7))) loc = 'Main Road';
    let prompt: string | null = null, carPrompt: string | null = null;
    if (P.state === 'foot' && !U.get().panel) {
      prompt = this.bestCandidate()?.text ?? null;
      const e = this.nearestOwnedCar();
      if (e) carPrompt = `Drive ${e.model.name}`;
    }
    if (P.state === 'bus' && this.bus?.phase === 'arrived') prompt = 'Get off the bus';
    let bus: null | { phase: string; dest: string; progress: number; from: string } = null;
    if (this.bus) bus = { phase: this.bus.phase, dest: this.bus.dest?.name || '', from: this.bus.stop.name, progress: this.bus.phase === 'travel' ? Math.min(1, this.bus.t / this.bus.dur) : 0 };
    const cur = this.player.car;
    H.set({
      speed: cur ? Math.round(Math.abs(cur.speed) * 3.6) : 0, loc, prompt, carPrompt, driving: P.state === 'car', inCar: P.state === 'car',
      objective: this.missionText(), hours: d.time, day: d.day, bus,
      bubbles: this.projectBubbles(),
    });
  }

  projectBubbles() {
    const out: { id: number; x: number; y: number; text: string; urgent: boolean }[] = [];
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    const v = new V3();
    for (const c of this.customers) {
      if (!c.msg) continue;
      v.set(c.mesh.position.x, 2.35, c.mesh.position.z).project(this.camera);
      if (v.z > 1 || v.z < -1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) continue;
      const dist = c.mesh.position.distanceTo(this.camera.position);
      if (dist > 38) continue;
      out.push({ id: c.id, x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h, text: c.state === 'waiting' ? `💬 ${c.msg}` : c.msg, urgent: c.state === 'waiting' });
    }
    return out;
  }

  /* ================== MINIMAP ================== */
  buildMiniStatic() {
    const S = 2, N = 460;
    const cv = document.createElement('canvas');
    cv.width = cv.height = N * S;
    const c = cv.getContext('2d')!;
    const X = (v: number) => (v + N / 2) * S;
    c.fillStyle = '#58854a'; c.fillRect(0, 0, N * S, N * S);
    c.fillStyle = '#4b4f57';
    for (const r of ROADS) { c.fillRect(X(-205), X(r - 7), 410 * S, 14 * S); c.fillRect(X(r - 7), X(-205), 14 * S, 410 * S); }
    c.fillStyle = '#3a3d44';
    for (const [x0, x1, z0, z1] of [[-47, -16, 15, 32], [-77, -47, 41, 62], [12, 88, 12, 80], [-90, -10, -76, -52], [10, 90, -74, -38]]) c.fillRect(X(x0), X(z0), (x1 - x0) * S, (z1 - z0) * S);
    c.fillStyle = '#a3a8b0';
    for (const b of this.world.boxes) if (b.h > 2.5 && !b.glass) c.fillRect(X(b.x0), X(b.z0), (b.x1 - b.x0) * S, (b.z1 - b.z0) * S);
    this.miniStatic = cv;
  }

  drawMini() {
    const cv = this.mini;
    if (!cv || !this.miniStatic) return;
    const c = cv.getContext('2d');
    if (!c) return;
    const size = cv.width, view = 150, S = 2, N = 460;
    const px = this.started ? this.player.pos.x : -55, pz = this.started ? this.player.pos.z : 25;
    c.fillStyle = '#58854a'; c.fillRect(0, 0, size, size);
    const sx = (px + N / 2) * S - (view / 2) * S, sy = (pz + N / 2) * S - (view / 2) * S;
    c.drawImage(this.miniStatic, sx, sy, view * S, view * S, 0, 0, size, size);
    const k = size / view;
    const M = (x: number, z: number) => [(x - px) * k + size / 2, (z - pz) * k + size / 2];
    const dot = (x: number, z: number, col: string, r = 4, label?: string) => {
      const [mx, mz] = M(x, z);
      if (mx < -10 || mz < -10 || mx > size + 10 || mz > size + 10) return;
      c.fillStyle = col; c.beginPath(); c.arc(mx, mz, r, 0, TAU); c.fill();
      c.strokeStyle = '#fff'; c.lineWidth = 1.2; c.stroke();
      if (label) { c.fillStyle = '#fff'; c.font = 'bold 9px sans-serif'; c.textAlign = 'center'; c.fillText(label, mx, mz - r - 2); }
    };
    for (const s of BUS_STOPS) dot(s.x, s.z, '#2563eb', 4, '🚌');
    dot(-62, 23, '#f5c518', 6, 'HQ');
    dot(-62, 52, '#f97316', 5, '🔧');
    dot(50, 46, '#ef4444', 6, 'USED');
    dot(-50, -64, '#e8c766', 6, 'LUX');
    dot(52, -64, '#06b6d4', 6, 'NEW');
    dot(156, 50, '#a855f7', 5, 'CITY');
    for (const p of PROPS) dot(p.x, p.z, this.started && this.d.props.includes(p.id) ? '#22c55e' : '#94a3b8', 4);
    for (const cu of this.customers) dot(cu.mesh.position.x, cu.mesh.position.z, '#22c55e', 3);
    if (this.bus) dot(this.bus.mesh.position.x, this.bus.mesh.position.z, '#38bdf8', 5);
    // player arrow
    const [mx, mz] = M(px, pz);
    const h = this.player.state === 'car' && this.player.car ? this.player.car.mesh.rotation.y : this.player.heading;
    c.save(); c.translate(mx, mz); c.rotate(-h + Math.PI);
    c.fillStyle = '#ffffff'; c.strokeStyle = '#dc2626'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(0, -8); c.lineTo(6, 7); c.lineTo(0, 3); c.lineTo(-6, 7); c.closePath(); c.fill(); c.stroke();
    c.restore();
  }
}

export const game = new Game();
export { MISSIONS };
