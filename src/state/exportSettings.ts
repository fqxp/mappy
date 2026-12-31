import { z } from 'zod';
import { create } from 'zustand';
import { TARGETS } from '../export/layout';
import { safeStorage } from './settings';

/** Export choices, remembered per browser: the next export usually goes to the same printer. */
export const EXPORT_KEY = 'mappy:export';

const schema = z.object({
  target: z.enum(TARGETS).catch('a4l'),
  printDpi: z.union([z.literal(300), z.literal(600), z.literal(1200)]).catch(300),
  width: z.number().positive().catch(180),
  unit: z.enum(['mm', 'in', 'px']).catch('mm'),
  dpi: z.number().int().min(10).max(2400).catch(300),
  allFrames: z.boolean().catch(false),
  detail: z.union([z.literal(-1), z.literal(0), z.literal(1), z.literal(2)]).catch(0),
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
