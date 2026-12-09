import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './styles/index.css';
import './assets/animations/button-effects.css';
// Design System Stadium : importe APRES index.css pour pouvoir surcharger
// proprement, et traite par le plugin Tailwind (les @apply y sont resolus).
import './styles/design-system.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
