import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../lib/api';

const AuthContext = createContext(null);

const SESSION_HINT_KEY = 'ewaste_has_session';

function isPublicPath() {
  if (typeof window === 'undefined') return false;
  const p = window.location.pathname || '/';
  return p === '/' || p.startsWith('/track') || p === '/login' || p === '/register' || p === '/demo';
}

function setSessionHint(active) {
  try {
    if (active) window.localStorage.setItem(SESSION_HINT_KEY, '1');
    else window.localStorage.removeItem(SESSION_HINT_KEY);
  } catch {
    // Ignore storage errors (private browsing, etc.)
  }
}

function hasSessionHint() {
  try {
    return window.localStorage.getItem(SESSION_HINT_KEY) === '1';
  } catch {
    return false;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(null);

  // Check existing session via HttpOnly cookie on initial load.
  // On public routes without a session hint, skip the speculative /auth/me probe
  // to avoid benign 401 console errors without weakening protection on private routes.
  const verifySession = useCallback(async ({ force = false } = {}) => {
    if (!force && isPublicPath() && !hasSessionHint()) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const res = await api.get('/auth/me');
      if (res.data && res.data.user) {
        setUser(res.data.user);
        setSessionHint(true);
      } else {
        setUser(null);
        setSessionHint(false);
      }
      setAuthError(null);
    } catch (err) {
      // 401 just means user is not currently logged in with a valid session
      setUser(null);
      setSessionHint(false);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    verifySession();
  }, [verifySession]);

  /**
   * Log in user with email and password
   */
  const login = async (email, password) => {
    setAuthError(null);
    try {
      const res = await api.post('/auth/login', { email, password });
      if (res.data && res.data.user) {
        setUser(res.data.user);
        setSessionHint(true);
        return res.data.user;
      }
      throw new Error('Invalid response received from server.');
    } catch (err) {
      setAuthError(err.message);
      throw err;
    }
  };

  /**
   * Register customer account
   */
  const register = async ({ fullName, email, password, phone, city }) => {
    setAuthError(null);
    try {
      const res = await api.post('/auth/register', {
        fullName,
        email,
        password,
        phone,
        city,
      });
      if (res.data && res.data.user) {
        setUser(res.data.user);
        setSessionHint(true);
        return res.data.user;
      }
      throw new Error('Registration failed.');
    } catch (err) {
      setAuthError(err.message);
      throw err;
    }
  };

  /**
   * Enter a short-lived server-issued isolated demo workspace (requires ENABLE_DEMO_MODE=true)
   */
  const enterDemoRole = async (role, { newWorkspace = false, deferState = false } = {}) => {
    setAuthError(null);
    try {
      const res = await api.post('/auth/demo-session', { role, newWorkspace });
      if (res.data && res.data.user) {
        setSessionHint(true);
        if (!deferState) {
          setUser(res.data.user);
        }
        return res.data.user;
      }
      throw new Error('Could not start demo session.');
    } catch (err) {
      setAuthError(err.response?.data?.message || err.message);
      throw err;
    }
  };

  /**
   * Resets ONLY the visitor's own isolated demo workspace
   */
  const resetDemoWorkspace = async () => {
    const res = await api.post('/auth/demo-reset');
    if (res.data && res.data.user) {
      setUser(res.data.user);
      setSessionHint(true);
      return res.data.user;
    }
    throw new Error('Could not reset demo workspace.');
  };

  /**
   * Log out user and clear cookie
   */
  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch (err) {
      console.warn('Logout request encountered an issue:', err.message);
    } finally {
      setUser(null);
      setSessionHint(false);
    }
  };

  const value = {
    user,
    loading,
    isAuthenticated: Boolean(user),
    authError,
    login,
    register,
    enterDemoRole,
    resetDemoWorkspace,
    logout,
    refreshUser: verifySession,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
