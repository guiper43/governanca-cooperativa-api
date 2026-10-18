import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { App } from './App';
import { config } from './shared/config';
import './styles.css';

async function start() {
  if (import.meta.env.DEV && config.mode === 'mock') {
    const { worker } = await import('./mocks/browser');
    await worker.start({ quiet: true, onUnhandledRequest(request, print) {
      if (request.url.includes('/mock-api/')) print.error();
    } });
  }
  createRoot(document.getElementById('root')!).render(<BrowserRouter><App /></BrowserRouter>);
}
void start().catch(() => {
  const root = document.getElementById('root');
  if (root) {
    const message = document.createElement('p');
    message.setAttribute('role', 'alert');
    message.textContent = 'Não foi possível iniciar a aplicação. Verifique a configuração. Nenhuma API alternativa foi acionada.';
    root.append(message);
  }
});

