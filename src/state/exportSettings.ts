import { z } from 'zod';
import { create } from 'zustand';
import { safeStorage } from './settings';

/** Export choices, remembered per browser: the next export usually goes to the same printer. */
export const EXPORT_KEY = 'mappy:export';

const schema = z.object({
  width: z.number().positive().catch(180),
  unit: z.enum(['mm', 'in', 'px']).catch('mm'),
  dpi: z.number().int().min(10).max(2400).catch(300),
  customDpi: z.boolean().catch(false),
  allFrames: z.boolean().catch(false),
});

export type ExportSettings = z.infer<typeof schema>;

function load(): ExportSettings {
  try {
    const raw = safeStorage()?.getItem(EXPORT_KEY);
    return schema.parse(raw ? JSON.parse(raw) : {});
  } catch {
    return schema.parse({});
  }
}

type Store = ExportSettings & { set: (patch: Partial<ExportSettings>) => void };

export const useExportSettings = create<Store>()((set, get) => ({
  ...load(),
  set: (patch) => {
    set(patch);
    const { set: _, ...data } = { ...get() };
    try {
      safeStorage()?.setItem(EXPORT_KEY, JSON.stringify(data));
    } catch {
      // Not fatal: the choice just isn't remembered.
    }
  },
}));
