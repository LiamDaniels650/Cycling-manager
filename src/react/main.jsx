// Point d'entrée : branche l'ancienne interface sur React, charge la sauvegarde, affiche l'application.
import { createRoot } from 'react-dom/client';
import { installBridge, refresh } from './bridge.js';
import { App } from './App.jsx';
import { ErrorBoundary } from './ErrorBoundary.jsx';

installBridge();
errInstall(); // erreurs de la page notées et proposées au signalement (src/ui/09-errors.js)
const root = createRoot(document.getElementById('root'));
askPersist();
initSlot();
load();
root.render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
loadAsync().then(ok => {
  if (ok) refresh();
});
