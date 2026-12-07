import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './fonts.css';
import './tokens.css';
import './styles.css';
import App from './App';
import { MotionRoot } from './components/motion';

createRoot(document.getElementById('root')!).render(<StrictMode><MotionRoot><App /></MotionRoot></StrictMode>);
