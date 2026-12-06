const express = require('express');
const fs = require('fs');
const path = require('path');
const router = express.Router();
const userStore = require('../models/UserStore');
const jwtUtils = require('../utils/jwtUtils');
const { authenticateToken } = require('../middleware/authMiddleware');

function signUserToken(user) {
  return jwtUtils.sign({
    userId: user.userId,
    email: user.email,
    fullName: user.fullName,
    username: user.username,
    avatar: user.avatar,
    role: user.role,
    isAdmin: !!user.isAdmin
  });
}

// POST /api/auth/register
router.post('/register', (req, res) => {
  try {
    const { email, password, fullName, avatar } = req.body;
    const user = userStore.createUser({ email, password, fullName, avatar });
    const token = signUserToken(user);

    return res.status(201).json({
      success: true,
      message: 'Registration successful.',
      token,
      user
    });
  } catch (err) {
    return res.status(400).json({ success: false, error: err.message });
  }
});

// POST /api/auth/login
router.post('/login', (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ success: false, error: 'Email and password are required.' });
    }

    const user = userStore.verifyCredentials(email, password);
    if (!user) {
      return res.status(401).json({ success: false, error: 'Invalid email or password credentials.' });
    }

    const token = signUserToken(user);
    return res.json({
      success: true,
      message: 'Login successful.',
      token,
      user
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/auth/google/config — reports whether real Google OAuth is configured via environment variables
router.get('/google/config', (req, res) => {
  const clientId = (process.env.GOOGLE_CLIENT_ID || '').trim();
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || '').trim();
  return res.json({
    success: true,
    configured: !!clientId,
    hasRedirectFlow: !!(clientId && clientSecret),
    clientId
  });
});

function getGoogleRedirectUri(req) {
  if (process.env.GOOGLE_REDIRECT_URI) {
    return process.env.GOOGLE_REDIRECT_URI.trim();
  }
  const proto = String(req.get('x-forwarded-proto') || req.protocol || 'http').split(',')[0].trim();
  const host = String(req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim();
  return `${proto}://${host}/api/auth/google/callback`;
}

function parseSafeReturnOrigin(rawOrigin) {
  if (!rawOrigin || typeof rawOrigin !== 'string') return '';
  try {
    const u = new URL(rawOrigin.trim());
    if (
      u.protocol === 'https:' ||
      (u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1'))
    ) {
      return u.origin;
    }
  } catch {}
  return '';
}

// GET /api/auth/google/redirect — standard OAuth 2.0 authorization code redirect flow (supports cross-origin Vercel -> HF backend)
router.get('/google/redirect', (req, res) => {
  const clientId = (process.env.GOOGLE_CLIENT_ID || '').trim();
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || '').trim();
  const returnOrigin = parseSafeReturnOrigin(req.query.returnTo || req.get('origin') || req.get('referer'));
  const failRedirect = (msg) => `${returnOrigin}/?auth_error=${encodeURIComponent(msg)}`;

  if (!clientId || !clientSecret) {
    return res.redirect(failRedirect('Google OAuth is not configured on this server. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.'));
  }

  const redirectUri = getGoogleRedirectUri(req);
  const statePayload = returnOrigin
    ? Buffer.from(JSON.stringify({ returnTo: returnOrigin })).toString('base64url')
    : '';
  const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  authUrl.searchParams.set('client_id', clientId);
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('scope', 'openid email profile');
  authUrl.searchParams.set('prompt', 'select_account');
  authUrl.searchParams.set('access_type', 'online');
  if (statePayload) authUrl.searchParams.set('state', statePayload);

  return res.redirect(authUrl.toString());
});

// GET /api/auth/google/callback — exchanges authorization code for verified Google profile and issues AURA JWT
router.get('/google/callback', async (req, res) => {
  const { code, error, state } = req.query;
  let returnOrigin = '';
  if (state) {
    try {
      const parsed = JSON.parse(Buffer.from(String(state), 'base64url').toString('utf8'));
      returnOrigin = parseSafeReturnOrigin(parsed?.returnTo);
    } catch {}
  }

  if (error || !code) {
    return res.redirect(`${returnOrigin}/?auth_error=` + encodeURIComponent(String(error || 'Google sign-in was cancelled.')));
  }

  const clientId = (process.env.GOOGLE_CLIENT_ID || '').trim();
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || '').trim();
  if (!clientId || !clientSecret) {
    return res.redirect(`${returnOrigin}/?auth_error=` + encodeURIComponent('Google OAuth server credentials missing.'));
  }

  try {
    const redirectUri = getGoogleRedirectUri(req);
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: String(code),
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code'
      })
    });
    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.access_token) {
      throw new Error(tokenData.error_description || 'Failed to exchange Google OAuth code.');
    }

    const infoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` }
    });
    const infoData = await infoRes.json();
    if (!infoRes.ok || !infoData.email) {
      throw new Error('Failed to fetch verified Google profile.');
    }

    const user = userStore.upsertGoogleUser({
      email: infoData.email,
      fullName: infoData.name || infoData.email.split('@')[0],
      avatar: infoData.picture
    });
    const token = signUserToken(user);
    return res.redirect(`${returnOrigin}/?auth_token=${encodeURIComponent(token)}`);
  } catch (err) {
    return res.redirect(`${returnOrigin}/?auth_error=` + encodeURIComponent(err.message || 'Google OAuth failed.'));
  }
});

// POST /api/auth/google — strictly verifies a genuine Google OAuth idToken or accessToken (never accepts unverified emails)
router.post('/google', async (req, res) => {
  try {
    const { idToken, accessToken } = req.body || {};
    if (!idToken && !accessToken) {
      return res.status(401).json({
        success: false,
        error: 'Verified Google OAuth token (idToken or accessToken) is required.'
      });
    }

    let verifiedEmail = '';
    let verifiedName = '';
    let verifiedAvatar = '';

    if (idToken) {
      const tokenRes = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`);
      const tokenData = await tokenRes.json();
      if (!tokenRes.ok || !tokenData.email || tokenData.email_verified === 'false') {
        return res.status(401).json({ success: false, error: 'Google ID token verification failed.' });
      }
      if (process.env.GOOGLE_CLIENT_ID && tokenData.aud && tokenData.aud !== process.env.GOOGLE_CLIENT_ID) {
        return res.status(401).json({ success: false, error: 'Google token audience mismatch.' });
      }
      verifiedEmail = tokenData.email;
      verifiedName = tokenData.name || verifiedEmail.split('@')[0];
      verifiedAvatar = tokenData.picture || '';
    } else if (accessToken) {
      if (process.env.GOOGLE_CLIENT_ID) {
        const checkRes = await fetch(`https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`);
        const checkData = await checkRes.json();
        if (!checkRes.ok || (checkData.aud && checkData.aud !== process.env.GOOGLE_CLIENT_ID)) {
          return res.status(401).json({ success: false, error: 'Google access token validation failed.' });
        }
      }
      const infoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${accessToken}` }
      });
      const infoData = await infoRes.json();
      if (!infoRes.ok || !infoData.email) {
        return res.status(401).json({ success: false, error: 'Google OAuth access token verification failed.' });
      }
      verifiedEmail = infoData.email;
      verifiedName = infoData.name || verifiedEmail.split('@')[0];
      verifiedAvatar = infoData.picture || '';
    }

    const user = userStore.upsertGoogleUser({
      email: verifiedEmail,
      fullName: verifiedName,
      avatar: verifiedAvatar
    });

    const token = signUserToken(user);
    return res.json({
      success: true,
      verifiedByGoogle: true,
      message: 'Verified Google OAuth Sign-In successful.',
      token,
      user
    });
  } catch (err) {
    return res.status(400).json({ success: false, error: err.message });
  }
});

// GET /api/auth/me
router.get('/me', authenticateToken, (req, res) => {
  const latestUser = userStore.findById(req.user.userId) || req.user;
  return res.json({
    success: true,
    user: latestUser
  });
});

// GET /api/auth/users (Registered Users list for social discovery)
router.get('/users', (req, res) => {
  const users = userStore.getAllUsers();
  return res.json({
    success: true,
    users
  });
});

module.exports = router;
