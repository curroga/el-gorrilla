import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles/tokens.css';
import './index.css';
import App from './App';

import { BrowserRouter } from 'react-router';
import { AuthWrapper } from './context/auth.context';
import { ThemeWrapper } from './context/theme.context';
import { OPCIONES_ROUTER } from './utils/router';

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <ThemeWrapper>
    <BrowserRouter {...OPCIONES_ROUTER}>
      <AuthWrapper>
        <App />
      </AuthWrapper>
    </BrowserRouter>
  </ThemeWrapper>
);
