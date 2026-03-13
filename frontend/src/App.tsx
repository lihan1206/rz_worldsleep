import { App as AntApp } from "antd";
import { useState } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import AuthPage from "./pages/AuthPage";
import DashboardPage from "./pages/DashboardPage";
import ResearchPage from "./pages/ResearchPage";
import type { UserProfile } from "./types/models";
import { clearAuth, getToken, getUser, saveAuth } from "./utils/storage";

function PrivateRoute({ children, roles }: { children: React.ReactNode; roles?: string[] }) {
  const token = getToken();
  const user = getUser();

  if (!token) {
    return <Navigate to="/auth" replace />;
  }

  if (roles && user && !roles.includes(user.role)) {
    return <Navigate to="/dashboard" replace />;
  }

  return <>{children}</>;
}

function AppRoutes() {
  const [token, setToken] = useState<string | null>(getToken());
  const [user, setUser] = useState<UserProfile | null>(getUser());

  const handleAuthSuccess = (nextToken: string, nextUser: UserProfile) => {
    saveAuth(nextToken, nextUser);
    setToken(nextToken);
    setUser(nextUser);
  };

  const handleLogout = () => {
    clearAuth();
    setToken(null);
    setUser(null);
  };

  if (!token || !user) {
    return (
      <Routes>
        <Route path="/auth" element={<AuthPage onAuthSuccess={handleAuthSuccess} />} />
        <Route path="*" element={<Navigate to="/auth" replace />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route path="/auth" element={<Navigate to="/dashboard" replace />} />
      <Route
        path="/dashboard"
        element={
          <DashboardPage initialUser={user} onLogout={handleLogout} onProfileRefresh={setUser} />
        }
      />
      <Route
        path="/research"
        element={
          <PrivateRoute roles={["RESEARCHER", "ADMIN"]}>
            <ResearchPage />
          </PrivateRoute>
        }
      />
      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <AntApp>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AntApp>
  );
}
