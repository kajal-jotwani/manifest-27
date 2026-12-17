import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/bowlby-one/400.css';
import '@fontsource/special-elite/400.css';
import '@fontsource-variable/caveat/index.css';
import '@fontsource-variable/playfair-display/index.css';
import '@fontsource-variable/playfair-display/wght-italic.css';
import '@fontsource-variable/schibsted-grotesk/index.css';
import './styles/base.css';
import { App } from './App';

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
