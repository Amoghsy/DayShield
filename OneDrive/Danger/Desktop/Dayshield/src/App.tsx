import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { DayShieldProvider } from './context/DayShieldContext';
import { AnalysisDetailPage } from './pages/AnalysisDetailPage';
import { AssistantPage } from './pages/AssistantPage';
import { DashboardPage } from './pages/DashboardPage';
import { HelpPage } from './pages/HelpPage';
import { HistoryPage } from './pages/HistoryPage';
import { LoginPage } from './pages/LoginPage';
import { RunAnalysisPage } from './pages/RunAnalysisPage';
import { SettingsPage } from './pages/SettingsPage';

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
              <Layout>
                <DashboardPage />
              </Layout>
            }
          />
          <Route
            path="/run"
            element={
              <Layout>
                <RunAnalysisPage />
              </Layout>
            }
          />
          <Route
            path="/custom-analysis"
            element={
              <Layout>
                <RunAnalysisPage />
              </Layout>
            }
          />
          <Route
            path="/analysis/:id"
            element={
              <Layout>
                <AnalysisDetailPage />
              </Layout>
            }
          />
          <Route
            path="/assistant"
            element={
              <Layout>
                <AssistantPage />
              </Layout>
            }
          />
          <Route
            path="/history"
            element={
              <Layout>
                <HistoryPage />
              </Layout>
            }
          />
          <Route
            path="/settings"
            element={
              <Layout>
                <SettingsPage />
              </Layout>
            }
          />
          <Route
            path="/help"
            element={
              <Layout>
                <HelpPage />
              </Layout>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </DayShieldProvider>
  );
};

export default App;
