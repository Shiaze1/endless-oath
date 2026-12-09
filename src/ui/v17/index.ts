import type { GameEngine } from '../../core/GameEngine';
import type { RpgController } from '../../rpg/controller';
import { ScreenManager, type ScreenDef } from './ScreenManager';
import { inventoryScreen } from './screens/inventory';
import { runesScreen } from './screens/runes';
import { talentsScreen } from './screens/talents';
import { cubeScreen } from './screens/cube';
import { portalsScreen } from './screens/portals';
import { lootScreen } from './screens/loot';
import { statusScreen } from './screens/status';

/** The seven V1.7 interfaces, in the order of the approved art. */
export const SCREENS: readonly ScreenDef[] = [inventoryScreen, runesScreen, talentsScreen, cubeScreen, portalsScreen, lootScreen, statusScreen];

/**
 * Creates the screen host. Deep links: `#tela=inventory` (or runes, talents,
 * cube, portals, loot, status) opens that screen, so screens can be linked
 * and bookmarked.
 */
export function createScreens(engine: GameEngine, rpg: RpgController): ScreenManager {
  const m = new ScreenManager(engine, rpg, SCREENS);
  const fromHash = (): void => {
    const id = /tela=([a-z]+)/.exec(window.location.hash)?.[1];
    if (id && m.has(id)) m.open(id);
  };
  window.addEventListener('hashchange', fromHash);
  fromHash();
  return m;
}
export type { ScreenId } from './ScreenManager';
