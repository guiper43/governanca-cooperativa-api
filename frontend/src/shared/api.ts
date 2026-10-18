import { HttpClient } from './http';
import { lerPauta, lerResultado, lerSessao, lerVoto } from './contracts';
import type { PautaRequest, SessaoRequest, VotoRequest } from './contracts';

export function criarApi(client: HttpClient) {
  const path = (pautaId: string) => '/v1/pautas/' + encodeURIComponent(pautaId);
  function conferirPauta<T extends { pautaId: string }>(pautaId: string, parse: (data: unknown) => T) {
    return (data: unknown) => {
      const result = parse(data);
      if (result.pautaId.toLowerCase() !== pautaId.toLowerCase()) throw new Error('Pauta divergente');
      return result;
    };
  }
  return {
    buscarPauta: (pautaId: string) => client.request(path(pautaId), 'GET', (data) => {
      const pauta = lerPauta(data);
      if (pauta.id.toLowerCase() !== pautaId.toLowerCase()) throw new Error('Pauta divergente');
      return pauta;
    }),
    criarPauta: (request: PautaRequest) => client.request('/v1/pautas', 'POST', lerPauta, request),
    abrirSessao: (pautaId: string, request: SessaoRequest) =>
      client.request(path(pautaId) + '/sessoes', 'POST', conferirPauta(pautaId, lerSessao), request),
    registrarVoto: (pautaId: string, request: VotoRequest) =>
      client.request(path(pautaId) + '/votos', 'POST', conferirPauta(pautaId, lerVoto), request),
    consultarResultado: (pautaId: string) =>
      client.request(path(pautaId) + '/resultado', 'GET', conferirPauta(pautaId, lerResultado)),
  };
}
export type Api = ReturnType<typeof criarApi>;

