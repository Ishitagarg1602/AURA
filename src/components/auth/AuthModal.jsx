import React, { useState, useEffect } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { apiUrl, getRealtimeHttpBase } from '../../utils/realtimeConfig';
import AuraLogo from '../common/AuraLogo';

function loadGoogleScript() {
  return new Promise((resolve, reject) => {
    if (window.google?.accounts?.oauth2) return resolve(window.google);
    const existing = document.querySelector('script[data-aura-gsi="1"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(window.google));
      existing.addEventListener('error', reject);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.dataset.auraGsi = '1';
    script.onload = () => resolve(window.google);
    script.onerror = () => reject(new Error('Failed to load Google Sign-In script.'));
    document.head.appendChild(script);
  });
}

export default function AuthModal({ isOpen, onClose }) {
  const { login, register, loginWithGoogle, isLoading, authError, setAuthError } = useAuth();
  const [tab, setTab] = useState('login'); // 'login' | 'signup'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [googleConfig, setGoogleConfig] = useState({ configured: false, hasRedirectFlow: false, clientId: '' });

  useEffect(() => {
    if (!isOpen) return;
    fetch(apiUrl('/api/auth/google/config'))
      .then(r => r.json())
      .then(d => {
        if (d.success) {
          setGoogleConfig({
            configured: !!d.configured,
            hasRedirectFlow: !!d.hasRedirectFlow,
            clientId: d.clientId || ''
          });
        }
      })
      .catch(() => {});
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (tab === 'login') {
        await login(email, password);
      } else {
        await register(fullName, email, password);
      }
      onClose();
    } catch (err) {
      // authError managed in hook
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    if (!googleConfig.configured) {
      setAuthError('Google OAuth is not configured on this server yet. Set GOOGLE_CLIENT_ID (and GOOGLE_CLIENT_SECRET) in .env / server Environment Variables.');
      return;
    }

    const isCrossOrigin = typeof window !== 'undefined' && getRealtimeHttpBase() !== window.location.origin;

    // On cross-origin hosts (e.g. Vercel -> HF Space), try GIS token popup on the current origin first,
    // or fall back to server OAuth redirect passing returnTo origin.
    if (googleConfig.hasRedirectFlow && !isCrossOrigin) {
      window.location.href = apiUrl(`/api/auth/google/redirect?returnTo=${encodeURIComponent(window.location.origin)}`);
      return;
    }

    try {
      await loadGoogleScript();
      const tokenClient = window.google.accounts.oauth2.initTokenClient({
        client_id: googleConfig.clientId,
        scope: 'openid email profile',
        callback: async (tokenResp) => {
          if (tokenResp.error || !tokenResp.access_token) {
            setAuthError(tokenResp.error_description || 'Google authentication was cancelled.');
            return;
          }
          try {
            await loginWithGoogle({ accessToken: tokenResp.access_token });
            onClose();
          } catch {
            // handled in hook
          }
        }
      });
      tokenClient.requestAccessToken({ prompt: 'select_account' });
    } catch (err) {
      if (googleConfig.hasRedirectFlow) {
        window.location.href = apiUrl(`/api/auth/google/redirect?returnTo=${encodeURIComponent(window.location.origin)}`);
        return;
      }
      setAuthError(err.message || 'Unable to launch Google Sign-In popup.');
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.7)',
        backdropFilter: 'blur(8px)',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px'
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '440px',
          backgroundColor: 'var(--bg-secondary)',
          border: '1px solid var(--border-color)',
          borderRadius: '16px',
          boxShadow: 'var(--shadow-modal)',
          overflow: 'hidden',
          animation: 'fade-in 0.2s ease-out'
        }}
      >
        {/* Modal Header */}
        <div
          style={{
            padding: '24px 24px 16px 24px',
            borderBottom: '1px solid var(--border-color)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            position: 'relative'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <AuraLogo size={36} />
            <div>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                {tab === 'login' ? 'Welcome Back' : 'Create AURA Account'}
              </h2>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                Collaborative Real-Time Coding Platform
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--text-secondary)',
              fontSize: '1.2rem',
              cursor: 'pointer',
              padding: '6px',
              borderRadius: '6px',
              lineHeight: 1
            }}
          >
            ✕
          </button>
        </div>

        {/* Tab Switcher */}
        <div
          style={{
            display: 'flex',
            padding: '8px 24px 0 24px',
            borderBottom: '1px solid var(--border-color)',
            gap: '16px'
          }}
        >
          <button
            onClick={() => {
              setTab('login');
              setAuthError(null);
            }}
            style={{
              flex: 1,
              padding: '10px 0',
              background: 'transparent',
              border: 'none',
              borderBottom: tab === 'login' ? '2px solid var(--accent-color)' : '2px solid transparent',
              color: tab === 'login' ? 'var(--text-primary)' : 'var(--text-secondary)',
              fontWeight: tab === 'login' ? 600 : 500,
              fontSize: '0.9rem',
              cursor: 'pointer',
              transition: 'all 0.2s ease'
            }}
          >
            Sign In
          </button>
          <button
            onClick={() => {
              setTab('signup');
              setAuthError(null);
            }}
            style={{
              flex: 1,
              padding: '10px 0',
              background: 'transparent',
              border: 'none',
              borderBottom: tab === 'signup' ? '2px solid var(--accent-color)' : '2px solid transparent',
              color: tab === 'signup' ? 'var(--text-primary)' : 'var(--text-secondary)',
              fontWeight: tab === 'signup' ? 600 : 500,
              fontSize: '0.9rem',
              cursor: 'pointer',
              transition: 'all 0.2s ease'
            }}
          >
            Register
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} style={{ padding: '24px' }}>
          {authError && (
            <div
              style={{
                marginBottom: '16px',
                padding: '10px 14px',
                backgroundColor: 'var(--badge-error-bg)',
                border: '1px solid var(--badge-error-border)',
                borderRadius: '8px',
                color: 'var(--badge-error-text)',
                fontSize: '0.85rem'
              }}
            >
              ⚠️ {authError}
            </div>
          )}

          {tab === 'signup' && (
            <div style={{ marginBottom: '14px' }}>
              <label
                style={{
                  display: 'block',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  color: 'var(--text-secondary)',
                  marginBottom: '6px'
                }}
              >
                Full Name
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Shri Garg"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  backgroundColor: 'var(--bg-tertiary)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '8px',
                  color: 'var(--text-primary)',
                  fontSize: '0.9rem',
                  outline: 'none'
                }}
              />
            </div>
          )}

          <div style={{ marginBottom: '14px' }}>
            <label
              style={{
                display: 'block',
                fontSize: '0.8rem',
                fontWeight: 600,
                color: 'var(--text-secondary)',
                marginBottom: '6px'
              }}
            >
              Email Address
            </label>
            <input
              type="email"
              required
              placeholder="e.g. yourname@gmail.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              style={{
                width: '100%',
                padding: '10px 14px',
                backgroundColor: 'var(--bg-tertiary)',
                border: '1px solid var(--border-color)',
                borderRadius: '8px',
                color: 'var(--text-primary)',
                fontSize: '0.9rem',
                outline: 'none'
              }}
            />
          </div>

          <div style={{ marginBottom: '20px' }}>
            <label
              style={{
                display: 'block',
                fontSize: '0.8rem',
                fontWeight: 600,
                color: 'var(--text-secondary)',
                marginBottom: '6px'
              }}
            >
              Password
            </label>
            <input
              type="password"
              required
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              style={{
                width: '100%',
                padding: '10px 14px',
                backgroundColor: 'var(--bg-tertiary)',
                border: '1px solid var(--border-color)',
                borderRadius: '8px',
                color: 'var(--text-primary)',
                fontSize: '0.9rem',
                outline: 'none'
              }}
            />
          </div>

          <button
            type="submit"
            disabled={isLoading}
            style={{
              width: '100%',
              padding: '12px',
              backgroundColor: 'var(--accent-color)',
              color: '#ffffff',
              border: 'none',
              borderRadius: '8px',
              fontSize: '0.95rem',
              fontWeight: 600,
              cursor: isLoading ? 'not-allowed' : 'pointer',
              opacity: isLoading ? 0.7 : 1,
              transition: 'background-color 0.2s ease',
              marginBottom: '14px'
            }}
          >
            {isLoading ? 'Processing...' : tab === 'login' ? 'Sign In to AURA' : 'Create Account'}
          </button>

          {/* Verified Google OAuth 2.0 Sign-In */}
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={isLoading}
            style={{
              width: '100%',
              padding: '10px 14px',
              backgroundColor: 'var(--bg-tertiary)',
              border: '1px solid var(--border-color)',
              borderRadius: '8px',
              color: 'var(--text-primary)',
              fontSize: '0.88rem',
              fontWeight: 500,
              cursor: isLoading ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '10px',
              transition: 'background 0.2s'
            }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
            </svg>
            Continue with Google
          </button>
          {!googleConfig.configured && (
            <p style={{ marginTop: '8px', fontSize: '0.72rem', color: 'var(--text-muted)', textAlign: 'center' }}>
              Google OAuth awaits GOOGLE_CLIENT_ID on server/Vercel; email & password registration works right away.
            </p>
          )}
        </form>
      </div>
    </div>
  );
}
