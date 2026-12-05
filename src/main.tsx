// Entry point. Registers the service worker, loads the global CSS and draws <App />. In dev builds only,
// /design shows the token gallery instead of the app.
import { StrictMode, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { registerServiceWorker } from './features/pwa/register';
import './styles/index.css';

registerServiceWorker();

// The token gallery exists only in dev builds; the import is removed from production.
const DesignPage = import.meta.env.DEV
  ? lazy(() => import('./features/design/DesignPage').then((m) => ({ default: m.DesignPage })))
  : null;
const showDesign = DesignPage !== null && window.location.pathname === '/design';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');
createRoot(root).render(
  <StrictMode>
    {showDesign && DesignPage ? (
      <Suspense fallback={null}>
        <DesignPage />
      </Suspense>
    ) : (
      <App />
    )}
  </StrictMode>,
);
