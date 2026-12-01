import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import 'leaflet/dist/leaflet.css';
import './index.css';
import App from './App';
import { LangProvider } from './lib/i18n';
import { SessionProvider } from './lib/session';
import { ToastProvider } from './lib/toast';

// the saved copy of the app is only for the built site; it would get in the way during development
if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register('/sw.js').catch(() => {});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <ToastProvider>
        <LangProvider>
          <SessionProvider>
            <App />
          </SessionProvider>
        </LangProvider>
      </ToastProvider>
    </BrowserRouter>
  </React.StrictMode>,
);
