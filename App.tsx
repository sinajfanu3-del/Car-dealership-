import { useEffect, useRef } from 'react';
import { game } from './game/game';
import { useUi } from './ui/useUi';
import { MainMenu } from './ui/Menu';
import { Hud, Toasts } from './ui/Hud';
import { Panels } from './ui/Panels';

export default function App() {
  const ref = useRef<HTMLCanvasElement>(null);
  const u = useUi();
  useEffect(() => {
    if (ref.current) game.init(ref.current, null);
  }, []);
  return (
    <div className="fixed inset-0 overflow-hidden bg-sky-300 font-sans text-white">
      <canvas ref={ref} className="absolute inset-0 h-full w-full touch-none outline-none" />
      {u.screen === 'menu' ? <MainMenu /> : <Hud />}
      <Panels />
      <Toasts />
    </div>
  );
}
