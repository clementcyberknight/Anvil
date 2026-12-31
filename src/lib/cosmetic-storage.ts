import {
  registerCosmeticStore,
  type CosmeticKvStore,
} from '@/game/cosmetic-skins';
import { sessionStorage } from '@/lib/storage';

let registered = false;

export const cosmeticMmkvStore: CosmeticKvStore = {
  getString(key: string): string | undefined {
    return sessionStorage.getString(key);
  },
  set(key: string, value: string): void {
    sessionStorage.set(key, value);
  },
};

export function ensureCosmeticStorageRegistered(): void {
  if (!registered) {
    registerCosmeticStore(cosmeticMmkvStore);
    registered = true;
  }
}
