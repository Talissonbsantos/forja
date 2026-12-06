import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/archivo/wdth.css';
import './estilos.css';
import { App } from './App';
import { pedirArmazenamentoPersistente } from './db';
import { manterAtualizada } from './atualizar';

pedirArmazenamentoPersistente();
manterAtualizada();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
