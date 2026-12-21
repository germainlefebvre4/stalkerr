import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.tsx';
import './i18n';
import '@fontsource/jetbrains-mono/latin-400.css';
import '@fontsource/jetbrains-mono/latin-500.css';
import './fonts.css';
import './index.css';
import './playlist.css';
import './arr.css';
import './downloads.css';
import './errors.css';
import './home.css';
import './logs.css';
import './settings.css';
import './dialogs.css';
import './ratings.css';
import './suggestions.css';
import { initAuthSessionRecovery } from './services/authSession';

initAuthSessionRecovery();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
