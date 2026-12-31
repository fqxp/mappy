import { lazy, Suspense, useEffect, useState } from 'react';
import { AboutDialog } from './components/AboutDialog';
import { ExportDialog } from './components/ExportDialog';
import { Header } from './components/Header';
import { ObjectEditor } from './components/ObjectEditor';
import { Panel } from './components/Panel';
import { ProjectsDialog } from './components/ProjectsDialog';
import { Toast } from './components/Toast';
import { useT } from './i18n';
import { useApplyTheme } from './state/theme';

// MapLibre is large; load it separately so the shell shows at once.
const MapView = lazy(() => import('./map/MapView'));

export function App() {
  const { t, lang } = useT();
  const [aboutOpen, setAboutOpen] = useState(false);
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  useApplyTheme();

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  return (
    <div className="app">
      <Header
        onAbout={() => setAboutOpen(true)}
        onProjects={() => setProjectsOpen(true)}
        onExport={() => setExportOpen(true)}
      />
      <main className="map-area" aria-label={t.mapRegion}>
        <Suspense
          fallback={
            <div className="map-status" role="status">
              {t.mapLoading}
            </div>
          }
        >
          <MapView />
        </Suspense>
        <Panel />
        <ObjectEditor />
        <Toast />
      </main>
      {aboutOpen && <AboutDialog onClose={() => setAboutOpen(false)} />}
      {projectsOpen && <ProjectsDialog onClose={() => setProjectsOpen(false)} />}
      {exportOpen && <ExportDialog onClose={() => setExportOpen(false)} />}
    </div>
  );
}
