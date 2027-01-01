import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { ExtensionAuthBridge } from './components/ExtensionAuthBridge';

const isExtAuth = new URLSearchParams(window.location.search).get('ext_auth') === '1';

createRoot(document.getElementById('root')!).render(
  <StrictMode>{isExtAuth ? <ExtensionAuthBridge /> : <App />}</StrictMode>
);
