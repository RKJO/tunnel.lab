import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { No3D, canDraw3D } from './ui/No3D.jsx';
import './styles/tokens.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {canDraw3D() ? <App /> : <No3D />}
  </React.StrictMode>
);
