import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

// Pas de <StrictMode> volontairement : en dev il double les lectures Firestore (quota gratuit).
createRoot(document.getElementById('root') as HTMLElement).render(<App />);
