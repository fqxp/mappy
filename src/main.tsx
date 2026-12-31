import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { resolveLang } from './i18n';
import { loadOutlines } from './objects/outlines';
import { loadWorking, startAutosave } from './state/persistence';
import { useProject } from './state/project';
import { useSettings } from './state/settings';
import './styles.css';

// Continue where the user left off: the working project survives reloads.
const working = loadWorking();
if (working) useProject.getState().replaceProject(working);
startAutosave();
void loadOutlines(resolveLang(useSettings.getState().lang));

const root = document.getElementById('root');
if (!root) throw new Error('#root missing');

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
