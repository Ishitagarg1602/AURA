const DEFAULT_HF_BACKEND = 'https://ishitagrg-aura.hf.space';

export function getRealtimeHttpBase() {
  if (typeof window === 'undefined') return 'http://localhost:5000';
  const envUrl = import.meta?.env?.VITE_REALTIME_URL;
  if (envUrl) return String(envUrl).replace(/\/+$/, '');
  if (window.location.hostname.endsWith('vercel.app')) {
    return DEFAULT_HF_BACKEND;
  }
  return window.location.origin;
}

export function getRealtimeWsBase() {
  const httpBase = getRealtimeHttpBase();
  return httpBase.replace(/^http:/, 'ws:').replace(/^https:/, 'wss:');
}

export function apiUrl(path = '') {
  const cleanPath = String(path).startsWith('/') ? path : `/${path}`;
  return `${getRealtimeHttpBase()}${cleanPath}`;
}
