import {
  isWheelOfFateKey,
  STARTING_FATE_STORAGE_KEY,
  type WheelOfFateKey,
} from '@/game/wheel-of-fate';
import { sessionStorage } from '@/lib/storage';

export function saveStartingFateKey(key: WheelOfFateKey): void {
  sessionStorage.set(STARTING_FATE_STORAGE_KEY, key);
}

export function loadStartingFateKey(): WheelOfFateKey | null {
  const raw = sessionStorage.getString(STARTING_FATE_STORAGE_KEY);

  if (raw !== undefined && isWheelOfFateKey(raw)) {
    return raw;
  }

  return null;
}

/** Called once the server acknowledges TOWN_STARTED, so reconnects never re-send the fate. */
export function clearStartingFateKey(): void {
  sessionStorage.remove(STARTING_FATE_STORAGE_KEY);
}
