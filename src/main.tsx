import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
// Base styles first: each layout's stylesheet comes in with its component
// and must load after these so it can override them.
import './styles/base.css';
import { App } from './App';
import { settleAfterReload } from './lib/update';

settleAfterReload();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter basename="/stonehouse">
      <App />
    </BrowserRouter>
  </StrictMode>,
);
