import { lazy, Suspense } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, Navigate, useLocation } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { LanguageProvider } from "@/contexts/LanguageContext";
const AzaBotWidget = lazy(() => import("@/components/AzaBot/AzaBotWidget"));
const Index = lazy(() => import("./pages/Index.tsx"));
const SignupPage = lazy(() => import("./pages/SignupPage.tsx"));
const AuthLoginPage = lazy(() => import("./pages/auth/AuthLoginPage.tsx"));
const CheckEmailPage = lazy(() => import("./pages/auth/CheckEmailPage.tsx"));
const MfaPage = lazy(() => import("./pages/auth/MfaPage"));
const VerifyPage = lazy(() => import("./pages/auth/VerifyPage.tsx"));
const SuccessPage = lazy(() => import("./pages/auth/SuccessPage.tsx"));
const OAuthConsentPage = lazy(() => import("./pages/auth/OAuthConsentPage.tsx"));
const SettingsPage = lazy(() => import("./pages/auth/SettingsPage.tsx"));
const ProfileLayout = lazy(() => import("./pages/profile/ProfileLayout"));
const ProfileOverview = lazy(() => import("./pages/profile/ProfilePages").then(m => ({ default: m.ProfileOverview })));
const PersonalDetails = lazy(() => import("./pages/profile/ProfilePages").then(m => ({ default: m.PersonalDetails })));
const Security = lazy(() => import("./pages/profile/ProfilePages").then(m => ({ default: m.Security })));
const AuthMethods = lazy(() => import("./pages/profile/ProfilePages").then(m => ({ default: m.AuthMethods })));
const Sessions = lazy(() => import("./pages/profile/ProfilePages").then(m => ({ default: m.Sessions })));
const ActivityLog = lazy(() => import("./pages/profile/ProfilePages").then(m => ({ default: m.ActivityLog })));
const Preferences = lazy(() => import("./pages/profile/ProfilePages").then(m => ({ default: m.Preferences })));
const Privacy = lazy(() => import("./pages/profile/ProfilePages").then(m => ({ default: m.Privacy })));
const AccountSettings = lazy(() => import("./pages/profile/ProfilePages").then(m => ({ default: m.AccountSettings })));
const ForgotPasswordPage = lazy(() => import("./pages/auth/ForgotPasswordPage.tsx"));
const ResetPasswordPage = lazy(() => import("./pages/auth/ResetPasswordPage.tsx"));
const DashboardPage = lazy(() => import("./pages/DashboardPage.tsx"));
const AdminLayout = lazy(() => import("./pages/admin/AdminLayout.tsx"));
const OperationsPage = lazy(() => import("./pages/admin/OperationsPage"));
const AdminOverviewPage = lazy(() => import("./pages/admin/AdminOverviewPage.tsx"));
const AuthAdminPage = lazy(() => import("./pages/admin/AuthAdminPage.tsx"));
const AuthHealthPage = lazy(() => import("./pages/admin/AuthHealthPage.tsx"));
const WebhooksAdminPage = lazy(() => import("./pages/admin/WebhooksAdminPage.tsx"));
const AppsAdminPage = lazy(() => import("./pages/admin/AppsAdminPage.tsx"));
const IntegrationGuidePage = lazy(() => import("./pages/admin/IntegrationGuidePage.tsx"));
const AuditAdminPage = lazy(() => import("./pages/admin/AuditAdminPage.tsx"));
const ApiGatewayPage = lazy(() => import("./pages/admin/ApiGatewayPage.tsx"));
const DatabasePage = lazy(() => import("./pages/admin/DatabasePage.tsx"));
const TokensAdminPage = lazy(() => import("./pages/admin/TokensAdminPage.tsx"));
const UsersAdminPage = lazy(() => import("./pages/admin/UsersAdminPage.tsx"));
const PortalRefreshPage = lazy(() => import("./pages/portal/RefreshPage.tsx"));
const NotFound = lazy(() => import("./pages/NotFound.tsx"));

const queryClient = new QueryClient();

const LegacyLogin = () => {
  const location = useLocation();
  return <Navigate replace to={{ pathname: "/auth/login", search: location.search, hash: location.hash }} />;
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <ThemeProvider>
      <LanguageProvider>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <BrowserRouter>
            <Suspense fallback={<main className="min-h-screen grid place-items-center" role="status">AZ-Auth · جاري التحميل…</main>}>
            <Routes>
              <Route path="/" element={<Index />} />
              <Route path="/login" element={<LegacyLogin />} />
              <Route path="/signup/:type" element={<SignupPage />} />
              <Route path="/auth/login" element={<AuthLoginPage />} />
              <Route path="/auth/check-email" element={<CheckEmailPage />} />
              <Route path="/auth/verify" element={<VerifyPage />} />
              <Route path="/auth/mfa" element={<MfaPage />} />
              <Route path="/auth/success" element={<SuccessPage />} />
              <Route path="/oauth/consent" element={<OAuthConsentPage />} />
              <Route path="/auth/settings" element={<SettingsPage />} />
              <Route path="/auth/security" element={<Navigate to="/profile/security" replace />} />
              <Route path="/auth/sessions" element={<Navigate to="/profile/sessions" replace />} />
              <Route path="/profile" element={<ProfileLayout />}>
                <Route index element={<ProfileOverview />} />
                <Route path="details" element={<PersonalDetails />} />
                <Route path="security" element={<Security />} />
                <Route path="auth-methods" element={<AuthMethods />} />
                <Route path="sessions" element={<Sessions />} />
                <Route path="activity-log" element={<ActivityLog />} />
                <Route path="preferences" element={<Preferences />} />
                <Route path="privacy" element={<Privacy />} />
                <Route path="settings" element={<AccountSettings />} />
              </Route>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/auth/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/auth/reset-password" element={<ResetPasswordPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              <Route path="/portal/refresh" element={<PortalRefreshPage />} />
              <Route path="/admin" element={<AdminLayout />}>
                <Route index element={<AdminOverviewPage />} />
                <Route path="operations" element={<OperationsPage />} />
                <Route path="auth" element={<AuthAdminPage />} />
                <Route path="settings" element={<AuthHealthPage />} />
                <Route path="webhooks" element={<WebhooksAdminPage />} />
                <Route path="apps" element={<AppsAdminPage />} />
                <Route path="integration" element={<IntegrationGuidePage />} />
                <Route path="audit" element={<AuditAdminPage />} />
                <Route path="api" element={<ApiGatewayPage />} />
                <Route path="database" element={<DatabasePage />} />
                <Route path="users" element={<UsersAdminPage />} />
                <Route path="tokens" element={<TokensAdminPage />} />
              </Route>
              {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
              <Route path="*" element={<NotFound />} />
            </Routes>
            </Suspense>
            <Suspense fallback={null}><AzaBotWidget /></Suspense>
          </BrowserRouter>
        </TooltipProvider>
      </LanguageProvider>
    </ThemeProvider>
  </QueryClientProvider>
);

export default App;
