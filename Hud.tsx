import { useRef, useState } from 'react';
import { game } from '../game/game';
import { fmt, levelOf, levelTitle, levelXp, xpOf, clockStr } from '../game/data';
import { IS_TOUCH } from '../game/uiStore';
import { useHud, useUi, useGame } from './useUi';

export function Toasts() {
  const u = useUi();
  return (
    <div className="pointer-events-none fixed left-1/2 top-16 z-50 flex w-[min(92vw,460px)] -translate-x-1/2 flex-col items-center gap-2">
      {u.toasts.map((t) => (
        <div key={t.id} className={`toast-in w-full rounded-xl border px-4 py-2 text-center text-sm font-bold shadow-xl backdrop-blur ${t.kind === 'good' ? 'border-emerald-300/50 bg-emerald-600/90 text-white' : t.kind === 'bad' ? 'border-rose-300/50 bg-rose-600/90 text-white' : 'border-sky-300/40 bg-slate-800/90 text-white'}`}>
          {t.text}
        </div>
      ))}
    </div>
  );
}

export function Hud() {
  const h = useHud();
  const { d } = useGame();
  const u = useUi();
  const touch = u.settings.touch === 'on' || (u.settings.touch === 'auto' && IS_TOUCH);
  const lvl = levelOf(d), xp = xpOf(d), a = levelXp(lvl), b = levelXp(lvl + 1);
  const pct = Math.min(100, Math.max(0, ((xp - a) / (b - a)) * 100));
  const panelOpen = !!u.panel;
  const night = h.hours < 6 || h.hours >= 19;
  return (
    <div className="pointer-events-none absolute inset-0 z-20 select-none">
      {/* top-left: money & level */}
      <div className="absolute left-2 top-2 flex flex-col gap-1.5 sm:left-4 sm:top-4">
        <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-amber-300/50 bg-slate-900/80 py-1 pl-1 pr-4 shadow-lg backdrop-blur">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-b from-amber-300 to-amber-500 text-lg shadow-inner">🪙</span>
          <span className="text-xl font-black tabular-nums text-white sm:text-2xl">{fmt(d.money)}</span>
        </div>
        <div className="w-44 rounded-xl border border-white/10 bg-slate-900/75 px-3 py-1.5 text-white backdrop-blur sm:w-52">
          <div className="flex justify-between text-xs font-bold"><span className="truncate">{d.name}</span><span className="text-amber-300">Lv {lvl}</span></div>
          <div className="text-[10px] text-slate-300">{levelTitle(lvl)}</div>
          <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-slate-700"><div className="h-full bg-amber-400" style={{ width: pct + '%' }} /></div>
        </div>
        {h.objective && (
          <div className="w-44 rounded-xl border border-sky-300/30 bg-slate-900/75 px-3 py-1.5 text-white backdrop-blur sm:w-56">
            <div className="text-[10px] font-bold uppercase tracking-wider text-sky-300">🎯 Objective</div>
            <div className="text-xs leading-snug">{h.objective}</div>
          </div>
        )}
      </div>

      {/* top-center: location & clock */}
      <div className="absolute left-1/2 top-2 -translate-x-1/2 sm:top-4">
        <div className="flex items-center gap-2 rounded-full border border-white/15 bg-slate-900/75 px-3 py-1 text-xs font-bold text-white backdrop-blur sm:text-sm">
          <span>📍 {h.loc}</span>
          <span className="text-slate-400">|</span>
          <span>{night ? '🌙' : '☀️'} {clockStr(h.hours)} • Day {h.day}</span>
        </div>
      </div>

      {/* top-right: pause & minimap */}
      <div className="absolute right-2 top-2 flex flex-col items-end gap-2 sm:right-4 sm:top-4">
        <button onClick={() => game.togglePause()} className="pointer-events-auto grid h-10 w-10 place-items-center rounded-full border border-white/20 bg-slate-900/80 text-lg text-white shadow-lg backdrop-blur active:scale-95" aria-label="Pause">⏸</button>
        {u.settings.minimap && (
          <canvas ref={(el) => { game.mini = el; }} width={160} height={160} className="h-[110px] w-[110px] rounded-full border-4 border-white/70 bg-slate-800 shadow-xl sm:h-[150px] sm:w-[150px]" />
        )}
        <div className="text-right text-[10px] font-semibold text-white/80 drop-shadow">{h.loc}</div>
      </div>

      {/* prompts */}
      {!panelOpen && (h.prompt || h.carPrompt) && (
        <div className="absolute bottom-28 left-1/2 flex -translate-x-1/2 flex-col items-center gap-1.5 sm:bottom-16">
          {h.prompt && (
            <button onClick={() => game.pressE()} className="pointer-events-auto flex items-center gap-2 rounded-xl border border-white/30 bg-slate-900/85 px-3 py-1.5 text-sm font-bold text-white shadow-xl backdrop-blur active:scale-95">
              <kbd className="rounded-md bg-white px-2 py-0.5 text-sm font-black text-slate-900">E</kbd>{h.prompt}
            </button>
          )}
          {h.carPrompt && !h.driving && (
            <button onClick={() => game.pressF()} className="pointer-events-auto flex items-center gap-2 rounded-xl border border-white/30 bg-slate-900/85 px-3 py-1.5 text-sm font-bold text-white shadow-xl backdrop-blur active:scale-95">
              <kbd className="rounded-md bg-amber-300 px-2 py-0.5 text-sm font-black text-slate-900">F</kbd>{h.carPrompt}
            </button>
          )}
        </div>
      )}

      {/* speedometer */}
      {h.driving && (
        <div className="absolute bottom-4 right-3 flex flex-col items-center rounded-2xl border border-white/20 bg-slate-900/80 px-4 py-2 text-white shadow-xl backdrop-blur sm:bottom-6 sm:right-6">
          <div className="text-4xl font-black tabular-nums leading-none sm:text-5xl">{h.speed}</div>
          <div className="text-[10px] font-bold tracking-widest text-sky-300">KM/H</div>
          <div className="mt-1 text-[10px] text-slate-300">F — exit car</div>
        </div>
      )}

      {/* desktop hint */}
      {!touch && !h.driving && (
        <div className="absolute bottom-3 left-3 rounded-lg bg-black/40 px-3 py-1.5 text-[11px] text-white/85 backdrop-blur">
          <b>WASD</b> move • <b>Shift</b> run • <b>Mouse</b> camera (click to capture) • <b>E</b> interact • <b>F</b> vehicle • <b>Space</b> handbrake • <b>Esc</b> pause
        </div>
      )}
      {!touch && h.driving && (
        <div className="absolute bottom-3 left-3 rounded-lg bg-black/40 px-3 py-1.5 text-[11px] text-white/85 backdrop-blur">
          <b>W/S</b> gas / brake • <b>A/D</b> steer • <b>Space</b> handbrake • <b>F</b> exit car
        </div>
      )}

      <Bubbles />
      <BusOverlay />
      {touch && !panelOpen && <TouchControls />}
      <div className="pointer-events-none absolute inset-0 bg-black transition-opacity duration-500" style={{ opacity: h.fade }} />
    </div>
  );
}

function Bubbles() {
  const h = useHud();
  return (
    <>
      {h.bubbles.map((b) => (
        <button key={b.id} onClick={() => game.openNego(b.id)} style={{ left: b.x, top: b.y }}
          className={`pointer-events-auto absolute max-w-[220px] -translate-x-1/2 -translate-y-full rounded-2xl rounded-bl-sm border px-3 py-1.5 text-left text-xs font-bold shadow-xl ${b.urgent ? 'border-amber-400 bg-white text-slate-900' : 'border-slate-300 bg-white/90 text-slate-700'}`}>
          {b.text}
          {b.urgent && <div className="text-[10px] font-extrabold text-emerald-600">Tap to negotiate</div>}
        </button>
      ))}
    </>
  );
}

function BusOverlay() {
  const h = useHud();
  const b = h.bus;
  if (!b) return null;
  if (b.phase === 'travel') {
    return (
      <div className="absolute inset-x-0 top-24 mx-auto w-[min(90vw,420px)] rounded-2xl border border-sky-300/40 bg-slate-900/80 p-3 text-center text-white shadow-xl backdrop-blur">
        <div className="text-sm font-bold">🚌 Riding to <span className="text-amber-300">{b.dest}</span></div>
        <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-700"><div className="h-full bg-sky-400" style={{ width: b.progress * 100 + '%' }} /></div>
        <div className="mt-1 text-xs text-slate-300">From {b.from} • sit back and enjoy the ride</div>
      </div>
    );
  }
  if (b.phase === 'arrived') {
    return (
      <div className="pointer-events-auto absolute inset-x-0 bottom-28 mx-auto w-[min(90vw,380px)] rounded-2xl border border-emerald-300/50 bg-slate-900/90 p-4 text-center text-white shadow-xl backdrop-blur">
        <div className="text-lg font-black">📍 Arrived at {b.dest}</div>
        <button onClick={() => game.exitBus()} className="mt-2 w-full rounded-xl bg-emerald-500 py-2.5 text-base font-bold shadow active:scale-95">Exit Bus</button>
      </div>
    );
  }
  if (b.phase === 'arriving') return <div className="absolute inset-x-0 top-24 mx-auto w-fit rounded-full bg-slate-900/80 px-4 py-1.5 text-sm font-bold text-white">🚌 Bus arriving…</div>;
  return null;
}

/* ---------------- touch controls ---------------- */
function TouchControls() {
  const h = useHud();
  const base = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const joyId = useRef<number | null>(null);
  const lookId = useRef<number | null>(null);
  const last = useRef({ x: 0, y: 0 });
  const R = 52;

  const upd = (e: React.PointerEvent) => {
    const r = base.current!.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const l = Math.hypot(dx, dy);
    if (l > R) { dx = (dx / l) * R; dy = (dy / l) * R; }
    setKnob({ x: dx, y: dy });
    game.joy.x = dx / R; game.joy.y = -dy / R;
  };
  const release = () => { joyId.current = null; setKnob({ x: 0, y: 0 }); game.joy.x = 0; game.joy.y = 0; };

  const driving = h.driving;
  return (
    <>
      {/* camera area */}
      <div className="pointer-events-auto absolute bottom-0 right-0 top-24 w-[55%] touch-none"
        onPointerDown={(e) => { if (lookId.current === null) { lookId.current = e.pointerId; last.current = { x: e.clientX, y: e.clientY }; (e.target as HTMLElement).setPointerCapture(e.pointerId); } }}
        onPointerMove={(e) => { if (lookId.current === e.pointerId) { game.look((e.clientX - last.current.x) * 1.3, (e.clientY - last.current.y) * 1.3); last.current = { x: e.clientX, y: e.clientY }; } }}
        onPointerUp={(e) => { if (lookId.current === e.pointerId) lookId.current = null; }}
        onPointerCancel={(e) => { if (lookId.current === e.pointerId) lookId.current = null; }} />
      {/* joystick */}
      <div ref={base} className="pointer-events-auto absolute bottom-6 left-5 h-[130px] w-[130px] touch-none rounded-full border-2 border-white/40 bg-white/10 backdrop-blur-sm"
        onPointerDown={(e) => { if (joyId.current === null) { joyId.current = e.pointerId; (e.target as HTMLElement).setPointerCapture(e.pointerId); upd(e); } }}
        onPointerMove={(e) => { if (joyId.current === e.pointerId) upd(e); }}
        onPointerUp={(e) => { if (joyId.current === e.pointerId) release(); }}
        onPointerCancel={(e) => { if (joyId.current === e.pointerId) release(); }}>
        <div className="pointer-events-none absolute left-1/2 top-1/2 h-14 w-14 rounded-full border-2 border-white/80 bg-white/40 shadow-lg" style={{ transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))` }} />
      </div>
      {/* buttons */}
      <div className="pointer-events-none absolute bottom-6 right-4 flex flex-col items-end gap-3">
        {driving && (
          <button className="pointer-events-auto h-14 w-14 touch-none rounded-full border-2 border-white/60 bg-rose-600/80 text-[11px] font-black text-white shadow-lg active:scale-90"
            onPointerDown={() => (game.handbrake = true)} onPointerUp={() => (game.handbrake = false)} onPointerLeave={() => (game.handbrake = false)} onPointerCancel={() => (game.handbrake = false)}>BRAKE</button>
        )}
        <div className="flex items-end gap-3">
          <button onClick={() => game.pressF()}
            className={`pointer-events-auto h-[60px] w-[60px] rounded-full border-2 border-white/70 text-[11px] font-black text-white shadow-lg active:scale-90 ${h.carPrompt || driving ? 'bg-amber-500/90' : 'bg-slate-700/70'}`}>
            {driving ? 'EXIT' : h.carPrompt ? 'DRIVE' : 'ENTER'}
          </button>
          <button onClick={() => game.pressE()}
            className={`pointer-events-auto h-[76px] w-[76px] rounded-full border-2 border-white/80 text-sm font-black text-white shadow-lg active:scale-90 ${h.prompt ? 'bg-emerald-500/95' : 'bg-slate-700/70'}`}>
            {h.prompt ? 'INTERACT' : 'E'}
          </button>
        </div>
      </div>
    </>
  );
}
