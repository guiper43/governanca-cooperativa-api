import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { PropsWithChildren } from 'react';
import type { AppConfig } from '../../shared/config';
import { lerIdentidade } from './identity';
import type { AuthSession, Papel } from './identity';
import { criarOidc } from './oidc';

interface AuthContextValue {
  config: AppConfig;
  session: AuthSession | null;
  notice: string;
  busy: boolean;
  entrarToken: (token: string) => void;
  entrarMock: (papel: string) => void;
  entrarOidc: () => Promise<void>;
  sair: () => void;
  invalidar: (revision: number) => void;
}
const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ config, children }: PropsWithChildren<{ config: AppConfig }>) {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const generation = useRef(0);
  const loginPending = useRef(false);
  const oidc = useMemo(() => config.mode === 'oidc' ? criarOidc(config) : null, [config]);
  const invalidar = useCallback((revision: number) => {
    setSession(current => current?.revision === revision ? null : current);
    if (generation.current === revision) {
      generation.current++;
      setNotice('Sua sessão não é válida. Autentique-se novamente.');
      void oidc?.removeUser();
    }
  }, [oidc]);

  useEffect(() => {
    if (!oidc) return;
    const expirar = () => invalidar(generation.current);
    oidc.events.addAccessTokenExpired(expirar);
    if (window.location.pathname === '/auth/callback') {
      void oidc.signinPopupCallback().catch(() => {
        setNotice('Não foi possível completar a autenticação. Volte à janela principal para tentar novamente.');
      }).finally(() => window.history.replaceState(null, '', '/auth/callback'));
    }
    return () => { oidc.events.removeAccessTokenExpired(expirar); };
  }, [oidc, invalidar]);

  function entrarToken(value: string) {
    if (config.mode !== 'token') return;
    const token = value.trim().replace(/^Bearer\s+/i, '');
    const identidade = lerIdentidade(token);
    generation.current++;
    setSession({ token, identidade, revision: generation.current });
    setNotice('');
  }
  function entrarMock(papel: string) {
    if (config.mode !== 'mock' || !['ADMIN', 'COOPERADO', 'AMBOS'].includes(papel)) return;
    const papeis: Papel[] = papel === 'AMBOS' ? ['ADMIN', 'COOPERADO'] : papel === 'ADMIN' ? ['ADMIN'] : ['COOPERADO'];
    generation.current++;
    setSession({ token: 'mock-' + papel.toLowerCase(), revision: generation.current,
      identidade: { subject: '12345678901', papeis } });
    setNotice('');
  }
  async function entrarOidc() {
    if (!oidc || loginPending.current) return;
    loginPending.current = true;
    setBusy(true);
    setNotice('');
    const revision = ++generation.current;
    try {
      const user = await oidc.signinPopup();
      const identidade = lerIdentidade(user.access_token);
      if (generation.current === revision) setSession({ token: user.access_token, identidade, revision });
    } catch {
      if (generation.current === revision)
        setNotice('Autenticação não concluída. Verifique o provedor, as permissões de pop-up e a compatibilidade do access token JWT.');
      await oidc.removeUser();
    } finally {
      loginPending.current = false;
      setBusy(false);
    }
  }
  function sair() {
    generation.current++;
    setSession(null);
    setNotice('Sessão local encerrada. Os dados em memória foram limpos.');
    void oidc?.removeUser();
  }
  return <AuthContext.Provider value={{ config, session, notice, busy, entrarToken, entrarMock, entrarOidc, sair, invalidar }}>
    {children}
  </AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('AuthProvider ausente');
  return context;
}

export function AuthPanel() {
  const auth = useAuth();
  const [token, setToken] = useState('');
  const [error, setError] = useState('');
  if (auth.config.mode === 'unavailable')
    return <section className="card auth-card"><p className="eyebrow">CONEXÃO COM A API</p><h2>Configuração necessária</h2>
      <p>{auth.config.reason}</p><p>Consulte o README do frontend. Nenhum dado simulado foi carregado.</p></section>;
  return <section className="card auth-card" aria-labelledby="auth-title">
    <p className="eyebrow">ACESSO À COOPERATIVA</p><h2 id="auth-title">Identifique-se para continuar</h2>
    <p>O acesso às pautas exige autenticação. As ações disponíveis dependem dos seus papéis.</p>
    {auth.config.mode === 'mock' && <div className="stack">
      <label htmlFor="perfil-inicial">Perfil fictício</label>
      <select id="perfil-inicial" defaultValue="" onChange={e => auth.entrarMock(e.target.value)}>
        <option value="" disabled>Selecione um perfil</option><option value="ADMIN">Administrador</option>
        <option value="COOPERADO">Cooperado</option><option value="AMBOS">Administrador e cooperado</option>
      </select><p className="hint">Perfis e dados desta demonstração são simulados.</p>
    </div>}
    {auth.config.mode === 'token' && <form onSubmit={e => {
      e.preventDefault(); const value = token; setToken(''); setError('');
      try { auth.entrarToken(value); } catch { setError('Token inválido, expirado ou sem identidade legível. Informe um JWT válido.'); }
    }}>
      <label htmlFor="token">Bearer token de desenvolvimento</label>
      <textarea id="token" value={token} onChange={e => setToken(e.target.value)} required
        autoComplete="off" autoCapitalize="off" spellCheck={false} aria-describedby="token-help token-error" />
      <p id="token-help" className="hint">Mantido somente em memória. A leitura das claims não valida a autorização; a API faz essa verificação.</p>
      <p id="token-error" role={error ? 'alert' : undefined}>{error}</p>
      <button type="submit">Entrar com token</button>
    </form>}
    {auth.config.mode === 'oidc' && <button onClick={() => void auth.entrarOidc()} disabled={auth.busy}>
      {auth.busy ? 'Autenticando…' : 'Entrar com o provedor'}
    </button>}
  </section>;
}

