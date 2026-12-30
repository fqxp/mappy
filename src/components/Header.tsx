import { useT } from '../i18n';
import { useSettings } from '../state/settings';
import { useEffectiveTheme } from '../state/theme';
import { LogoIcon, MoonIcon, SunIcon } from './icons';
import { MoreMenu } from './MoreMenu';

export function Header({ onAbout }: { onAbout: () => void }) {
  const { t } = useT();
  const theme = useEffectiveTheme();
  const setTheme = useSettings((s) => s.setTheme);
  const themeLabel = theme === 'dark' ? t.toLight : t.toDark;

  return (
    <header className="header">
      <LogoIcon size={24} className="accent" />
      <span className="wordmark">Mappy</span>
      <div className="spacer" />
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
