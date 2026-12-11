import { useStore } from '../game/store';
import { U, H } from '../game/uiStore';
import { G } from '../game/data';

export { U, H, G };
export const useUi = () => useStore(U);
export const useHud = () => useStore(H);
export const useGame = () => useStore(G);
