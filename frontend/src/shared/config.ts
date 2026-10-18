export type AppConfig =
  | { mode: 'mock'; apiUrl: string }
  | { mode: 'token'; apiUrl: string }
  | { mode: 'oidc'; apiUrl: string; authority: string; clientId: string; scope: string; redirectUri: string }
  | { mode: 'unavailable'; reason: string };

type Environment = Readonly<Record<string, string | boolean | undefined>>;

function httpUrl(value: unknown, production: boolean): value is string {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    return !url.username && !url.password && !url.search && !url.hash &&
      (url.protocol === 'https:' || (!production && url.protocol === 'http:'));
  } catch { return false; }
}

export function resolveConfig(env: Environment): AppConfig {
  const development = env.DEV === true;
  const mode = env.VITE_AUTH_MODE ?? 'real';
  if (mode === 'mock') {
    return development
      ? { mode: 'mock', apiUrl: 'http://localhost:3000/mock-api' }
      : { mode: 'unavailable', reason: 'O modo simulado é permitido somente em desenvolvimento e testes.' };
  }
  if (!httpUrl(env.VITE_API_URL, !development)) {
    return { mode: 'unavailable', reason: 'Configure VITE_API_URL com a URL da API (HTTPS em produção).' };
  }
  const apiUrl = env.VITE_API_URL.replace(/\/$/, '');
  if (mode === 'token' && development && env.VITE_ALLOW_DEV_TOKEN === 'true') return { mode, apiUrl };
  if (mode === 'oidc' && httpUrl(env.VITE_OIDC_AUTHORITY, !development) &&
      httpUrl(env.VITE_OIDC_REDIRECT_URI, !development) &&
      typeof env.VITE_OIDC_CLIENT_ID === 'string' && env.VITE_OIDC_CLIENT_ID.trim() &&
      typeof env.VITE_OIDC_SCOPE === 'string' && env.VITE_OIDC_SCOPE.split(/\s+/).includes('openid') &&
      env.VITE_OIDC_IDENTITY_COMPATIBLE === 'true') {
    return { mode, apiUrl, authority: env.VITE_OIDC_AUTHORITY, clientId: env.VITE_OIDC_CLIENT_ID,
      scope: env.VITE_OIDC_SCOPE, redirectUri: env.VITE_OIDC_REDIRECT_URI };
  }
  return { mode: 'unavailable', reason: 'Autenticação real não configurada. Configure OIDC e confirme a compatibilidade do token com a API. A entrada manual de token exige modo token, desenvolvimento e autorização explícita na configuração.' };
}

export const config = resolveConfig(import.meta.env);

