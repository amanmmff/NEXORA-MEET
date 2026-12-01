import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ProtectedRoute } from './components/ProtectedRoute';

const HomePage = lazy(() => import('./pages/HomePage'));
const AuthPage = lazy(() => import('./pages/AuthPage'));
const MeetingRoomPage = lazy(() => import('./pages/MeetingRoomPage'));
const AdminDashboardPage = lazy(() => import('./pages/AdminDashboardPage'));

const AboutPage = lazy(() =>
  import('./pages/PublicInfoPages').then((m) => ({ default: m.AboutPage }))
);
const FeaturesPage = lazy(() =>
  import('./pages/PublicInfoPages').then((m) => ({ default: m.FeaturesPage }))
);
const PricingPage = lazy(() =>
  import('./pages/PublicInfoPages').then((m) => ({ default: m.PricingPage }))
);
const ContactPage = lazy(() =>
  import('./pages/PublicInfoPages').then((m) => ({ default: m.ContactPage }))
);
const FaqPage = lazy(() =>
  import('./pages/PublicInfoPages').then((m) => ({ default: m.FaqPage }))
);
const PrivacyPolicyPage = lazy(() =>
  import('./pages/PublicInfoPages').then((m) => ({ default: m.PrivacyPolicyPage }))
);
const TermsPage = lazy(() =>
  import('./pages/PublicInfoPages').then((m) => ({ default: m.TermsPage }))
);

const DashboardOverviewPage = lazy(() =>
  import('./pages/DashboardPages').then((m) => ({ default: m.DashboardOverviewPage }))
);
const NewMeetingPage = lazy(() =>
  import('./pages/DashboardPages').then((m) => ({ default: m.NewMeetingPage }))
);
const JoinMeetingPage = lazy(() =>
  import('./pages/DashboardPages').then((m) => ({ default: m.JoinMeetingPage }))
);
const UpcomingMeetingsPage = lazy(() =>
  import('./pages/DashboardPages').then((m) => ({ default: m.UpcomingMeetingsPage }))
);
const MeetingHistoryPage = lazy(() =>
  import('./pages/DashboardPages').then((m) => ({ default: m.MeetingHistoryPage }))
);
const ContactsPage = lazy(() =>
  import('./pages/DashboardPages').then((m) => ({ default: m.ContactsPage }))
);
const SettingsPage = lazy(() =>
  import('./pages/DashboardPages').then((m) => ({ default: m.SettingsPage }))
);

function PageLoader() {
  return (
    <div className="min-h-screen bg-[#050807] flex items-center justify-center">
      <div className="w-8 h-8 rounded-full border-2 border-[#00D084]/30 border-t-[#00D084] animate-spin" />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <BrowserRouter>
          <Suspense fallback={<PageLoader />}>
            <Routes>
              {/* Public Website */}
              <Route path="/" element={<HomePage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/features" element={<FeaturesPage />} />
              <Route path="/pricing" element={<PricingPage />} />
              <Route path="/contact" element={<ContactPage />} />
              <Route path="/faq" element={<FaqPage />} />
              <Route path="/privacy" element={<PrivacyPolicyPage />} />
              <Route path="/terms" element={<TermsPage />} />

              {/* Auth */}
              <Route path="/auth" element={<AuthPage />} />
              <Route path="/login" element={<Navigate to="/auth" replace />} />
              <Route path="/signup" element={<Navigate to="/auth?mode=signup" replace />} />
              <Route path="/reset-password" element={<Navigate to="/auth?mode=reset" replace />} />

              {/* Protected User Dashboard */}
              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute>
                    <DashboardOverviewPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard/new"
                element={
                  <ProtectedRoute>
                    <NewMeetingPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard/join"
                element={
                  <ProtectedRoute>
                    <JoinMeetingPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard/upcoming"
                element={
                  <ProtectedRoute>
                    <UpcomingMeetingsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard/history"
                element={
                  <ProtectedRoute>
                    <MeetingHistoryPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard/contacts"
                element={
                  <ProtectedRoute>
                    <ContactsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard/settings"
                element={
                  <ProtectedRoute>
                    <SettingsPage />
                  </ProtectedRoute>
                }
              />

              {/* Protected Admin Console */}
              <Route
                path="/admin"
                element={
                  <ProtectedRoute requireAdmin>
                    <AdminDashboardPage />
                  </ProtectedRoute>
                }
              />

              {/* Meeting Room (Registered Users + Guest Invites) */}
              <Route path="/meet/:meetingId" element={<MeetingRoomPage />} />

              {/* Fallback */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </ErrorBoundary>
  );
}
