import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { PropsWithChildren } from 'react';
import { useAuth } from '../features/auth/AuthProvider';
import { criarApi } from './api';
import type { Api } from './api';
import { HttpClient } from './http';

type RegistroLocal = 'ENVIO_INCERTO' | 'REGISTRADO';
interface SessionContextValue {
  api: Api;
  registros: ReadonlyMap<string, RegistroLocal>;
  marcarRegistro: (pautaId: string, registro: RegistroLocal) => void;
  limparRegistro: (pautaId: string) => void;
}
const SessionContext = createContext<SessionContextValue | null>(null);
export function SessionProvider({ children }: PropsWithChildren) {
  const { session, config, invalidar } = useAuth();
  const [registros, setRegistros] = useState<ReadonlyMap<string, RegistroLocal>>(new Map());
  const client = useMemo(() => {
    if (!session || config.mode === 'unavailable') throw new Error('Sessão autenticada necessária');
    return new HttpClient(config.apiUrl, session.token, () => invalidar(session.revision));
  }, [session, config, invalidar]);
  const api = useMemo(() => criarApi(client), [client]);
  useEffect(() => () => client.dispose(), [client]);
  const marcarRegistro = (pautaId: string, registro: RegistroLocal) =>
    setRegistros(current => new Map(current).set(pautaId, registro));
  const limparRegistro = (pautaId: string) => setRegistros(current => {
    const next = new Map(current); next.delete(pautaId); return next;
  });
  return <SessionContext.Provider value={{ api, registros, marcarRegistro, limparRegistro }}>{children}</SessionContext.Provider>;
}
export function useSession() {
  const context = useContext(SessionContext);
  if (!context) throw new Error('SessionProvider ausente');
  return context;
}

