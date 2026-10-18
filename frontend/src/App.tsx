import { useEffect } from 'react';
import { Link, Route, Routes, useLocation } from 'react-router';
import { AuthPanel, AuthProvider, useAuth } from './features/auth/AuthProvider';
import { config as defaultConfig } from './shared/config';
import type { AppConfig } from './shared/config';
import { SessionProvider } from './shared/SessionProvider';
import { HomePage } from './features/pautas/HomePage';
import { PautaPage } from './features/pautas/PautaPage';
import { PautaForm } from './features/pautas/PautaForm';

function RouteFocus() {
  const { pathname } = useLocation();
  const { session } = useAuth();
  useEffect(() => {
    document.querySelector<HTMLElement>('main h1')?.focus();
    document.title = pathname === '/' ? 'Governança Cooperativa' : pathname === '/pautas/nova' ? 'Nova pauta · Governança Cooperativa' : 'Pauta · Governança Cooperativa';
  }, [pathname, session?.revision]);
  return null;
}
function Shell() {
  const auth = useAuth();
  const location = useLocation();
  const knownRoute = location.pathname === '/' || /^\/pautas\/[^/]+\/?$/.test(location.pathname);
  return <>
    <a className="skip-link" href="#conteudo">Pular para o conteúdo</a>
    {auth.config.mode === 'mock' && <div className="mock-banner"><strong>DEMONSTRAÇÃO</strong> Dados e identidades simulados. Nenhum voto real é registrado.</div>}
    <header className="site-header"><div className="header-inner">
      <Link to="/" className="brand" aria-label="Governança Cooperativa — início"><span className="brand-mark" aria-hidden="true">gc</span>
        <span>Governança<strong>Cooperativa</strong></span></Link>
      <nav aria-label="Navegação principal"><Link to="/" aria-current={location.pathname === '/' ? 'page' : undefined}>Início</Link>
        {auth.session?.identidade.papeis.includes('ADMIN') && <Link to="/pautas/nova" aria-current={location.pathname === '/pautas/nova' ? 'page' : undefined}>Nova pauta</Link>}</nav>
      <div className="account">
        {auth.session && <><span className="role-label">{auth.session.identidade.papeis.map(papel => papel === 'ADMIN' ? 'Administrador' : 'Cooperado').join(' + ') || 'Sem papel habilitado'}</span>
          {auth.config.mode === 'mock' && <><label className="sr-only" htmlFor="perfil">Trocar perfil fictício</label>
            <select id="perfil" value={auth.session.identidade.papeis.length === 2 ? 'AMBOS' : auth.session.identidade.papeis[0]}
              onChange={e => auth.entrarMock(e.target.value)}>
              <option value="ADMIN">Administrador</option><option value="COOPERADO">Cooperado</option><option value="AMBOS">Ambos os papéis</option>
            </select></>}
          <button type="button" className="text-button" onClick={auth.sair}>Sair</button></>}
      </div>
    </div></header>
    <main id="conteudo" tabIndex={-1}>
      {auth.notice && <p className="notice" role="status">{auth.notice}</p>}
      {location.pathname === '/auth/callback' ? <section className="card"><h1 tabIndex={-1}>Retorne à janela principal</h1><p>A conclusão da autenticação é feita na janela de origem.</p><Link to="/">Ir ao início</Link></section> :
        auth.session ? <SessionProvider key={auth.session.revision}>
          <Routes><Route path="/" element={<HomePage />} /><Route path="/pautas/nova" element={<PautaForm />} />
            <Route path="/pautas/:pautaId" element={<PautaPage key={location.pathname} />} />
            <Route path="*" element={<NotFound />} /></Routes>
        </SessionProvider> : !knownRoute ? <NotFound /> :
          <div className="signed-out"><section><p className="eyebrow">ESPAÇO DE PARTICIPAÇÃO</p><h1 tabIndex={-1}>Sua cooperativa.<br /><span>Decisões em conjunto.</span></h1>
            <p className="lead">Um espaço para consultar propostas, participar das votações e acompanhar decisões.</p></section><AuthPanel /></div>}
      <RouteFocus />
    </main>
    <footer className="site-footer"><span>Governança Cooperativa</span><span>Participação com responsabilidade.</span></footer>
  </>;
}
function NotFound() {
  return <section className="card"><p className="eyebrow">PÁGINA NÃO ENCONTRADA</p><h1 tabIndex={-1}>Vamos voltar ao início?</h1>
    <p>Este endereço não corresponde a uma página da aplicação.</p><Link to="/">Voltar ao início</Link></section>;
}
export function App({ config = defaultConfig }: { config?: AppConfig }) {
  return <AuthProvider config={config}><Shell /></AuthProvider>;
}

