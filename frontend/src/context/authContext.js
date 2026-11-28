import { createContext, useContext } from "react";

// A context is a shared "box" that any page can read from.
export const AuthContext = createContext(null);

// Usage in a page: const { user, login } = useAuth();
export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
};
