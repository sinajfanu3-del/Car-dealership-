import { createStore } from './store';
import type { CustType } from './data';

export type Panel =
  | null
  | { type: 'computer'; tab?: string }
  | { type: 'market'; mid: string }
  | { type: 'bus'; stopId: string }
  | { type: 'garage' }
  | { type: 'nego'; cid: number }
  | { type: 'pause' };

export interface Toast { id: number; text: string; kind: 'good' | 'bad' | 'info' }
export interface Settings { quality: 'low' | 'medium' | 'high'; sens: number; touch: 'auto' | 'on' | 'off'; minimap: boolean }

const isCoarse =
  typeof window !== 'undefined' &&
  !!(window.matchMedia?.('(pointer:coarse)').matches || (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0 && !window.matchMedia?.('(pointer:fine)').matches));
export const IS_TOUCH = isCoarse;

function loadSettings(): Settings {
  const def: Settings = { quality: isCoarse ? 'low' : 'high', sens: 1, touch: 'auto', minimap: true };
  try {
    const s = localStorage.getItem('dreammotors.settings');
    if (s) return { ...def, ...JSON.parse(s) };
  } catch { /* ignore */ }
  return def;
}
export const saveSettings = (s: Settings) => { try { localStorage.setItem('dreammotors.settings', JSON.stringify(s)); } catch { /* ignore */ } };

export const U = createStore({
  panel: null as Panel,
  screen: 'menu' as 'menu' | 'game',
  sub: null as null | 'settings' | 'about' | 'confirmNew',
  toasts: [] as Toast[],
  settings: loadSettings(),
});

export interface CustView {
  id: number; name: string; type: CustType; state: string; carUid: string; carName: string;
  ask: number; offer: number; msg: string; patience: number; mv: number; invested: number; color: string;
}
export interface Bubble { id: number; x: number; y: number; text: string; urgent: boolean }
export interface BusUI { phase: string; dest: string; progress: number; from: string }

export const H = createStore({
  speed: 0,
  loc: 'Dream Town',
  prompt: null as null | string,
  carPrompt: null as null | string,
  driving: false,
  objective: '',
  hours: 9,
  day: 1,
  bubbles: [] as Bubble[],
  customers: [] as CustView[],
  bus: null as null | BusUI,
  fade: 0,
  inCar: false,
  tut: true,
});
