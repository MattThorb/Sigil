import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource/cinzel/500.css';
import '@fontsource/cinzel/700.css';
import './styles.css';
import App from './App';
import { seedIfEmpty } from './db';
import { startSync } from './sync';
import { registerSW } from 'virtual:pwa-register';

registerSW({ immediate: true });

seedIfEmpty().finally(() => startSync());

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
