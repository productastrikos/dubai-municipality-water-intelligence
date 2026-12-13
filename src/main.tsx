import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/lexend-deca/latin-400.css';
import '@fontsource/lexend-deca/latin-500.css';
import '@fontsource/lexend-deca/latin-600.css';
import '@fontsource/lexend-deca/latin-700.css';
import '@fontsource/lato/latin-300.css';
import '@fontsource/lato/latin-400.css';
import '@fontsource/lato/latin-700.css';
import '@fontsource/lato/latin-900.css';
import './theme.css';
import './additions.css';
import App from './App';
import { useStore } from './store';

document.body.dataset.theme = useStore.getState().theme;
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
