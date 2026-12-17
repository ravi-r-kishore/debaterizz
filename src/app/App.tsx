import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppShell, type ShellAccount } from '../features/shell/AppShell';
import { useViewer } from '../features/session/viewer';
import { getSupabase } from '../lib/supabase';
import { ComingSoonPage, NotFoundPage } from '../features/shell/pages';
import type { ShellRole } from '../features/shell/nav';
import { PublicHomePage } from '../features/public/HomePage';
import { lazyPage } from './lazyPage';
import { RequireSignIn } from './RequireSignIn';
import { RequireRole } from './RequireRole';
import { roleStrings } from './roleStrings';
import { MaintenanceGate } from '../features/operator-concerns/MaintenanceGate';

// Every page except the shell, the home page and the error pages loads on first visit (PRD 12.9).
const DashboardPage = lazyPage(
  () => import('../features/dashboard/DashboardPage'),
  'DashboardPage',
);
const BadgesXpPage = lazyPage(() => import('../features/engagement/BadgesXpPage'), 'BadgesXpPage');
const ConcernsPage = lazyPage(() => import('../features/operator-concerns/ConcernsPage'), 'ConcernsPage');
const HiddenPage = lazyPage(() => import('../features/operator-hidden/HiddenPage'), 'HiddenPage');
const OperatorSettingsPage = lazyPage(
  () => import('../features/operator-settings/OperatorSettingsPage'),
  'OperatorSettingsPage',
);
const LegalPage = lazyPage(() => import('../features/operator-legal/LegalPage'), 'LegalPage');
const SeatsPage = lazyPage(() => import('../features/operator-seats/SeatsPage'), 'SeatsPage');
const AccountsPage =lazyPage(() => import('../features/operator-accounts/AccountsPage'), 'AccountsPage');
const DataRequestsPage =lazyPage(() => import('../features/operator-requests/DataRequestsPage'), 'DataRequestsPage');
const BadgesPage =lazyPage(() => import('../features/engagement/pages'), 'BadgesPage');
const LeaderboardPage = lazyPage(() => import('../features/engagement/pages'), 'LeaderboardPage');
const AddChildPage = lazyPage(() => import('../features/add-child/AddChildPage'), 'AddChildPage');
const ParentPage =lazyPage(() => import('../features/parent-dashboard/ParentPage'), 'ParentPage');
const InviteCodePage = lazyPage(() => import('../features/invite-code/InviteCodePage'), 'InviteCodePage');
const MentorQueuePage = lazyPage(() => import('../features/mentor-queue/MentorQueuePage'), 'MentorQueuePage');
const MentorApplyPage = lazyPage(() => import('../features/mentor-apply/MentorApplyPage'), 'MentorApplyPage');
const FeedbackPage =lazyPage(() => import('../features/feedback/FeedbackPage'), 'FeedbackPage');
const ForgotPasswordPage = lazyPage(() => import('../features/auth/pages'), 'ForgotPasswordPage');
const LoginPage = lazyPage(() => import('../features/auth/pages'), 'LoginPage');
const SetPasswordPage = lazyPage(
  () => import('../features/auth/setPasswordPage'),
  'SetPasswordPage',
);
const CouncilReportsPage = lazyPage(() => import('../features/reports/pages'), 'CouncilReportsPage');
const OperatorReportsPage = lazyPage(() => import('../features/reports/pages'), 'OperatorReportsPage');
const AdminGuard = lazyPage(() => import('../features/admin-access/pages'), 'AdminGuard');
const EnrolAuthenticatorPage = lazyPage(
  () => import('../features/admin-access/pages'),
  'EnrolAuthenticatorPage',
);
const VerifyAuthenticatorPage = lazyPage(
  () => import('../features/admin-access/pages'),
  'VerifyAuthenticatorPage',
);
const SignupPage = lazyPage(() => import('../features/auth/pages'), 'SignupPage');
const AboutPage = lazyPage(() => import('../features/public/pages'), 'AboutPage');
const ConductPage = lazyPage(() => import('../features/public/pages'), 'ConductPage');
const ContactPage = lazyPage(() => import('../features/public/pages'), 'ContactPage');
const HelpPage = lazyPage(() => import('../features/public/pages'), 'HelpPage');
const HowItWorksPage = lazyPage(() => import('../features/public/pages'), 'HowItWorksPage');
const PrivacyPage = lazyPage(() => import('../features/public/pages'), 'PrivacyPage');
const TermsPage = lazyPage(() => import('../features/public/pages'), 'TermsPage');
const CouncilDecisionsPage = lazyPage(
  () => import('../features/council/pages'),
  'CouncilDecisionsPage',
);
const CouncilHandbookPage = lazyPage(
  () => import('../features/council/pages'),
  'CouncilHandbookPage',
);
const CouncilTodayPage = lazyPage(() => import('../features/council/pages'), 'CouncilTodayPage');
const CouncilPracticePage = lazyPage(
  () => import('../features/council/pages'),
  'CouncilPracticePage',
);
const CouncilStartPage = lazyPage(() => import('../features/council/pages'), 'CouncilStartPage');
const CouncilSettingsPage = lazyPage(
  () => import('../features/council-settings/SettingsView'),
  'CouncilSettingsPage',
);
const GatedInsightsPage = lazyPage(() => import('./gatedRoutes'), 'GatedInsightsPage');
const GatedQueuePage = lazyPage(() => import('./gatedRoutes'), 'GatedQueuePage');
const OperatorAccessLogPage = lazyPage(
  () => import('../features/operator/pages'),
  'OperatorAccessLogPage',
);
const OperatorKeysPage = lazyPage(() => import('../features/operator/pages'), 'OperatorKeysPage');
const OperatorTodayPage = lazyPage(() => import('../features/operator/pages'), 'OperatorTodayPage');
const BlogPage = lazyPage(() => import('../features/blog/pages'), 'BlogPage');
const BlogPostPage = lazyPage(() => import('../features/blog/pages'), 'BlogPostPage');
const WriteBlogPage = lazyPage(() => import('../features/blog/pages'), 'WriteBlogPage');
const ResourcesPage = lazyPage(() => import('../features/resources/pages'), 'ResourcesPage');
const ShareResourcePage = lazyPage(
  () => import('../features/resources/pages'),
  'ShareResourcePage',
);
const DossierEditPage = lazyPage(() => import('../features/dossier/pages'), 'DossierEditPage');
const MyDossiersPage = lazyPage(() => import('../features/dossier/pages'), 'MyDossiersPage');
const DossierLibraryPage = lazyPage(
  () => import('../features/dossier/readerPages'),
  'DossierLibraryPage',
);
const DossierReadPage = lazyPage(
  () => import('../features/dossier/readerPages'),
  'DossierReadPage',
);
const DebateDetailPage = lazyPage(() => import('../features/debates/pages'), 'DebateDetailPage');
const SchedulePage = lazyPage(() => import('../features/debates/SchedulePage'), 'SchedulePage');
const DebatesPage =lazyPage(() => import('../features/debates/pages'), 'DebatesPage');
const ProposeMotionPage = lazyPage(() => import('../features/topics/pages'), 'ProposeMotionPage');
const TopicPage = lazyPage(() => import('../features/topics/pages'), 'TopicPage');
const MyMotionsPage = lazyPage(() => import('../features/topics/pages'), 'MyMotionsPage');
const TopicsPage = lazyPage(() => import('../features/topics/pages'), 'TopicsPage');

const queryClient = new QueryClient();

/** Routes only, so tests can wrap them in a MemoryRouter. Carries its own query provider. */
export function AppRoutes({
  viewer = 'visitor',
  ready = true,
  account,
}: {
  viewer?: ShellRole;
  /** False until the app knows whether anyone is signed in (so nobody is bounced early). */
  ready?: boolean;
  account?: ShellAccount;
}) {
  return (
    <QueryClientProvider client={queryClient}>
      <Routes>
        <Route element={<AppShell viewer={viewer} account={account} />}>
          <Route index element={<PublicHomePage />} />
          <Route path="about" element={<AboutPage />} />
          <Route path="how-it-works" element={<HowItWorksPage />} />
          <Route path="badges-and-xp" element={<BadgesXpPage />} />
          <Route path="contact" element={<ContactPage />} />
          <Route path="help" element={<HelpPage />} />
          <Route path="terms" element={<TermsPage />} />
          <Route path="privacy" element={<PrivacyPage />} />
          <Route path="code-of-conduct" element={<ConductPage />} />
          <Route path="login" element={<LoginPage />} />
          <Route path="signup" element={<SignupPage />} />
          <Route path="set-password" element={<SetPasswordPage />} />
          <Route path="forgot-password" element={<ForgotPasswordPage />} />
          <Route element={<RequireSignIn viewer={viewer} ready={ready} pending={!!account?.pendingEmail} />}>
          <Route path="me" element={<DashboardPage />} />
          <Route path="me/badges" element={<BadgesPage />} />
          <Route path="leaderboard" element={<LeaderboardPage />} />
          <Route
            element={<RequireRole viewer={viewer} allow={['parent']} message={roleStrings.parent} />}
          >
            <Route path="parent" element={<ParentPage />} />
            <Route path="parent/add-child" element={<AddChildPage />} />
          </Route>
          <Route path="invite" element={<InviteCodePage />} />
          <Route path="mentor/apply" element={<MentorApplyPage />} />
          <Route path="me/feedback" element={<FeedbackPage />} />
          <Route path="blog" element={<BlogPage />} />
          <Route path="blog/write" element={<WriteBlogPage />} />
          <Route path="blog/:id" element={<BlogPostPage />} />
          <Route path="topics" element={<TopicsPage />} />
          <Route path="topics/propose" element={<ProposeMotionPage />} />
          <Route path="topics/mine" element={<MyMotionsPage />} />
          <Route path="topics/:id" element={<TopicPage />} />
          <Route path="resources" element={<ResourcesPage />} />
          <Route path="resources/share" element={<ShareResourcePage />} />
          <Route path="dossiers" element={<DossierLibraryPage />} />
          <Route path="dossiers/:id" element={<DossierReadPage />} />
          <Route path="dossiers/mine" element={<MyDossiersPage />} />
          <Route path="dossiers/:id/edit" element={<DossierEditPage />} />
          <Route path="debates" element={<DebatesPage />} />
          <Route path="debates/:id" element={<DebateDetailPage />} />
          <Route path="enrol-authenticator" element={<EnrolAuthenticatorPage />} />
          <Route path="verify-authenticator" element={<VerifyAuthenticatorPage />} />
          {/* Council areas: other roles see a role message. An admin below aal2 is sent to the authenticator first. */}
          <Route
            element={
              <RequireRole
                viewer={viewer}
                allow={['council', 'operator']}
                message={roleStrings.council}
              />
            }
          >
            <Route path="insights" element={<GatedInsightsPage />} />
            <Route element={<AdminGuard />}>
              <Route path="queue" element={<GatedQueuePage />} />
              <Route path="council" element={<CouncilTodayPage />} />
              <Route path="council/decisions" element={<CouncilDecisionsPage />} />
              <Route path="council/start" element={<CouncilStartPage />} />
              <Route path="council/handbook" element={<CouncilHandbookPage />} />
              <Route path="council/practice" element={<CouncilPracticePage />} />
              <Route path="council/schedule" element={<SchedulePage />} />
              <Route path="council/settings" element={<CouncilSettingsPage />} />
              <Route path="council/reports" element={<CouncilReportsPage />} />
              <Route path="council/codes" element={<ComingSoonPage />} />
            </Route>
          </Route>
          <Route
            element={
              <RequireRole viewer={viewer} allow={['operator']} message={roleStrings.operator} />
            }
          >
            <Route element={<AdminGuard />}>
              <Route path="operator" element={<OperatorTodayPage />} />
              <Route path="operator/keys" element={<OperatorKeysPage />} />
              <Route path="operator/access-log" element={<OperatorAccessLogPage />} />
              <Route path="operator/mentors" element={<MentorQueuePage />} />
              <Route path="operator/requests" element={<DataRequestsPage />} />
              <Route path="operator/accounts" element={<AccountsPage />} />
              <Route path="operator/concerns" element={<ConcernsPage />} />
              <Route path="operator/hidden" element={<HiddenPage />} />
              <Route path="operator/settings" element={<OperatorSettingsPage />} />
              <Route path="operator/legal" element={<LegalPage />} />
              <Route path="operator/seats" element={<SeatsPage />} />
              <Route path="operator/reports" element={<OperatorReportsPage />} />
              <Route path="operator/council" element={<ComingSoonPage />} />
            </Route>
          </Route>
          </Route>
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </QueryClientProvider>
  );
}

export function App() {
  const { role, name, ready, pendingEmail } = useViewer(getSupabase);
  const logOut = () => {
    // Clears this device's session, then reloads the home page as a visitor.
    void getSupabase()
      .auth.signOut()
      .finally(() => window.location.assign('/'));
  };
  return (
    <MaintenanceGate isStaff={role === 'operator'}>
      <BrowserRouter>
        <AppRoutes viewer={role} ready={ready} account={{ name, pendingEmail, onLogOut: logOut }} />
      </BrowserRouter>
    </MaintenanceGate>
  );
}
