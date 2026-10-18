import { describe, expect, it, vi } from 'vitest';
import { formatarData, isUuid, lerResultado, lerVoto } from '../shared/contracts';
import { resolveConfig } from '../shared/config';
import { lerIdentidade } from '../features/auth/identity';
import { criarOidc } from '../features/auth/oidc';
const pautaId = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
describe('contratos e identidade', () => {
  it('aceita UUID sem restringir a versão e rejeita caminhos arbitrários', () => {
    expect(isUuid(pautaId)).toBe(true);
    expect(isUuid('00000000-0000-0000-0000-000000000000')).toBe(true);
    expect(isUuid('../votos')).toBe(false);
  });
  it('preserva horário nominal sem conversão de fuso', () => {
    expect(formatarData('2026-10-18T10:35:12.123456')).toBe('18/10/2026 às 10:35:12.123456');
  });
  it('distingue totais nulos de zeros e recusa contratos inconsistentes', () => {
    expect(lerResultado({ pautaId, status: 'EM_ANDAMENTO', totalSim: null, totalNao: null }).totalSim).toBeNull();
    expect(lerResultado({ pautaId, status: 'EMPATE', totalSim: 0, totalNao: 0 }).totalSim).toBe(0);
    expect(() => lerResultado({ pautaId, status: 'EM_ANDAMENTO', totalSim: 1, totalNao: 0 })).toThrow();
    expect(() => lerResultado({ pautaId, status: 'APROVADA', totalSim: -1, totalNao: 0 })).toThrow();
    expect(() => lerVoto({ pautaId, status: 'REGISTRADO' })).toThrow();
  });
  it('lê somente os papéis suportados pelo conversor atual do backend', () => {
    const token = 'header.' + btoa(JSON.stringify({ sub: '12345678901', roles: ['admin'], realm_access: { roles: ['ROLE_COOPERADO'] } })) + '.test';
    expect(lerIdentidade(token).papeis).toEqual(['ADMIN', 'COOPERADO']);
    expect(() => lerIdentidade('invalid')).toThrow();
    expect(() => lerIdentidade('h.' + btoa(JSON.stringify({ sub: 'x', exp: 1 })) + '.s')).toThrow();
  });
});
describe('modos explícitos', () => {
  it('não usa mocks nem token manual em produção ou como fallback', () => {
    expect(resolveConfig({}).mode).toBe('unavailable');
    expect(resolveConfig({ DEV: false, VITE_AUTH_MODE: 'mock' }).mode).toBe('unavailable');
    expect(resolveConfig({ DEV: true, VITE_AUTH_MODE: 'mock' }).mode).toBe('mock');
    expect(resolveConfig({ DEV: true, VITE_AUTH_MODE: 'token', VITE_API_URL: 'http://localhost:8080' }).mode).toBe('unavailable');
    expect(resolveConfig({ DEV: false, VITE_AUTH_MODE: 'token', VITE_ALLOW_DEV_TOKEN: 'true', VITE_API_URL: 'https://api.example.test' }).mode).toBe('unavailable');
    expect(resolveConfig({ DEV: true, VITE_AUTH_MODE: 'token', VITE_ALLOW_DEV_TOKEN: 'true', VITE_API_URL: 'http://localhost:8080' }).mode).toBe('token');
  });
  it('OIDC exige configuração completa e usa PKCE com armazenamento em memória', async () => {
    const env = { DEV: false, VITE_AUTH_MODE: 'oidc', VITE_API_URL: 'https://api.example.test',
      VITE_OIDC_AUTHORITY: 'https://id.example.test', VITE_OIDC_CLIENT_ID: 'cooperativa',
      VITE_OIDC_SCOPE: 'openid', VITE_OIDC_REDIRECT_URI: 'https://app.example.test/auth/callback',
      VITE_OIDC_IDENTITY_COMPATIBLE: 'true' };
    expect(resolveConfig({ ...env, VITE_OIDC_IDENTITY_COMPATIBLE: 'false' }).mode).toBe('unavailable');
    const config = resolveConfig(env);
    expect(config.mode).toBe('oidc');
    if (config.mode !== 'oidc') throw new Error('Configuração inesperada');
    const manager = criarOidc(config);
    expect(manager.settings.response_type).toBe('code');
    expect(manager.settings.disablePKCE).toBe(false);
    const local = vi.spyOn(Storage.prototype, 'setItem');
    await manager.settings.userStore.set('test', 'value');
    await manager.settings.stateStore.set('test', 'state');
    expect(local).not.toHaveBeenCalled();
  });
});

