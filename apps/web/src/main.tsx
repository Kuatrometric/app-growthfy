// Punto de entrada: estilos compartidos, tema y montaje. Nada de lógica acá.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@growthfy/ui/devlog.js';   // primero: así registra también los errores del arranque
import { startTheme } from './lib/theme.ts';
import '../../../packages/ui/src/tokens.css';
import '../../../packages/ui/src/base.css';
import '../../../packages/ui/src/components.css';
import '../../../packages/ui/src/shell.css';
import '../../../packages/ui/src/patterns.css';
import '../../../packages/ui/src/states.css';
import '../../../packages/ui/src/responsive.css';
import '../../../packages/ui/src/billing.css';
import './app/app.css';
import { App } from './app/index.tsx';

startTheme();
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
