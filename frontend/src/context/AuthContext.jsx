import { createContext, useContext, useEffect, useState } from "react";
import api from "../services/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem("gruhaseva_user");
    return saved ? JSON.parse(saved) : null;
  });
  const [loading, setLoading] = useState(() =>
    Boolean(localStorage.getItem("gruhaseva_token") && !localStorage.getItem("gruhaseva_user")),
  );

  useEffect(() => {
    const token = localStorage.getItem("gruhaseva_token");
    if (!token) {
      setLoading(false);
      return;
    }
    api
      .get("/auth/me")
      .then((res) => {
        setUser(res.data);
        localStorage.setItem("gruhaseva_user", JSON.stringify(res.data));
      })
      .catch(() => {
        localStorage.removeItem("gruhaseva_token");
        localStorage.removeItem("gruhaseva_user");
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const login = async (email, password) => {
    const res = await api.post("/auth/login", { email, password });
    localStorage.setItem("gruhaseva_token", res.data.access_token);
    localStorage.setItem("gruhaseva_user", JSON.stringify(res.data.user));
    setUser(res.data.user);
    return res.data.user;
  };

  const register = async (payload) => {
    const res = await api.post("/auth/register", payload);
    localStorage.setItem("gruhaseva_token", res.data.access_token);
    localStorage.setItem("gruhaseva_user", JSON.stringify(res.data.user));
    setUser(res.data.user);
    return res.data.user;
  };

  const logout = async () => {
    try {
      await api.post("/auth/logout");
    } catch {
      // ignore network failure on logout
    }
    localStorage.removeItem("gruhaseva_token");
    localStorage.removeItem("gruhaseva_user");
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
