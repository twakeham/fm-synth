import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono';
import '@/ui/theme/theme.css';
import '@/ui/theme/global.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '@/app/App';

const root = document.getElementById('root');
if (!root) throw new Error('Root element #root not found');

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
