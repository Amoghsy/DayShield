import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { DayShieldProvider, useDayShield } from './context/DayShieldContext';
import { AnalysisDetailPage } from './pages/AnalysisDetailPage';
import { AssistantPage } from './pages/AssistantPage';
import { DashboardPage } from './pages/DashboardPage';
import { HelpPage } from './pages/HelpPage';
import { HistoryPage } from './pages/HistoryPage';
import { LoginPage } from './pages/LoginPage';
import { RunAnalysisPage } from './pages/RunAnalysisPage';
import { SettingsPage } from './pages/SettingsPage';

const RequireAuth: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated } = useDayShield();
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
};

export const App: React.FC = () => {
  return (
    <DayShieldProvider>
      <BrowserRouter>
        <Routes>
          <Route
            path="/login"
            element={
              <Layout minimalHeader>
                <LoginPage />
              </Layout>
            }
          />
          <Route
            path="/"
            element={
              <RequireAuth>
                <Layout>
                  <DashboardPage />
                </Layout>
              </RequireAuth>
            }
          />
          <Route
            path="/run"
            element={
              <RequireAuth>
                <Layout>
                  <RunAnalysisPage />
                </Layout>
              </RequireAuth>
            }
          />
          <Route
            path="/custom-analysis"
            element={
              <RequireAuth>
                <Layout>
                  <RunAnalysisPage />
                </Layout>
              </RequireAuth>
            }
          />
          <Route
            path="/analysis/:id"
            element={
              <RequireAuth>
                <Layout>
                  <AnalysisDetailPage />
                </Layout>
              </RequireAuth>
            }
          />
          <Route
            path="/assistant"
            element={
              <RequireAuth>
                <Layout>
                  <AssistantPage />
                </Layout>
              </RequireAuth>
            }
          />
          <Route
            path="/history"
            element={
              <RequireAuth>
                <Layout>
                  <HistoryPage />
                </Layout>
              </RequireAuth>
            }
          />
          <Route
            path="/settings"
            element={
              <RequireAuth>
                <Layout>
                  <SettingsPage />
                </Layout>
              </RequireAuth>
            }
          />
          <Route
            path="/help"
            element={
              <RequireAuth>
                <Layout>
                  <HelpPage />
                </Layout>
              </RequireAuth>
            }
          />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </BrowserRouter>
    </DayShieldProvider>
  );
};

export default App;
