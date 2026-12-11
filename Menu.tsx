import { game } from '../game/game';
import { hasSave } from '../game/data';
import { U, useUi } from './useUi';
import { Btn, Modal, SettingsPanel, AboutPanel } from './kit';

export function MainMenu() {
  const u = useUi();
  const save = hasSave();
  return (
    <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-gradient-to-b from-black/50 via-black/20 to-black/70 p-4">
      <div className="mb-8 text-center">
        <div className="mb-2 text-sm font-bold uppercase tracking-[0.4em] text-sky-200">3D Car Dealership Tycoon</div>
        <h1 className="bg-gradient-to-b from-white to-amber-300 bg-clip-text text-5xl font-black italic tracking-tight text-transparent drop-shadow-[0_4px_12px_rgba(0,0,0,0.6)] sm:text-7xl">
          DREAM <span className="text-amber-300">MOTORS</span>
        </h1>
        <div className="mt-1 text-lg font-semibold text-white/80">Buy • Repair • Sell • Grow</div>
      </div>
      <div className="flex w-full max-w-xs flex-col gap-3">
        <Btn tone="green" className="py-4 text-lg" onClick={() => (save ? U.set({ sub: 'confirmNew' }) : game.startGame(false))}>▶ New Game</Btn>
        <Btn tone="amber" className="py-3.5 text-lg" disabled={!save} onClick={() => game.startGame(true)}>💾 Continue</Btn>
        <Btn tone="slate" onClick={() => U.set({ sub: 'settings' })}>⚙️ Settings</Btn>
        <Btn tone="slate" onClick={() => U.set({ sub: 'about' })}>ℹ️ About & Controls</Btn>
      </div>
      <p className="mt-6 text-xs text-white/60">Starting balance 5,000 coins • 50 unique vehicles • Day/night cycle • Auto-save</p>
      {u.sub === 'settings' && <SettingsPanel onBack={() => U.set({ sub: null })} />}
      {u.sub === 'about' && <AboutPanel onBack={() => U.set({ sub: null })} />}
      {u.sub === 'confirmNew' && (
        <Modal title="Start a new game?" icon="⚠️" onClose={() => U.set({ sub: null })}>
          <p className="mb-4 text-slate-200">You have a saved game. Starting a new game will overwrite it the next time the game saves.</p>
          <div className="flex gap-3">
            <Btn tone="red" className="flex-1" onClick={() => game.startGame(false)}>Start New</Btn>
            <Btn tone="slate" className="flex-1" onClick={() => U.set({ sub: null })}>Cancel</Btn>
          </div>
        </Modal>
      )}
    </div>
  );
}
