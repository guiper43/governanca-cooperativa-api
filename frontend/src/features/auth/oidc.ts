import { InMemoryWebStorage, UserManager, WebStorageStateStore } from 'oidc-client-ts';
import type { AppConfig } from '../../shared/config';

export function criarOidc(config: Extract<AppConfig, { mode: 'oidc' }>) {
  return new UserManager({
    authority: config.authority, client_id: config.clientId, scope: config.scope,
    redirect_uri: config.redirectUri, popup_redirect_uri: config.redirectUri,
    response_type: 'code', response_mode: 'query', disablePKCE: false,
    automaticSilentRenew: false, loadUserInfo: false, monitorSession: false,
    userStore: new WebStorageStateStore({ store: new InMemoryWebStorage() }),
    stateStore: new WebStorageStateStore({ store: new InMemoryWebStorage() }),
  });
}

