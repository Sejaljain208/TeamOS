import { useCallback, useEffect, useMemo, useState } from "react";
import api from "../api/client.js";
import { AuthContext } from "./authContext.js";

const LEGACY_STORAGE_KEY = "teamos_auth";

// Keep only non-sensitive profile fields in memory; the JWT lives in an HttpOnly cookie.
const pickUser = (data) => ({
  _id: data._id,
  name: data.name,
  email: data.email,
  role: data.role,
  workspace: data.workspace,
});

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const clearSession = useCallback(() => {
    localStorage.removeItem(LEGACY_STORAGE_KEY);
    setUser(null);
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post("/auth/logout");
    } catch {
      // Ignore network errors while clearing local session state
    }
    clearSession();
  }, [clearSession]);

  // Once on page load: check if the HttpOnly session cookie is present and valid.
  useEffect(() => {
    localStorage.removeItem(LEGACY_STORAGE_KEY);
    let cancelled = false;
    api
      .get("/auth/me")
      .then(({ data }) => {
        if (!cancelled) setUser(pickUser(data));
      })
      .catch(() => {
        if (!cancelled) setUser(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // client.js reports "the session has expired" -> log the user out locally.
  useEffect(() => {
    window.addEventListener("auth:expired", clearSession);
    return () => window.removeEventListener("auth:expired", clearSession);
  }, [clearSession]);

  // Re-reads the user from the server. Used after something changes the user's role or
  // workspace (for example, after creating a workspace or accepting an invite).
  const refreshUser = useCallback(async () => {
    const { data } = await api.get("/auth/me");
    setUser(pickUser(data));
  }, []);

  const login = useCallback(async (email, password) => {
    const { data } = await api.post("/auth/login", { email, password });
    setUser(pickUser(data));
  }, []);

  const register = useCallback(async (name, email, password, inviteCode = "") => {
    const { data } = await api.post("/auth/register", { name, email, password, inviteCode });
    setUser(pickUser(data));
  }, []);

  const value = useMemo(
    () => ({ user, loading, login, register, logout, refreshUser }),
    [user, loading, login, register, logout, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
