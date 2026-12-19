import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles/tokens.css';
import './index.css';
import App from './App';

import { BrowserRouter } from 'react-router-dom';
import { AuthWrapper } from './context/auth.context';
import { ThemeWrapper } from './context/theme.context';

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <ThemeWrapper>
    <BrowserRouter>
      <AuthWrapper>
        <App />
      </AuthWrapper>
    </BrowserRouter>
  </ThemeWrapper>
);
