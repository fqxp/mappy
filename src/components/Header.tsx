import { useT } from '../i18n';
import { useSettings } from '../state/settings';
import { useEffectiveTheme } from '../state/theme';
import { ExportIcon, FolderIcon, LogoIcon, MoonIcon, SunIcon } from './icons';
import { MoreMenu } from './MoreMenu';
import { ProjectName } from './ProjectName';

export function Header({
  onAbout,
  onProjects,
  onExport,
}: {
  onAbout: () => void;
  onProjects: () => void;
  onExport: () => void;
}) {
  const { t } = useT();
  const theme = useEffectiveTheme();
  const setTheme = useSettings((s) => s.setTheme);
  const themeLabel = theme === 'dark' ? t.toLight : t.toDark;

  return (
    <header className="header">
      <LogoIcon size={24} className="accent" />
      <span className="wordmark desktop-only">Mappy</span>
      <span className="header-sep desktop-only" aria-hidden="true" />
      <ProjectName />
      <div className="spacer" />
      <button
        type="button"
        className="header-button"
        onClick={onProjects}
        aria-label={t.projects.button}
      >
        <FolderIcon />
        <span className="desktop-only">{t.projects.button}</span>
      </button>
      <button
        type="button"
        className="header-button primary"
        onClick={onExport}
        aria-label={t.exportDialog.button}
      >
        <ExportIcon />
        <span className="desktop-only">{t.exportDialog.button}</span>
      </button>
      <button
        type="button"
        className="icon-button bordered"
        aria-label={themeLabel}
        title={themeLabel}
        onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
      >
        {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
      </button>
      <MoreMenu onAbout={onAbout} />
    </header>
  );
}
