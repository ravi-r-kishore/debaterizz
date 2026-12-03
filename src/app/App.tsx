import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppShell } from '../features/shell/AppShell';
import { ComingSoonPage, NotFoundPage } from '../features/shell/pages';
import type { ShellRole } from '../features/shell/nav';
import { DashboardPage } from '../features/dashboard/DashboardPage';
import { FeedbackPage } from '../features/feedback/FeedbackPage';
import { ForgotPasswordPage, LoginPage, SignupPage } from '../features/auth/pages';
import {
  AboutPage,
  ConductPage,
  ContactPage,
  HelpPage,
  HowItWorksPage,
  PrivacyPage,
  PublicHomePage,
  TermsPage,
} from '../features/public/pages';

import { CouncilDecisionsPage, CouncilGate, CouncilHandbookPage, CouncilTodayPage, CouncilPracticePage, CouncilStartPage } from '../features/council/pages';
import { CouncilSettingsPage } from '../features/council-settings/SettingsView';
import { InsightsPage } from '../features/insights/InsightsView';
import { OperatorAccessLogPage, OperatorKeysPage, OperatorTodayPage } from '../features/operator/pages';
import { QueuePage } from '../features/review/QueuePage';
import { BlogPage, BlogPostPage, WriteBlogPage } from '../features/blog/pages';
import { ResourcesPage, ShareResourcePage } from '../features/resources/pages';
import { DossierEditPage, MyDossiersPage } from '../features/dossier/pages';
import { DossierLibraryPage, DossierReadPage } from '../features/dossier/readerPages';
import { DebateDetailPage, DebatesPage } from '../features/debates/pages';
import { ProposeMotionPage, TopicPage, TopicsPage } from '../features/topics/pages';

const queryClient = new QueryClient();

/** Routes only, so tests can wrap them in a MemoryRouter. Carries its own query provider. */
export function AppRoutes({ viewer = 'visitor' }: { viewer?: ShellRole }) {
  return (
    <QueryClientProvider client={queryClient}>
      <Routes>
        <Route element={<AppShell viewer={viewer} />}>
          <Route index element={<PublicHomePage />} />
          <Route path="about" element={<AboutPage />} />
          <Route path="how-it-works" element={<HowItWorksPage />} />
          <Route path="contact" element={<ContactPage />} />
          <Route path="help" element={<HelpPage />} />
          <Route path="terms" element={<TermsPage />} />
          <Route path="privacy" element={<PrivacyPage />} />
          <Route path="code-of-conduct" element={<ConductPage />} />
          <Route path="login" element={<LoginPage />} />
          <Route path="signup" element={<SignupPage />} />
          <Route path="forgot-password" element={<ForgotPasswordPage />} />
          <Route path="me" element={<DashboardPage />} />
          <Route path="me/feedback" element={<FeedbackPage />} />
          <Route path="blog" element={<BlogPage />} />
          <Route path="blog/write" element={<WriteBlogPage />} />
          <Route path="blog/:id" element={<BlogPostPage />} />
          <Route path="topics" element={<TopicsPage />} />
          <Route path="topics/propose" element={<ProposeMotionPage />} />
          <Route path="topics/:id" element={<TopicPage />} />
          <Route path="resources" element={<ResourcesPage />} />
          <Route path="resources/share" element={<ShareResourcePage />} />
          <Route path="dossiers" element={<DossierLibraryPage />} />
          <Route path="dossiers/:id" element={<DossierReadPage />} />
          <Route path="dossiers/mine" element={<MyDossiersPage />} />
          <Route path="dossiers/:id/edit" element={<DossierEditPage />} />
          <Route path="queue" element={<CouncilGate>{(canAct) => <QueuePage readOnly={!canAct} />}</CouncilGate>} />
          <Route path="council" element={<CouncilTodayPage />} />
          <Route path="council/decisions" element={<CouncilDecisionsPage />} />
          <Route path="council/start" element={<CouncilStartPage />} />
          <Route path="council/handbook" element={<CouncilHandbookPage />} />
          <Route path="council/practice" element={<CouncilPracticePage />} />
          <Route path="debates" element={<DebatesPage />} />
          <Route path="debates/:id" element={<DebateDetailPage />} />
          <Route path="council/settings" element={<CouncilSettingsPage />} />
          <Route path="insights" element={<CouncilGate>{() => <InsightsPage />}</CouncilGate>} />
          <Route path="operator" element={<OperatorTodayPage />} />
          <Route path="operator/keys" element={<OperatorKeysPage />} />
          <Route path="operator/access-log" element={<OperatorAccessLogPage />} />
          {[
            'council/reports',
            'council/codes',
            'operator/accounts',
            'operator/concerns',
            'operator/hidden',
            'operator/requests',
            'operator/mentors',
            'operator/reports',
            'operator/council',
          ].map((p) => (
            <Route key={p} path={p} element={<ComingSoonPage />} />
          ))}
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </QueryClientProvider>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}
