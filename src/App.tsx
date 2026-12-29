import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, Navigate, useLocation } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { LanguageProvider } from "@/contexts/LanguageContext";
import AzaBotWidget from "@/components/AzaBot/AzaBotWidget";
import Index from "./pages/Index.tsx";
import SignupPage from "./pages/SignupPage.tsx";
import AuthLoginPage from "./pages/auth/AuthLoginPage.tsx";
import CheckEmailPage from "./pages/auth/CheckEmailPage.tsx";
import MfaPage from "./pages/auth/MfaPage";
import VerifyPage from "./pages/auth/VerifyPage.tsx";
import SuccessPage from "./pages/auth/SuccessPage.tsx";
import OAuthConsentPage from "./pages/auth/OAuthConsentPage.tsx";
import SettingsPage from "./pages/auth/SettingsPage.tsx";
import ProfileLayout from "./pages/profile/ProfileLayout";
import { ProfileOverview, PersonalDetails, Security, AuthMethods, Sessions, ActivityLog, Preferences, Privacy, AccountSettings } from "./pages/profile/ProfilePages";
import ForgotPasswordPage from "./pages/auth/ForgotPasswordPage.tsx";
import ResetPasswordPage from "./pages/auth/ResetPasswordPage.tsx";
import DashboardPage from "./pages/DashboardPage.tsx";
import AdminLayout from "./pages/admin/AdminLayout.tsx";
import OperationsPage from "./pages/admin/OperationsPage";
import AdminOverviewPage from "./pages/admin/AdminOverviewPage.tsx";
import AuthAdminPage from "./pages/admin/AuthAdminPage.tsx";
import AuthHealthPage from "./pages/admin/AuthHealthPage.tsx";
import WebhooksAdminPage from "./pages/admin/WebhooksAdminPage.tsx";
import AppsAdminPage from "./pages/admin/AppsAdminPage.tsx";
import IntegrationGuidePage from "./pages/admin/IntegrationGuidePage.tsx";
import AuditAdminPage from "./pages/admin/AuditAdminPage.tsx";
import ApiGatewayPage from "./pages/admin/ApiGatewayPage.tsx";
import DatabasePage from "./pages/admin/DatabasePage.tsx";
import TokensAdminPage from "./pages/admin/TokensAdminPage.tsx";
import UsersAdminPage from "./pages/admin/UsersAdminPage.tsx";
import PortalRefreshPage from "./pages/portal/RefreshPage.tsx";
import NotFound from "./pages/NotFound.tsx";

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
            <AzaBotWidget />
          </BrowserRouter>
        </TooltipProvider>
      </LanguageProvider>
    </ThemeProvider>
  </QueryClientProvider>
);

export default App;
