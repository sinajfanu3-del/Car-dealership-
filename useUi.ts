import { useStore } from './store';
import { U, H } from './uiStore';
import { G } from './data';

export { U, H, G };
export const useUi = () => useStore(U);
export const useHud = () => useStore(H);
export const useGame = () => useStore(G);
