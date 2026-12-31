import { z } from 'zod';
import { TARGETS } from './layout';

/** Export choices, kept per project (also before it is saved). */
export const exportSettingsSchema = z.object({
  target: z.enum(TARGETS).catch('presentation'),
  printDpi: z.union([z.literal(300), z.literal(600), z.literal(1200)]).catch(300),
  width: z.number().positive().catch(180),
  unit: z.enum(['mm', 'in', 'px']).catch('mm'),
  dpi: z.number().int().min(10).max(2400).catch(300),
  allFrames: z.boolean().catch(false),
  detail: z.union([z.literal(-1), z.literal(0), z.literal(1), z.literal(2)]).catch(0),
});

export type ExportSettings = z.infer<typeof exportSettingsSchema>;

/** New projects export for the screen (a presentation) until told otherwise. */
export function defaultExportSettings(): ExportSettings {
  return exportSettingsSchema.parse({});
}
