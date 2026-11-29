import { INITIAL_SETTINGS } from '@/src/data/mockData';
import { StationSettings } from '@/src/types/aerologi';
import { activityService } from './activityService';
import { pibalService } from './pibalService';
import { rasonService } from './rasonService';
import { readStorage, STORAGE_KEYS, writeStorage } from './storageKeys';
import { userService } from './userService';

export const settingsService = {
  async get(): Promise<StationSettings> {
    return readStorage<StationSettings>(
      STORAGE_KEYS.SETTINGS,
      () => INITIAL_SETTINGS
    );
  },

  async save(settings: StationSettings): Promise<StationSettings> {
    writeStorage(STORAGE_KEYS.SETTINGS, settings);
    return settings;
  },

  async resetAllDemoData(): Promise<void> {
    await Promise.all([
      rasonService.resetDemo(),
      pibalService.resetDemo(),
      userService.resetDemo(),
      activityService.clearAll(),
    ]);
    writeStorage(STORAGE_KEYS.SETTINGS, INITIAL_SETTINGS);
    localStorage.removeItem(STORAGE_KEYS.MINING);
  },
};
