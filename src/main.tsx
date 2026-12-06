import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource/cinzel/500.css';
import '@fontsource/cinzel/700.css';
import './styles.css';
import App from './App';
import { seedIfEmpty } from './db';
import { startSync } from './sync';
import './pwa';
import { trackKeyboard } from './keyboard';

seedIfEmpty().finally(() => startSync());
trackKeyboard();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
