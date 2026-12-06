import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { apiUrl } from '../utils/realtimeConfig';

const AuthContext = createContext(null);

const STORAGE_TOKEN_KEY = 'aura_auth_token';
const STORAGE_USER_KEY = 'aura_auth_user';
const STORAGE_LOGGED_OUT_KEY = 'aura_logged_out';

export function getUserFirstName(user) {
  if (!user) return 'Developer';
  const raw = typeof user === 'string'
    ? user
    : (user.fullName || user.username || (user.email ? user.email.split('@')[0] : ''));
  const trimmed = String(raw || '').trim();
  return trimmed ? trimmed.split(/\s+/)[0] : 'Developer';
}

function consumeOAuthCallbackParams() {
  if (typeof window === 'undefined' || !window.location.search) {
    return { oauthToken: null, oauthError: null };
  }
  try {
    const params = new URLSearchParams(window.location.search);
    const oauthToken = params.get('auth_token');
    const oauthError = params.get('auth_error');
    if (oauthToken || oauthError) {
      if (oauthToken) {
        localStorage.removeItem(STORAGE_LOGGED_OUT_KEY);
        localStorage.setItem(STORAGE_TOKEN_KEY, oauthToken);
      }
      params.delete('auth_token');
      params.delete('auth_error');
      const remaining = params.toString();
      const cleanUrl = window.location.pathname + (remaining ? `?${remaining}` : '') + window.location.hash;
      window.history.replaceState({}, '', cleanUrl);
    }
    return { oauthToken, oauthError };
  } catch {
    return { oauthToken: null, oauthError: null };
  }
}

const INITIAL_OAUTH = consumeOAuthCallbackParams();

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => {
    if (INITIAL_OAUTH.oauthToken) return INITIAL_OAUTH.oauthToken;
    try {
      return localStorage.getItem(STORAGE_TOKEN_KEY) || null;
    } catch {
      return null;
    }
  });

  const [user, setUser] = useState(() => {
    try {
      if (localStorage.getItem(STORAGE_LOGGED_OUT_KEY) === '1' && !INITIAL_OAUTH.oauthToken) {
        return null;
      }
      const storedToken = INITIAL_OAUTH.oauthToken || localStorage.getItem(STORAGE_TOKEN_KEY);
      const stored = localStorage.getItem(STORAGE_USER_KEY);
      if (stored && storedToken && !INITIAL_OAUTH.oauthToken) {
        const parsed = JSON.parse(stored);
        if (parsed && parsed.userId) return parsed;
      }
    } catch {
      // unauthenticated visitor starts signed out
    }
    return null;
  });

  const [isLoading, setIsLoading] = useState(false);
  const [authError, setAuthError] = useState(() => INITIAL_OAUTH.oauthError || null);

  // Sync user profile whenever token changes (safe under React StrictMode double-invocation)
  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(apiUrl('/api/auth/me'), {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (res.ok) {
          const data = await res.json();
          if (!cancelled && data.success && data.user) {
            localStorage.removeItem(STORAGE_LOGGED_OUT_KEY);
            setUser(data.user);
          }
        } else if (res.status === 401 || res.status === 403) {
          if (!cancelled) {
            setToken(null);
            setUser(null);
          }
        }
      } catch {
        // Keep current session offline
      }
    })();
    return () => { cancelled = true; };
  }, [token]);

  // Sync token & user to localStorage
  useEffect(() => {
    try {
      if (token) {
        localStorage.setItem(STORAGE_TOKEN_KEY, token);
      } else {
        localStorage.removeItem(STORAGE_TOKEN_KEY);
      }
    } catch (e) {
      console.warn('[useAuth] Could not persist token:', e);
    }
  }, [token]);

  useEffect(() => {
    try {
      if (user) {
        localStorage.setItem(STORAGE_USER_KEY, JSON.stringify(user));
      } else {
        localStorage.removeItem(STORAGE_USER_KEY);
      }
    } catch (e) {
      console.warn('[useAuth] Could not persist user:', e);
    }
  }, [user]);

  // Login handler
  const login = useCallback(async (email, password) => {
    setIsLoading(true);
    setAuthError(null);
    try {
      const res = await fetch(apiUrl('/api/auth/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Login failed. Please check credentials.');
      }
      localStorage.removeItem(STORAGE_LOGGED_OUT_KEY);
      setToken(data.token);
      setUser(data.user);
      return data.user;
    } catch (err) {
      setAuthError(err.message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Register handler
  const register = useCallback(async (fullName, email, password) => {
    setIsLoading(true);
    setAuthError(null);
    try {
      const res = await fetch(apiUrl('/api/auth/register'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName,
          email,
          password,
          avatar: `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(fullName)}`
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Registration failed.');
      }
      localStorage.removeItem(STORAGE_LOGGED_OUT_KEY);
      setToken(data.token);
      setUser(data.user);
      return data.user;
    } catch (err) {
      setAuthError(err.message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Real Google OAuth Sign-In (requires verified Google idToken or accessToken)
  const loginWithGoogle = useCallback(async ({ idToken, accessToken }) => {
    if (!idToken && !accessToken) {
      const err = new Error('Google OAuth verification token is required.');
      setAuthError(err.message);
      throw err;
    }
    setIsLoading(true);
    setAuthError(null);
    try {
      const res = await fetch(apiUrl('/api/auth/google'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken, accessToken })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Google sign-in failed.');
      }
      localStorage.removeItem(STORAGE_LOGGED_OUT_KEY);
      setToken(data.token);
      setUser(data.user);
      return data.user;
    } catch (err) {
      setAuthError(err.message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Logout handler
  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
    setAuthError(null);
    try {
      localStorage.setItem(STORAGE_LOGGED_OUT_KEY, '1');
      localStorage.removeItem(STORAGE_TOKEN_KEY);
      localStorage.removeItem(STORAGE_USER_KEY);
    } catch (e) {}
  }, []);

  const value = {
    token,
    user,
    isAuthenticated: !!user,
    isLoading,
    authError,
    setAuthError,
    login,
    register,
    loginWithGoogle,
    logout
  };

  return React.createElement(AuthContext.Provider, { value }, children);
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
