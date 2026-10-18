export interface PautaRequest { descricao: string }
export interface PautaResponse { id: string; descricao: string }
export interface SessaoRequest { duracaoMinutos?: number | null }
export interface SessaoResponse { id: string; pautaId: string; dataAbertura: string; dataFechamento: string }
export type VotoEscolha = 'SIM' | 'NAO';
export interface VotoRequest { associadoId: string; votoEscolha: VotoEscolha }
export interface VotoResponse { protocolo: string; pautaId: string; status: 'REGISTRADO' }
export type ResultadoResponse =
  | { pautaId: string; status: 'EM_ANDAMENTO'; totalSim: null; totalNao: null }
  | { pautaId: string; status: 'APROVADA' | 'REPROVADA' | 'EMPATE'; totalSim: number; totalNao: number };
export interface ApiErrorDto { codigo: string; mensagem: string; timestamp: string; path: string }

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}
const nominalDate = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?$/;
export function formatarData(value: string): string {
  const [data, hora] = value.split('T');
  return data && hora ? data.split('-').reverse().join('/') + ' às ' + hora : value;
}
function invalid(): never { throw new Error('Contrato de resposta inesperado'); }
export function lerPauta(value: unknown): PautaResponse {
  if (!isRecord(value) || !isUuid(value.id) || typeof value.descricao !== 'string') return invalid();
  return { id: value.id, descricao: value.descricao };
}
export function lerSessao(value: unknown): SessaoResponse {
  if (!isRecord(value) || !isUuid(value.id) || !isUuid(value.pautaId) ||
    typeof value.dataAbertura !== 'string' || !nominalDate.test(value.dataAbertura) ||
    typeof value.dataFechamento !== 'string' || !nominalDate.test(value.dataFechamento)) return invalid();
  return { id: value.id, pautaId: value.pautaId, dataAbertura: value.dataAbertura, dataFechamento: value.dataFechamento };
}
export function lerVoto(value: unknown): VotoResponse {
  if (!isRecord(value) || !isUuid(value.protocolo) || !isUuid(value.pautaId) || value.status !== 'REGISTRADO') return invalid();
  return { protocolo: value.protocolo, pautaId: value.pautaId, status: 'REGISTRADO' };
}
export function lerResultado(value: unknown): ResultadoResponse {
  if (!isRecord(value) || !isUuid(value.pautaId)) return invalid();
  if (value.status === 'EM_ANDAMENTO' && value.totalSim === null && value.totalNao === null)
    return { pautaId: value.pautaId, status: value.status, totalSim: null, totalNao: null };
  if ((value.status === 'APROVADA' || value.status === 'REPROVADA' || value.status === 'EMPATE') &&
      typeof value.totalSim === 'number' && Number.isSafeInteger(value.totalSim) && value.totalSim >= 0 &&
      typeof value.totalNao === 'number' && Number.isSafeInteger(value.totalNao) && value.totalNao >= 0)
    return { pautaId: value.pautaId, status: value.status, totalSim: value.totalSim, totalNao: value.totalNao };
  return invalid();
}

