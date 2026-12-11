import { MODELS, type Shop } from './data';

export const ROADS = [-100, 0, 100];
export const ROAD_W = 14;

export interface Rect { x0: number; x1: number; z0: number; z1: number }
export const inRect = (r: Rect, x: number, z: number) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;

/* player's showroom */
export const SHOWROOM: Rect = { x0: -75, x1: -49, z0: 16, z1: 30 };
export const COMPUTER = { x: -53.5, z: 28.6, stand: { x: -53.5, z: 26.3 } };
export const SPAWN = { x: -62, z: 11.5 };

/* parking lot */
export const LOT_RECT: Rect = { x0: -46.5, x1: -16.5, z0: 15.5, z1: 31.5 };
export function lotSlot(i: number) {
  const g = Math.floor(i / 4);
  const row = g % 2;
  const col = (g >= 2 ? 4 : 0) + (i % 4);
  return { x: -44.2 + col * 3.6, z: 20 + row * 7.5, rot: Math.PI };
}

/* garage */
export const GARAGE: Rect = { x0: -75, x1: -49, z0: 44, z1: 60 };
export const GARAGE_ZONE: Rect = { x0: -77, x1: -47, z0: 41, z1: 62 };
export const TERMINAL = { x: -62, z: 46.8 };

/* bus stops */
export interface BusStop {
  id: string; name: string; axis: 'x' | 'z'; c: number; side: 1 | -1; along: number;
  x: number; z: number; // shelter position
  lane: { x: number; z: number }; dir: { x: number; z: number }; heading: number;
}
function stop(id: string, name: string, axis: 'x' | 'z', c: number, side: 1 | -1, along: number): BusStop {
  let x: number, z: number, lx: number, lz: number, dx: number, dz: number;
  if (axis === 'x') {
    x = along; z = c + side * 8.8; lx = along; lz = c + side * 3.3; dx = side; dz = 0;
  } else {
    x = c + side * 8.8; z = along; lx = c + side * 3.3; lz = along; dx = 0; dz = -side;
  }
  return { id, name, axis, c, side, along, x, z, lane: { x: lx, z: lz }, dir: { x: dx, z: dz }, heading: Math.atan2(dx, dz) };
}
export const BUS_STOPS: BusStop[] = [
  stop('main', 'Main Showroom', 'x', 0, 1, -80),
  stop('used', 'Used Car Market', 'x', 0, 1, 40),
  stop('lux', 'Luxury Car Street', 'x', 0, -1, -40),
  stop('newc', 'New Car Dealerships', 'x', 0, -1, 60),
  stop('garage', 'Repair Garage', 'z', -100, 1, 52),
  stop('city', 'City Centre', 'z', 100, 1, 30),
  stop('west', 'West Residential', 'z', -100, -1, -40),
  stop('north', 'North Hills', 'x', -100, 1, 40),
];

/* where each vehicle model is displayed */
export const STOCK_POS: Record<string, { x: number; z: number; rot: number }> = {};
(() => {
  const by: Record<Shop, string[]> = { used: [], prestige: [], elite: [], auto: [], zone: [], speed: [] };
  MODELS.forEach((m) => by[m.shop].push(m.id));
  const cols = [24, 41, 58, 75], rows = [24, 38, 52, 66];
  by.used.forEach((id, i) => (STOCK_POS[id] = { x: cols[i % 4], z: rows[Math.floor(i / 4)], rot: Math.PI }));
  by.prestige.forEach((id, i) => (STOCK_POS[id] = { x: -80 + i * 6, z: -64, rot: (i % 2 ? -0.3 : 0.3) }));
  by.elite.forEach((id, i) => (STOCK_POS[id] = { x: -44 + i * 6, z: -64, rot: (i % 2 ? 0.3 : -0.3) }));
  const cx: Record<string, number> = { auto: 26, zone: 52, speed: 78 };
  (['auto', 'zone', 'speed'] as const).forEach((s) =>
    by[s].forEach((id, i) => {
      const col = i % 4, row = Math.floor(i / 4);
      STOCK_POS[id] = { x: cx[s] - 8.4 + col * 5.6, z: row ? -45 : -63, rot: 0 };
    }),
  );
})();

export interface Zone { name: string; r: Rect }
export const ZONES: Zone[] = [
  { name: 'Repair Garage', r: { x0: -78, x1: -46, z0: 40, z1: 62 } },
  { name: 'Dream Motors Parking', r: { x0: -47, x1: -15, z0: 14, z1: 33 } },
  { name: 'Dream Motors Showroom', r: { x0: -77, x1: -47, z0: 8, z1: 34 } },
  { name: 'Used Car Market', r: { x0: 8, x1: 92, z0: 8, z1: 92 } },
  { name: 'Luxury Car Street', r: { x0: -92, x1: -8, z0: -92, z1: -8 } },
  { name: 'New Car Dealerships', r: { x0: 8, x1: 92, z0: -92, z1: -8 } },
  { name: 'City Centre', r: { x0: 105, x1: 195, z0: -95, z1: 95 } },
  { name: 'Westside', r: { x0: -195, x1: -105, z0: -95, z1: 95 } },
  { name: 'Dream Town Residential', r: { x0: -195, x1: 195, z0: 105, z1: 195 } },
  { name: 'North Hills', r: { x0: -195, x1: 195, z0: -195, z1: -105 } },
];

/* areas where trees must not be planted */
export const KEEP_CLEAR: Rect[] = [
  { x0: -92, x1: -8, z0: 6, z1: 36 },
  { x0: -80, x1: -10, z0: 30, z1: 90 },
  { x0: 8, x1: 92, z0: 6, z1: 92 },
  { x0: -92, x1: -8, z0: -92, z1: -5 },
  { x0: 8, x1: 92, z0: -92, z1: -5 },
];
