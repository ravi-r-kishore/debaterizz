import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppShell } from '../features/shell/AppShell';
import { ComingSoonPage, HomePage, NotFoundPage } from '../features/shell/pages';
import type { ShellRole } from '../features/shell/nav';

const queryClient = new QueryClient();

/** Routes only, so tests can wrap them in a MemoryRouter. */
export function AppRoutes({ viewer = 'visitor' }: { viewer?: ShellRole }) {
  return (
    <Routes>
      <Route element={<AppShell viewer={viewer} />}>
        <Route index element={<HomePage />} />
        {['debates', 'topics', 'me', 'queue', 'login'].map((p) => (
          <Route key={p} path={p} element={<ComingSoonPage />} />
        ))}
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </QueryClientProvider>
  );
}
