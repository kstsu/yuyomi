/**
 * Entry of the mini window (quick review, look up). It must stay small: it does not import the app, the store or
 * the language modules, only the shared look (fonts, tokens, styles) and what it needs to show one card or word.
 */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../fonts.css';
import '../tokens.css';
import '../styles.css';
import './mini.css';
import { IconContext } from '../components/icons';
import { MotionRoot } from '../components/motion';
import { MiniApp } from './MiniApp';

const ICONS = { weight: 'regular', size: '1em', 'aria-hidden': true } as const;

createRoot(document.getElementById('root')!).render(
  <StrictMode><IconContext.Provider value={ICONS}><MotionRoot><MiniApp /></MotionRoot></IconContext.Provider></StrictMode>,
);
