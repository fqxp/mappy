import { useEffect, useState } from 'react';
import { AboutDialog } from './components/AboutDialog';
import { Header } from './components/Header';
import { useT } from './i18n';
import { useApplyTheme } from './state/theme';

export function App() {
  const { t, lang } = useT();
  const [aboutOpen, setAboutOpen] = useState(false);
  useApplyTheme();

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  return (
    <div className="app">
      <Header onAbout={() => setAboutOpen(true)} />
      <main className="map-area" aria-label={t.mapRegion}>
        <p className="placeholder muted">{t.mapPlaceholder}</p>
      </main>
      {aboutOpen && <AboutDialog onClose={() => setAboutOpen(false)} />}
    </div>
  );
}
