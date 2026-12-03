import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

const AuthContext = createContext(null);

const STORAGE_TOKEN_KEY = 'aura_auth_token';
const STORAGE_USER_KEY = 'aura_auth_user';

export function getUserFirstName(user) {
  if (!user) return 'Developer';
  const raw = typeof user === 'string'
    ? user
    : (user.fullName || user.username || (user.email ? user.email.split('@')[0] : ''));
  const trimmed = String(raw || '').trim();
  return trimmed ? trimmed.split(/\s+/)[0] : 'Developer';
}

// Pre-seeded accounts from backend/models/UserStore.js for quick testing
export const DEMO_ACCOUNTS = [
  {
    userId: 'usr_saanvi',
    email: 'saanvi@aura.dev',
    fullName: 'Saanvi Gupta',
    avatar: 'https://api.dicebear.com/7.x/lorelei/svg?seed=SaanviGupta&backgroundColor=b6e3f4,c0aede,d1d4f9',
    role: 'Lead Architect'
  },
  {
    userId: 'usr_ishita',
    email: 'ishita@aura.dev',
    fullName: 'Ishita Garg',
    avatar: 'https://api.dicebear.com/7.x/lorelei/svg?seed=IshitaGarg&backgroundColor=ffd5dc,ffdfbf',
    role: 'Full Stack Dev'
  },
  {
    userId: 'usr_alex',
    email: 'alex@aura.dev',
    fullName: 'Alex Jagdhari',
    avatar: 'https://api.dicebear.com/7.x/lorelei/svg?seed=AlexJagdhari&backgroundColor=d1d4f9,c0aede',
    role: 'Algorithm Specialist'
  }
];

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_TOKEN_KEY) || null;
    } catch {
      return null;
    }
  });

  const [user, setUser] = useState(() => {
    try {
      const stored = localStorage.getItem(STORAGE_USER_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed && parsed.userId === 'usr_alex' && (parsed.fullName === 'Alex River' || parsed.fullName === 'Alex Rivera')) {
          return {
            ...parsed,
            fullName: 'Alex Jagdhari',
            ...(parsed.username === 'alex_rivera' || parsed.username === 'alex_river' ? { username: 'alex_jagdhari' } : {}),
            ...(typeof parsed.avatar === 'string' && parsed.avatar.includes('seed=AlexRiver')
              ? { avatar: DEMO_ACCOUNTS[2].avatar }
              : {})
          };
        }
        return parsed;
      }
    } catch {
      // fallback
    }
    // Default to Saanvi for instant active sandbox experience
    return DEMO_ACCOUNTS[0];
  });

  const [isLoading, setIsLoading] = useState(false);
  const [authError, setAuthError] = useState(null);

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
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Login failed. Please check credentials.');
      }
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
      const res = await fetch('/api/auth/register', {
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

  // Google OAuth simulation
  const loginWithGoogle = useCallback(async (fullName, email) => {
    setIsLoading(true);
    setAuthError(null);
    try {
      const gName = fullName || 'Developer User';
      const gEmail = email || `dev_${Date.now()}@aura.dev`;
      const res = await fetch('/api/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: gName,
          email: gEmail,
          googleToken: `mock_google_oauth_${Date.now()}`
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Google sign-in failed.');
      }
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

  // Switch demo user directly (for testing 2-person collaboration easily)
  const switchDemoUser = useCallback(async (accountOrUserId) => {
    const target = typeof accountOrUserId === 'string'
      ? DEMO_ACCOUNTS.find(a => a.userId === accountOrUserId)
      : accountOrUserId;

    if (!target) return;

    try {
      // Login as demo account to get authentic signed JWT token from backend
      await login(target.email, 'password123');
    } catch {
      // Fallback local switch
      setUser(target);
      setToken(`demo_token_${target.userId}`);
    }
  }, [login]);

  // Logout handler
  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
    setAuthError(null);
    try {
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
    switchDemoUser,
    logout,
    demoAccounts: DEMO_ACCOUNTS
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
