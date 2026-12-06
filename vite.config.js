import { defineConfig, createLogger } from 'vite';
import react from '@vitejs/plugin-react';

const logger = createLogger();
const origError = logger.error.bind(logger);
logger.error = (msg, options) => {
  if (
    typeof msg === 'string' &&
    msg.includes('ws proxy socket error') &&
    (!options?.error || ['ECONNABORTED', 'ECONNRESET', 'EPIPE'].includes(options.error.code))
  ) {
    return;
  }
  origError(msg, options);
};

const suppressProxyErrors = (proxy) => {
  proxy.on('error', () => {});
  proxy.on('open', (proxySocket) => {
    proxySocket.on('error', () => {});
  });
  proxy.on('proxyReqWs', (_proxyReq, _req, socket) => {
    socket.on('error', () => {});
  });
};

export default defineConfig({
  customLogger: logger,
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    allowedHosts: true,
    cors: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:5000',
        changeOrigin: true,
        configure: suppressProxyErrors
      },
      '/uploads': {
        target: 'http://127.0.0.1:5000',
        changeOrigin: true,
        configure: suppressProxyErrors
      },
      '/socket.io': {
        target: 'http://127.0.0.1:5000',
        ws: true,
        changeOrigin: true,
        configure: suppressProxyErrors
      },
      '/yjs': {
        target: 'http://127.0.0.1:5000',
        ws: true,
        changeOrigin: true,
        configure: suppressProxyErrors
      },
      '/aura-live': {
        target: 'http://127.0.0.1:5000',
        ws: true,
        changeOrigin: true,
        configure: suppressProxyErrors
      }
    }
  }
});
