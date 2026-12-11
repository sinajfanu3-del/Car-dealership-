import { createStore } from './store';

/* ------------------------------------------------------------------ */
/*  VEHICLE CATALOGUE (50 unique procedural designs)                   */
/* ------------------------------------------------------------------ */
export type Body =
  | 'mini' | 'hatch' | 'sedan' | 'wagon' | 'coupe' | 'sport' | 'super'
  | 'suv' | 'pickup' | 'van' | 'bus' | 'truck' | 'limo' | 'spider';
export type Shop = 'used' | 'prestige' | 'elite' | 'auto' | 'zone' | 'speed';
export type DmgKey = 'wreck' | 'bad' | 'worn' | 'ok' | 'good' | 'mint';

export interface VModel {
  id: string;
  name: string;
  shop: Shop;
  cat: string;
  value: number;
  body: Body;
  color: string;
  vmax: number;
  dmg: DmgKey;
  extras: string[];
  o: Record<string, number | boolean>;
}

export const SHOPS: Record<Shop, { name: string; premium: boolean }> = {
  used: { name: 'Budget Wheels Used Cars', premium: false },
  auto: { name: 'Auto World', premium: false },
  zone: { name: 'Car Zone', premium: false },
  speed: { name: 'Speed Cars', premium: false },
  prestige: { name: 'Prestige Motors', premium: true },
  elite: { name: 'Elite Autos', premium: true },
};

type Row = [string, string, Shop, string, number, Body, string, number, DmgKey, string[]?, Record<string, number | boolean>?];

const raw: Row[] = [
  // ---- USED MARKET (old / damaged) ----
  ['rustler', 'Rustler 500', 'used', 'Old Hatchback', 3500, 'mini', '#b5651d', 120, 'wreck'],
  ['pico', 'Pico City', 'used', 'Old Hatchback', 4200, 'mini', '#7ec8e3', 115, 'bad', [], { L: 3.1, rh: 1.55 }],
  ['boltc', 'Bolt Classic 72', 'used', 'Old Sedan', 5000, 'sedan', '#2e7d6b', 140, 'worn', [], { L: 4.9, hh: 0.95, bh: 1.02, rh: 1.4, W: 1.85 }],
  ['nomad', 'Nomad Wagon', 'used', 'Old Wagon', 5200, 'wagon', '#c9b27c', 130, 'worn', ['rack']],
  ['farm', 'Farmhand F-100', 'used', 'Old Pickup', 6500, 'pickup', '#8b2e2e', 135, 'bad'],
  ['bug', 'Bug Retro', 'used', 'Retro Hatchback', 5800, 'hatch', '#e6d84a', 125, 'ok', [], { L: 3.6, rh: 1.55, wr: 0.29, hh: 0.9 }],
  ['townie', 'Townie Sedan', 'used', 'Used Family Car', 6000, 'sedan', '#9aa7ad', 150, 'worn'],
  ['corso', 'Corso Van', 'used', 'Old Van', 6200, 'van', '#d9d9d9', 120, 'bad', ['band:#c0392b'], { winFrac: 0.3 }],
  ['mx', 'Roadster MX Classic', 'used', 'Old Coupe', 7000, 'coupe', '#a02828', 160, 'worn'],
  ['trekker', 'Trekker 4x4', 'used', 'Old SUV', 7500, 'suv', '#4a5d3a', 145, 'bad', ['rack']],
  ['hauler', 'Hauler Box Truck', 'used', 'Old Truck', 9000, 'truck', '#e8e8e8', 110, 'worn', ['cargo:#d6d6d6']],
  ['minibus', 'Old Minibus', 'used', 'Old Bus', 11000, 'bus', '#d8c46a', 100, 'bad', ['band:#8b5a2b'], { L: 6.2, W: 2.0, rh: 2.6, wr: 0.4 }],
  ['taxi', 'Yellow Cab', 'used', 'Used Sedan', 5500, 'sedan', '#f2c500', 140, 'worn', ['taxi']],
  ['kei', 'Kei Mini Truck', 'used', 'Old Pickup', 3800, 'pickup', '#5f8fbf', 100, 'bad', [], { L: 3.5, W: 1.45, hh: 0.8, bh: 1.05, th: 0.85, rh: 1.55, wr: 0.26, xf: 0.7, xr: 0.45, ws: 0.5 }],
  ['brawler', "Brawler Muscle '69", 'used', 'Classic Muscle', 8000, 'coupe', '#2c3e50', 190, 'worn', ['stripes', 'scoop'], { L: 4.8, W: 1.9 }],
  ['dune', 'Dune Jeep', 'used', 'Old SUV', 5200, 'suv', '#d99a3d', 120, 'bad', ['rack'], { L: 3.8, W: 1.7, rh: 1.75, xf: 0.72 }],
  // ---- AUTO WORLD ----
  ['zippy', 'Zippy Hatch', 'auto', 'Hatchback', 11000, 'hatch', '#ff6b35', 165, 'good'],
  ['urbano', 'Urbano 1.2', 'auto', 'Hatchback', 13500, 'hatch', '#3b82f6', 175, 'good', [], { L: 4.0, rh: 1.5 }],
  ['volte', 'Volt E1 Electric', 'auto', 'Electric Hatch', 17000, 'hatch', '#14b8a6', 160, 'mint', ['stripes:#ffffff'], { L: 3.8, rh: 1.52, hh: 0.8 }],
  ['civica', 'Civica Sedan', 'auto', 'Sedan', 18000, 'sedan', '#c0c0c8', 190, 'good'],
  ['aurelia', 'Aurelia Sedan', 'auto', 'Sedan', 21000, 'sedan', '#1e3a8a', 200, 'good', [], { L: 4.7 }],
  ['corvo', 'Corvo Grand Sedan', 'auto', 'Executive Sedan', 24000, 'sedan', '#111827', 210, 'mint', [], { L: 5.0, W: 1.88 }],
  ['estate', 'Estate GT Wagon', 'auto', 'Wagon', 22000, 'wagon', '#7c2d12', 205, 'good', ['rack']],
  ['gti', 'Hot Hatch GTi', 'auto', 'Hot Hatch', 26000, 'hatch', '#dc2626', 225, 'good', ['spoiler', 'stripes'], { hh: 0.8, rh: 1.42 }],
  // ---- CAR ZONE ----
  ['terra', 'Terra Compact SUV', 'zone', 'SUV', 20000, 'suv', '#65a30d', 185, 'good', [], { L: 4.2, W: 1.8 }],
  ['ranger', 'Ranger Mid SUV', 'zone', 'SUV', 27000, 'suv', '#475569', 195, 'good', ['rack']],
  ['highland', 'Highland Large SUV', 'zone', 'SUV', 35000, 'suv', '#0f172a', 200, 'mint', [], { L: 5.0, W: 2.0, rh: 1.95 }],
  ['crosser', 'Crosser Crossover', 'zone', 'Crossover', 23000, 'suv', '#f97316', 190, 'good', [], { L: 4.4, rh: 1.65, hh: 1.0, bh: 1.15, th: 1.15, wr: 0.36 }],
  ['titan', 'Titan Pickup', 'zone', 'Pickup Truck', 28000, 'pickup', '#1d4ed8', 180, 'good'],
  ['bulldog', 'Bulldog Lifted Pickup', 'zone', 'Pickup Truck', 33000, 'pickup', '#b91c1c', 175, 'good', ['lift', 'bullbar', 'lightbar']],
  ['mudder', 'Mudder Crew Cab', 'zone', 'Pickup Truck', 30000, 'pickup', '#78716c', 185, 'good', ['rack'], { L: 5.6 }],
  ['volx', 'Volt X Electric SUV', 'zone', 'Electric SUV', 38000, 'suv', '#e5e7eb', 210, 'mint', ['band:#14b8a6'], { L: 4.7, rh: 1.7 }],
  // ---- SPEED CARS ----
  ['cargo', 'Cargo Van', 'speed', 'Van', 18000, 'van', '#f5f5f5', 150, 'good', [], { winFrac: 0.3 }],
  ['mpv', 'Family MPV', 'speed', 'Minivan', 22000, 'van', '#a78bfa', 170, 'good', [], { L: 4.7, rh: 1.9, hh: 0.95, bh: 1.15, th: 1.15, xf: 0.7 }],
  ['transit', 'Transit Max', 'speed', 'Large Van', 26000, 'van', '#fbbf24', 150, 'good', ['band:#111827'], { L: 5.6, rh: 2.4, winFrac: 0.3 }],
  ['citybus', 'City Bus', 'speed', 'Bus', 60000, 'bus', '#2563eb', 100, 'mint', ['busSign', 'band:#ffffff']],
  ['coach', 'Luxury Coach', 'speed', 'Coach Bus', 90000, 'bus', '#e5e7eb', 120, 'mint', ['band:#1e3a8a'], { L: 12, W: 2.55, rh: 3.4, wr: 0.52 }],
  ['shuttle', 'Shuttle Minibus', 'speed', 'Minibus', 38000, 'bus', '#16a34a', 130, 'mint', ['band:#ffffff'], { L: 6.8, W: 2.1, rh: 2.7, wr: 0.42 }],
  ['vento', 'Vento Coupe', 'speed', 'Coupe', 30000, 'coupe', '#f43f5e', 235, 'good', ['spoiler']],
  ['delta', 'Delta Box Truck', 'speed', 'Truck', 32000, 'truck', '#0ea5e9', 120, 'good', ['cargo:#f3f4f6']],
  // ---- PRESTIGE MOTORS (luxury) ----
  ['elite', 'Elite Sedan', 'prestige', 'Luxury Sedan', 28000, 'sedan', '#0b0f19', 230, 'mint', [], { L: 4.9, W: 1.86 }],
  ['majestic', 'Majestic LX', 'prestige', 'Luxury Sedan', 45000, 'sedan', '#3f3f46', 240, 'mint', ['stripes:#c9a227'], { L: 5.2, W: 1.9, hh: 0.9 }],
  ['regal', 'Regal Luxury SUV', 'prestige', 'Luxury SUV', 52000, 'suv', '#1e293b', 220, 'mint', [], { L: 5.0, W: 2.0 }],
  ['roadster', 'Roadster SL', 'prestige', 'Luxury Roadster', 60000, 'spider', '#c0c0c0', 250, 'mint'],
  ['limo', 'Royale Limousine', 'prestige', 'Limousine', 90000, 'limo', '#050505', 190, 'mint'],
  // ---- ELITE AUTOS (sports) ----
  ['stinger', 'Stinger GT', 'elite', 'Sports Car', 75000, 'sport', '#f59e0b', 290, 'mint', ['spoiler']],
  ['aventis', 'Aventis V10', 'elite', 'Supercar', 120000, 'super', '#dc2626', 320, 'mint'],
  ['phantom', 'Phantom Coupe', 'elite', 'Luxury Coupe', 140000, 'coupe', '#111111', 270, 'mint', ['stripes:#9ca3af'], { L: 4.9, W: 1.95 }],
  ['mirage', 'Mirage Spider', 'elite', 'Supercar Spider', 180000, 'spider', '#06b6d4', 310, 'mint', [], { L: 4.4, W: 2.0, hh: 0.6, bh: 0.76 }],
  ['lumina', 'Lumina Hypercar', 'elite', 'Hypercar', 250000, 'super', '#7c3aed', 380, 'mint', ['wing'], { L: 4.6, W: 2.05, rh: 1.05 }],
];

export const MODELS: VModel[] = raw.map((r) => ({
  id: r[0], name: r[1], shop: r[2], cat: r[3], value: r[4], body: r[5], color: r[6], vmax: r[7], dmg: r[8],
  extras: r[9] || [], o: r[10] || {},
}));
export const MODEL: Record<string, VModel> = Object.fromEntries(MODELS.map((m) => [m.id, m]));

/* ------------------------------------------------------------------ */
/*  DAMAGE / CONDITION / PRICING                                       */
/* ------------------------------------------------------------------ */
export interface Dmg { dirt: number; dents: number; scratch: number; glass: number; rust: number }

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const r10 = (n: number) => Math.round(n / 10) * 10;
export const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
export const rr = (a: number, b: number) => a + Math.random() * (b - a);

export const conditionOf = (d: Dmg) =>
  Math.max(3, Math.round(100 - d.dirt * 8 - d.dents * 28 - d.scratch * 14 - d.glass * 16 - d.rust * 22));

export const condLabel = (c: number) =>
  c >= 92 ? 'Excellent' : c >= 76 ? 'Good' : c >= 56 ? 'Fair' : c >= 36 ? 'Poor' : 'Wrecked';
export const condColor = (c: number) =>
  c >= 92 ? '#22c55e' : c >= 76 ? '#84cc16' : c >= 56 ? '#eab308' : c >= 36 ? '#f97316' : '#ef4444';

const condFactor = (c: number) => 0.3 + 0.7 * Math.pow(c / 100, 1.4);
export const marketValue = (m: VModel, d: Dmg) => r10(m.value * condFactor(conditionOf(d)));
export const perfectValue = (m: VModel) => r10(m.value);

const RANGES: Record<DmgKey, [number, number]> = {
  wreck: [12, 32], bad: [28, 48], worn: [45, 65], ok: [62, 80], good: [80, 94], mint: [97, 100],
};

export function genDamage(key: DmgKey): Dmg {
  const [a, b] = RANGES[key];
  const c = rr(a, b);
  const T = 100 - c;
  const s = clamp(T / 88, 0, 1);
  const q = (v: number) => Math.round(clamp(v, 0, 1) * 100) / 100;
  return {
    dirt: q(s * 1.3 + Math.random() * 0.15),
    dents: s > 0.1 ? q(s * rr(0.6, 1.4)) : 0,
    scratch: s > 0.08 ? q(s * rr(0.5, 1.5)) : 0,
    glass: s > 0.3 && Math.random() < 0.6 ? 1 : 0,
    rust: s > 0.4 ? q(s * rr(0.3, 1.1)) : 0,
  };
}

export const cleanDmg = (): Dmg => ({ dirt: 0, dents: 0, scratch: 0, glass: 0, rust: 0 });

/* repair */
export interface RepairOpt { id: 'window' | 'body' | 'clean' | 'paint' | 'full'; label: string; desc: string; cost: number; needed: boolean }
const tierMult = (v: number) => (v < 8000 ? 1 : v < 20000 ? 1.5 : v < 60000 ? 2.5 : v < 150000 ? 4 : 6);
export const GARAGE_DISCOUNT = [0, 0, 0.1, 0.2, 0.35];

export function repairOptions(m: VModel, d: Dmg, garageLvl: number): RepairOpt[] {
  const tm = tierMult(m.value);
  const disc = 1 - GARAGE_DISCOUNT[garageLvl] ;
  const c = (n: number) => Math.round((n * tm * disc) / 5) * 5;
  const win = d.glass > 0 ? c(150) : 0;
  const body = d.dents > 0.01 ? c(200) : 0;
  const clean = d.dirt > 0.03 ? c(50) : 0;
  const paint = d.scratch > 0.01 || d.rust > 0.01 ? c(180) : 0;
  const full = Math.round((win + body + clean + paint) * 0.85 / 5) * 5;
  return [
    { id: 'window', label: 'Window Repair', desc: 'Replace cracked / broken glass', cost: win, needed: win > 0 },
    { id: 'body', label: 'Body Repair', desc: 'Pull out dents & crumpled panels', cost: body, needed: body > 0 },
    { id: 'clean', label: 'Cleaning', desc: 'Wash & detail the vehicle', cost: clean, needed: clean > 0 },
    { id: 'paint', label: 'Paint Repair', desc: 'Remove scratches & rust spots', cost: paint, needed: paint > 0 },
    { id: 'full', label: 'Full Repair', desc: 'Everything above, 15% bundle discount', cost: full, needed: full > 0 },
  ];
}

export function applyRepairTo(d: Dmg, id: RepairOpt['id']) {
  if (id === 'window' || id === 'full') d.glass = 0;
  if (id === 'body' || id === 'full') d.dents = 0;
  if (id === 'clean' || id === 'full') d.dirt = 0;
  if (id === 'paint' || id === 'full') { d.scratch = 0; d.rust = 0; }
}

/* ------------------------------------------------------------------ */
/*  UPGRADES / PROPERTIES / LEVELS                                     */
/* ------------------------------------------------------------------ */
export const SHOWROOM_COST = [0, 0, 8000, 25000, 80000];
export const PARKING_COST = [0, 0, 1500, 4000, 10000];
export const GARAGE_COST = [0, 0, 3000, 9000, 25000];
export const PREMIUM_COST = 12000;
export const MAX_LVL = 4;
export const TRAFFIC_BY_SHOWROOM = [0, 1, 1.3, 1.7, 2.2];
export const MAX_CUSTOMERS = [0, 2, 3, 4, 5];

export interface PropDef { id: string; name: string; price: number; income: number; traffic: number; x: number; z: number; desc: string }
export const PROPS: PropDef[] = [
  { id: 'annex', name: 'Annex Lot', price: 6000, income: 0, traffic: 0.2, x: -29, z: 56, desc: 'Fenced overflow lot next to your garage. +20% customer visits.' },
  { id: 'west', name: 'Westside Dealership', price: 25000, income: 250, traffic: 0.3, x: -150, z: 50, desc: 'Second dealership across town. +30% visits, +250 coins/day.' },
  { id: 'luxbr', name: 'Luxury Boulevard Branch', price: 80000, income: 900, traffic: 0.4, x: -150, z: -50, desc: 'Premium branch for wealthy buyers. +40% visits, +900 coins/day.' },
  { id: 'mega', name: 'Highway Mega Dealership', price: 220000, income: 2500, traffic: 0.5, x: 50, z: -150, desc: 'Massive flagship store. +50% visits, +2,500 coins/day.' },
];

export function xpOf(d: GameData) { return Math.max(0, d.totalProfit) + d.sold * 150; }
export function levelOf(d: GameData) { return Math.min(20, 1 + Math.floor(Math.sqrt(xpOf(d) / 250))); }
export const levelXp = (lvl: number) => (lvl - 1) * (lvl - 1) * 250;
export const LEVEL_TITLES = ['Rookie', 'Rookie', 'Street Dealer', 'Street Dealer', 'Car Trader', 'Car Trader', 'Showroom Boss', 'Showroom Boss', 'Auto Mogul', 'Auto Mogul', 'Tycoon'];
export const levelTitle = (l: number) => LEVEL_TITLES[Math.min(l, LEVEL_TITLES.length - 1)];

/* ------------------------------------------------------------------ */
/*  GAME STATE                                                         */
/* ------------------------------------------------------------------ */
export interface OwnedCar {
  uid: string; mid: string; color: string; dmg: Dmg; paid: number; invested: number;
  listed: boolean; price: number; x: number; z: number; rot: number; parked: boolean;
}
export interface StockCar { color: string; dmg: Dmg; price: number }
export interface Tx { id: number; day: number; clock: string; kind: 'buy' | 'sell' | 'repair' | 'upgrade' | 'property' | 'trade' | 'income'; text: string; amount: number; profit?: number }
export interface GameData {
  v: number; money: number; name: string; day: number; time: number;
  owned: OwnedCar[]; stock: Record<string, StockCar | null>;
  history: Tx[]; totalProfit: number; sold: number; spentRepairs: number; earned: number;
  up: { showroom: number; parking: number; garage: number; premium: boolean };
  props: string[]; mission: number; txId: number; uid: number; customersServed: number;
}

export function newStock(m: VModel): StockCar {
  const dmg = genDamage(m.dmg);
  const mv = marketValue(m, dmg);
  const price = r10(mv * rr(0.84, 0.95));
  return { color: m.color, dmg, price };
}

export function newGameData(): GameData {
  const stock: Record<string, StockCar | null> = {};
  MODELS.forEach((m) => (stock[m.id] = newStock(m)));
  return {
    v: 1, money: 5000, name: 'Dream Motors', day: 1, time: 9, owned: [], stock, history: [],
    totalProfit: 0, sold: 0, spentRepairs: 0, earned: 0,
    up: { showroom: 1, parking: 1, garage: 1, premium: false },
    props: [], mission: 0, txId: 1, uid: 1, customersServed: 0,
  };
}

const SAVE_KEY = 'dreammotors.save.v1';
export const hasSave = () => !!localStorage.getItem(SAVE_KEY);
export function writeSave(d: GameData) {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(d)); return true; } catch { return false; }
}
export function readSave(): GameData | null {
  try {
    const s = localStorage.getItem(SAVE_KEY);
    if (!s) return null;
    const d = JSON.parse(s) as GameData;
    const base = newGameData();
    for (const m of MODELS) if (d.stock[m.id] === undefined) d.stock[m.id] = base.stock[m.id];
    return { ...base, ...d, up: { ...base.up, ...d.up } };
  } catch { return null; }
}
export function deleteSave() { localStorage.removeItem(SAVE_KEY); }

export const G = createStore<{ d: GameData; rev: number }>({ d: newGameData(), rev: 0 });
export const commit = () => G.set((s) => ({ rev: s.rev + 1 }));

export const clockStr = (t: number) => {
  const h = Math.floor(t) % 24;
  const m = Math.floor((t - Math.floor(t)) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
};

/* ------------------------------------------------------------------ */
/*  CUSTOMERS / NEGOTIATION                                            */
/* ------------------------------------------------------------------ */
export type CustType = 'bargain' | 'fair' | 'rich' | 'vip';
export const CUST_LABEL: Record<CustType, string> = {
  bargain: 'Bargain Hunter', fair: 'Fair Buyer', rich: 'Wealthy Buyer', vip: 'VIP Collector',
};
export const CUST_NAMES = ['Ahmed', 'Sara', 'Liam', 'Priya', 'Carlos', 'Mei', 'Jack', 'Fatima', 'Omar', 'Emma', 'Raj', 'Nina', 'Tom', 'Zoe', 'Hassan', 'Olivia', 'Diego', 'Aisha'];

export function pickType(): CustType {
  const r = Math.random();
  return r < 0.36 ? 'bargain' : r < 0.74 ? 'fair' : r < 0.94 ? 'rich' : 'vip';
}
export function maxPayFor(t: CustType, mv: number, showroomLvl: number) {
  const bonus = 1 + (showroomLvl - 1) * 0.02;
  const f = t === 'bargain' ? rr(0.82, 0.96) : t === 'fair' ? rr(0.95, 1.1) : t === 'rich' ? rr(1.1, 1.35) : rr(1.25, 1.6);
  return Math.round(mv * f * bonus);
}
export function firstOffer(t: CustType, ask: number, maxPay: number) {
  const lim = Math.min(ask, maxPay);
  if (t === 'vip') return Math.round(Math.min(maxPay, ask * rr(1.0, 1.12)));
  const f = t === 'bargain' ? rr(0.78, 0.9) : t === 'fair' ? rr(0.88, 0.96) : rr(0.94, 1.0);
  return Math.round(lim * f);
}
