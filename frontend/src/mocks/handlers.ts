import { http, HttpResponse } from 'msw';
import { isRecord } from '../shared/contracts';
import type { PautaResponse, ResultadoResponse, SessaoResponse } from '../shared/contracts';

export const mockApiUrl = 'http://localhost:3000/mock-api';
export const pautaAbertaId = '11111111-1111-1111-1111-111111111111';
export const pautaSemSessaoId = '22222222-2222-2222-2222-222222222222';
export const pautaEncerradaId = '33333333-3333-3333-3333-333333333333';
const pautas = new Map<string, PautaResponse>();
const sessoes = new Map<string, { response: SessaoResponse; fechamento: number }>();
const resultados = new Map<string, { sim: number; nao: number }>();
const participacoes = new Set<string>();
function nominal(time: number) { return new Date(time).toISOString().slice(0, 19); }
function criarSessao(pautaId: string, duracao: number) {
  const now = Date.now();
  const fechamento = now + duracao * 60000;
  const response = { id: crypto.randomUUID(), pautaId, dataAbertura: nominal(now), dataFechamento: nominal(fechamento) };
  sessoes.set(pautaId, { response, fechamento });
  return response;
}
export function resetMockData() {
  pautas.clear(); sessoes.clear(); resultados.clear(); participacoes.clear();
  pautas.set(pautaAbertaId, { id: pautaAbertaId, descricao: 'Ampliação do programa de capacitação dos cooperados' });
  pautas.set(pautaSemSessaoId, { id: pautaSemSessaoId, descricao: 'Revisão do calendário de assembleias' });
  pautas.set(pautaEncerradaId, { id: pautaEncerradaId, descricao: 'Proposta encerrada sem participação' });
  criarSessao(pautaAbertaId, 60);
  criarSessao(pautaEncerradaId, -1);
}
resetMockData();
function erro(status: number, codigo: string) {
  return HttpResponse.json({ codigo, mensagem: 'Resposta simulada', timestamp: nominal(Date.now()), path: '/v1/pautas' }, { status });
}
function autorizar(request: Request, papel?: 'ADMIN' | 'COOPERADO') {
  const token = request.headers.get('Authorization');
  const ambos = token === 'Bearer mock-ambos';
  const admin = token === 'Bearer mock-admin';
  const cooperado = token === 'Bearer mock-cooperado';
  if (!ambos && !admin && !cooperado) return erro(401, 'NAO_AUTENTICADO');
  if (papel === 'ADMIN' && !admin && !ambos || papel === 'COOPERADO' && !cooperado && !ambos)
    return erro(403, 'ACESSO_NEGADO');
  return null;
}
export const handlers = [
  http.get(mockApiUrl + '/v1/pautas/:pautaId', ({ request, params }) => {
    const denied = autorizar(request); if (denied) return denied;
    const pauta = pautas.get(String(params.pautaId));
    return pauta ? HttpResponse.json(pauta) : erro(404, 'NOT_FOUND');
  }),
  http.post(mockApiUrl + '/v1/pautas', async ({ request }) => {
    const denied = autorizar(request, 'ADMIN'); if (denied) return denied;
    const data: unknown = await request.json();
    if (!isRecord(data) || typeof data.descricao !== 'string' || !data.descricao.trim() || data.descricao.length > 500)
      return erro(400, 'VALIDACAO');
    const pauta = { id: crypto.randomUUID(), descricao: data.descricao };
    pautas.set(pauta.id, pauta); return HttpResponse.json(pauta, { status: 201 });
  }),
  http.post(mockApiUrl + '/v1/pautas/:pautaId/sessoes', async ({ request, params }) => {
    const denied = autorizar(request, 'ADMIN'); if (denied) return denied;
    const pautaId = String(params.pautaId);
    if (!pautas.has(pautaId)) return erro(404, 'NOT_FOUND');
    if (sessoes.has(pautaId)) return erro(409, 'CONFLICT');
    const data: unknown = await request.json();
    const duracao = isRecord(data) ? data.duracaoMinutos ?? 1 : 1;
    if (typeof duracao !== 'number' || !Number.isInteger(duracao) || duracao < 1 || duracao > 10080)
      return erro(422, 'REGRA_DE_NEGOCIO');
    return HttpResponse.json(criarSessao(pautaId, duracao), { status: 201 });
  }),
  http.get(mockApiUrl + '/v1/pautas/:pautaId/resultado', ({ request, params }) => {
    const denied = autorizar(request); if (denied) return denied;
    const pautaId = String(params.pautaId);
    if (!pautas.has(pautaId)) return erro(404, 'NOT_FOUND');
    const sessao = sessoes.get(pautaId);
    if (!sessao) return erro(404, 'NOT_FOUND');
    let result: ResultadoResponse;
    if (sessao.fechamento > Date.now()) result = { pautaId, status: 'EM_ANDAMENTO', totalSim: null, totalNao: null };
    else {
      const { sim = 0, nao = 0 } = resultados.get(pautaId) ?? {};
      result = { pautaId, totalSim: sim, totalNao: nao, status: sim > nao ? 'APROVADA' : sim < nao ? 'REPROVADA' : 'EMPATE' };
    }
    return HttpResponse.json(result);
  }),
  http.post(mockApiUrl + '/v1/pautas/:pautaId/votos', async ({ request, params }) => {
    const denied = autorizar(request, 'COOPERADO'); if (denied) return denied;
    const pautaId = String(params.pautaId);
    const data: unknown = await request.json();
    if (!isRecord(data) || data.associadoId !== '12345678901') return erro(403, 'ACESSO_NEGADO');
    if (data.votoEscolha !== 'SIM' && data.votoEscolha !== 'NAO') return erro(400, 'VALIDACAO');
    const sessao = sessoes.get(pautaId);
    if (!sessao) return erro(404, 'NOT_FOUND');
    if (sessao.fechamento <= Date.now() || participacoes.has(pautaId)) return erro(422, 'REGRA_DE_NEGOCIO');
    participacoes.add(pautaId);
    const totals = resultados.get(pautaId) ?? { sim: 0, nao: 0 };
    if (data.votoEscolha === 'SIM') totals.sim++; else totals.nao++;
    resultados.set(pautaId, totals);
    return HttpResponse.json({ protocolo: crypto.randomUUID(), pautaId, status: 'REGISTRADO' }, { status: 201 });
  }),
];

