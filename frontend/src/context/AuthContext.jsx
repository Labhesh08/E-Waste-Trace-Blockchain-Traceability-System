import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../lib/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(null);

  // Check existing session via HttpOnly cookie on initial load
  const verifySession = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get('/auth/me');
      if (res.data && res.data.user) {
        setUser(res.data.user);
      } else {
        setUser(null);
      }
      setAuthError(null);
    } catch (err) {
      // 401 just means user is not currently logged in with a valid session
      setUser(null);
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
        return res.data.user;
      }
      throw new Error('Registration failed.');
    } catch (err) {
      setAuthError(err.message);
      throw err;
    }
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
    }
  };

  const value = {
    user,
    loading,
    isAuthenticated: Boolean(user),
    authError,
    login,
    register,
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
