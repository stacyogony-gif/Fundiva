import { createContext, useContext, useEffect, useState } from "react";
import { api, tokens } from "./api";

const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!!tokens.get());

  useEffect(() => {
    if (!tokens.get()) return;
    api("/auth/me/").then(setUser).catch(() => tokens.clear()).finally(() => setLoading(false));
  }, []);

  const login = async (email, password) => {
    const d = await api("/auth/login/", { method: "POST", body: { email, password } });
    tokens.set(d.access, d.refresh);
    setUser(d.user);
    return d.user;
  };
  const register = (payload) => api("/auth/register/", { method: "POST", body: payload });
  const logout = () => { tokens.clear(); setUser(null); };

  return <AuthCtx.Provider value={{ user, loading, login, register, logout }}>{children}</AuthCtx.Provider>;
}
