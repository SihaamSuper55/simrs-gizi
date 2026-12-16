import React from 'react';
import { createRoot } from 'react-dom/client';
import AuthGate from './components/AuthGate.jsx';
import logoUrl from './assets/logo-tekdok-192.png';
import './styles.css';

// Favicon + home-screen icon from the bundled logo (the build is a single HTML file,
// so the icon reuses the inlined logo instead of a separate file).
for (const rel of ['icon', 'apple-touch-icon']) {
  const link = document.querySelector(`link[rel='${rel}']`) || document.head.appendChild(document.createElement('link'));
  link.rel = rel;
  link.type = 'image/png';
  link.href = logoUrl;
}


const root = createRoot(document.getElementById('root'));

root.render(
  <React.StrictMode>
    <AuthGate />
  </React.StrictMode>,
);
