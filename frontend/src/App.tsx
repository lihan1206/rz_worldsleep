import { App as AntApp } from "antd";
import { useState } from "react";
import AuthPage from "./pages/AuthPage";
import DashboardPage from "./pages/DashboardPage";
import type { UserProfile } from "./types/models";
import { clearAuth, getToken, getUser, saveAuth } from "./utils/storage";

export default function App() {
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
      <AntApp>
        <AuthPage onAuthSuccess={handleAuthSuccess} />
      </AntApp>
    );
  }

  return (
    <AntApp>
      <DashboardPage initialUser={user} onLogout={handleLogout} onProfileRefresh={setUser} />
    </AntApp>
  );
}
