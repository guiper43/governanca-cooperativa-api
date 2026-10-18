import { isRecord } from '../../shared/contracts';
export type Papel = 'ADMIN' | 'COOPERADO';
export interface Identidade { subject: string; papeis: Papel[] }
export interface AuthSession { token: string; identidade: Identidade; revision: number }

export function lerIdentidade(token: string): Identidade {
  const parts = token.split('.');
  if (parts.length !== 3 || !parts[1]) throw new Error('Informe um JWT válido.');
  let claims: unknown;
  try {
    const segment = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(segment.padEnd(Math.ceil(segment.length / 4) * 4, '='));
    claims = JSON.parse(new TextDecoder().decode(Uint8Array.from(binary, char => char.charCodeAt(0))));
  } catch { throw new Error('Não foi possível ler as informações do token.'); }
  if (!isRecord(claims) || typeof claims.sub !== 'string' || !claims.sub.trim())
    throw new Error('O token não possui uma identidade utilizável.');
  if (typeof claims.exp === 'number' && claims.exp * 1000 <= Date.now())
    throw new Error('O token informado expirou.');
  const roles: unknown[] = Array.isArray(claims.roles) ? claims.roles : [];
  const realmRoles: unknown[] = isRecord(claims.realm_access) && Array.isArray(claims.realm_access.roles)
    ? claims.realm_access.roles : [];
  const normalized = [...roles, ...realmRoles].filter((role): role is string => typeof role === 'string')
    .map(role => role.startsWith('ROLE_') ? role.slice(5) : role.toUpperCase());
  const papeis: Papel[] = [];
  if (normalized.includes('ADMIN')) papeis.push('ADMIN');
  if (normalized.includes('COOPERADO')) papeis.push('COOPERADO');
  return { subject: claims.sub, papeis };
}

