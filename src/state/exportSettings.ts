import type { ExportSettings } from '../export/settings';
import { useProject } from './project';

export type { ExportSettings } from '../export/settings';

type WithSet = ExportSettings & { set: (patch: Partial<ExportSettings>) => void };

/** The current project's export choices. */
export function useExportSettings(): WithSet {
  const settings = useProject((s) => s.exportSettings);
  return { ...settings, set: useProject.getState().setExportSettings };
}

useExportSettings.getState = (): ExportSettings => useProject.getState().exportSettings;
