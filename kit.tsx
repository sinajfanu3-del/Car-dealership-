import type { ReactNode } from 'react';
import { condColor, condLabel, fmt } from '../game/data';
import { useUi } from './useUi';
import { game } from '../game/game';

export function Modal({ title, icon, onClose, children, wide = false, footer }: { title: string; icon?: string; onClose?: () => void; children: ReactNode; wide?: boolean; footer?: ReactNode }) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-2 sm:p-4 bg-black/55 backdrop-blur-[2px]" onPointerDown={(e) => e.stopPropagation()}>
      <div className={`relative flex max-h-[94vh] w-full ${wide ? 'max-w-5xl' : 'max-w-xl'} flex-col overflow-hidden rounded-2xl border border-white/15 bg-slate-900/95 text-slate-100 shadow-2xl`}>
        <div className="flex items-center gap-3 border-b border-white/10 bg-gradient-to-r from-sky-700/60 to-indigo-800/50 px-4 py-3">
          {icon && <span className="text-2xl">{icon}</span>}
          <h2 className="flex-1 text-lg font-extrabold tracking-wide sm:text-xl">{title}</h2>
          {onClose && (
            <button onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full bg-red-500 text-lg font-bold text-white shadow hover:bg-red-400 active:scale-95" aria-label="Close">✕</button>
          )}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">{children}</div>
        {footer && <div className="border-t border-white/10 bg-slate-950/60 p-3">{footer}</div>}
      </div>
    </div>
  );
}

type Tone = 'green' | 'blue' | 'red' | 'amber' | 'slate' | 'purple';
const TONES: Record<Tone, string> = {
  green: 'bg-emerald-500 hover:bg-emerald-400 text-white shadow-emerald-900/40',
  blue: 'bg-sky-500 hover:bg-sky-400 text-white shadow-sky-900/40',
  red: 'bg-rose-500 hover:bg-rose-400 text-white shadow-rose-900/40',
  amber: 'bg-amber-400 hover:bg-amber-300 text-slate-900 shadow-amber-900/40',
  slate: 'bg-slate-600 hover:bg-slate-500 text-white shadow-black/30',
  purple: 'bg-violet-500 hover:bg-violet-400 text-white shadow-violet-900/40',
};
export function Btn({ children, onClick, tone = 'blue', disabled, className = '', small }: { children: ReactNode; onClick?: () => void; tone?: Tone; disabled?: boolean; className?: string; small?: boolean }) {
  return (
    <button
      disabled={disabled}
      onClick={onClick}
      className={`rounded-xl font-bold shadow-md transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100 ${small ? 'px-3 py-1.5 text-xs sm:text-sm' : 'px-4 py-2.5 text-sm sm:text-base'} ${TONES[tone]} ${className}`}
    >
      {children}
    </button>
  );
}

export const Coin = ({ n, className = '' }: { n: number; className?: string }) => (
  <span className={`whitespace-nowrap font-bold tabular-nums ${className}`}>🪙 {fmt(n)}</span>
);

export function CondBar({ c }: { c: number }) {
  return (
    <div>
      <div className="mb-0.5 flex justify-between text-xs">
        <span className="text-slate-300">Condition</span>
        <span className="font-bold" style={{ color: condColor(c) }}>{c}% • {condLabel(c)}</span>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-slate-700">
        <div className="h-full rounded-full transition-all" style={{ width: `${c}%`, background: condColor(c) }} />
      </div>
    </div>
  );
}

export function Stat({ label, value, sub, tone = '' }: { label: string; value: ReactNode; sub?: string; tone?: string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-slate-800/70 p-3">
      <div className="text-[11px] uppercase tracking-wider text-slate-400">{label}</div>
      <div className={`mt-0.5 text-lg font-extrabold sm:text-xl ${tone}`}>{value}</div>
      {sub && <div className="text-xs text-slate-400">{sub}</div>}
    </div>
  );
}

export function SettingsPanel({ onBack }: { onBack: () => void }) {
  const u = useUi();
  const s = u.settings;
  const Row = ({ label, children }: { label: string; children: ReactNode }) => (
    <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-800/70 p-3">
      <span className="font-semibold">{label}</span>
      {children}
    </div>
  );
  const seg = <T extends string>(val: T, opts: [T, string][], set: (v: T) => void) => (
    <div className="flex overflow-hidden rounded-lg border border-white/15">
      {opts.map(([v, l]) => (
        <button key={v} onClick={() => set(v)} className={`px-3 py-1.5 text-sm font-bold ${val === v ? 'bg-sky-500 text-white' : 'bg-slate-700 text-slate-200 hover:bg-slate-600'}`}>{l}</button>
      ))}
    </div>
  );
  return (
    <Modal title="Settings" icon="⚙️" onClose={onBack}>
      <div className="space-y-3">
        <Row label="Graphics quality">{seg(s.quality, [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']], (v) => game.setSettings({ quality: v }))}</Row>
        <Row label="Camera sensitivity">
          <input type="range" min={0.4} max={2.5} step={0.1} value={s.sens} onChange={(e) => game.setSettings({ sens: +e.target.value })} className="w-40 accent-sky-400" />
        </Row>
        <Row label="Touch controls">{seg(s.touch, [['auto', 'Auto'], ['on', 'On'], ['off', 'Off']], (v) => game.setSettings({ touch: v }))}</Row>
        <Row label="Mini-map">{seg(s.minimap ? 'on' : 'off', [['on', 'Show'], ['off', 'Hide']], (v) => game.setSettings({ minimap: v === 'on' }))}</Row>
        <p className="text-xs text-slate-400">Tip: on older phones choose <b>Low</b> quality for the smoothest frame rate. Settings are saved automatically.</p>
        <Btn onClick={onBack} tone="blue" className="w-full">Back</Btn>
      </div>
    </Modal>
  );
}

export function AboutPanel({ onBack }: { onBack: () => void }) {
  return (
    <Modal title="About & How to Play" icon="🚗" onClose={onBack}>
      <div className="space-y-3 text-sm leading-relaxed text-slate-200">
        <p><b>Dream Motors – 3D Car Dealership Tycoon.</b> Start with 5,000 coins and one small showroom. Buy cars cheap, repair them, list them on your office computer and haggle with customers to make a profit.</p>
        <div className="rounded-xl bg-slate-800/70 p-3">
          <div className="mb-1 font-bold text-amber-300">The loop</div>
          <ol className="list-decimal space-y-1 pl-5">
            <li>Take the 🚌 bus (or walk) to the <b>Used Car Market</b>, walk up to a car and press <b>E</b> to buy it.</li>
            <li>Drive it to the <b>Repair Garage</b> behind your showroom and use the terminal to clean / repair it.</li>
            <li>Park in the <b>showroom lot</b>, get out, and use the <b>office computer</b> to set a selling price.</li>
            <li>Customers walk in, inspect cars and make offers. Accept, counter or reject!</li>
            <li>Reinvest in upgrades, properties and the Premium License for luxury cars.</li>
          </ol>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="rounded-xl bg-slate-800/70 p-3"><div className="mb-1 font-bold text-sky-300">🖥 PC controls</div>
            WASD – move • Shift – run • Mouse – camera (click the game to capture) • <b>E</b> – interact • <b>F</b> – enter / exit vehicle • Space – handbrake • Esc – pause
          </div>
          <div className="rounded-xl bg-slate-800/70 p-3"><div className="mb-1 font-bold text-sky-300">📱 Android / touch</div>
            Left joystick – move / steer & throttle • Drag right side – camera • Buttons: Interact, Enter / Exit (Drive), Handbrake. Tap customer speech bubbles to talk.
          </div>
        </div>
        <p className="text-xs text-slate-400">Progress auto-saves to your browser (localStorage). Use “Continue” on the main menu to resume.</p>
      </div>
    </Modal>
  );
}
