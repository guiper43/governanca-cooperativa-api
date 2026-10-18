import { isRecord } from './contracts';

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly codigo: string = '',
    public readonly kind: 'http' | 'network' | 'unexpected' = 'http',
    public readonly retryAt: number | null = null,
  ) { super('Falha na comunicação com a API'); }
}

export function lerRetryAfter(value: string | null, now = Date.now()): number | null {
  if (!value?.trim()) return null;
  if (/^\d+$/.test(value.trim())) {
    const seconds = Number(value);
    const until = now + seconds * 1000;
    return Number.isSafeInteger(until) ? until : null;
  }
  // Aceita HTTP-date, inclusive formatos históricos; rejeita números e datas informais.
  if (!/^(?:[A-Za-z]{3}, |[A-Za-z]+, |[A-Za-z]{3} [A-Za-z]{3} )/.test(value)) return null;
  const date = Date.parse(value);
  return Number.isFinite(date) ? Math.max(now, date) : null;
}

export function mensagemErro(error: unknown): string {
  if (!(error instanceof HttpError)) return 'Não foi possível concluir a operação. Tente novamente mais tarde.';
  if (error.status === 401) return 'Sua sessão não é válida. Autentique-se novamente.';
  if (error.status === 403) return 'Acesso negado. Sua identidade não tem permissão para esta operação.';
  if (error.status === 429) return error.retryAt === null
    ? 'Limite de requisições excedido. Aguarde um pouco antes de tentar novamente.'
    : 'Limite de requisições excedido. Aguarde o intervalo informado pelo servidor antes de tentar novamente.';
  if (error.codigo === 'CPF_NAO_ENCONTRADO') return 'A API não conseguiu validar sua identidade para votar.';
  if (error.status === 404) return 'O recurso solicitado não foi encontrado.';
  if (error.status === 409) return 'Há um conflito com o estado atual dos dados. Consulte a pauta antes de tentar outra operação.';
  if (error.status === 422) return 'A operação não foi aceita pelas regras de negócio. Pode haver restrições de elegibilidade, participação ou sessão.';
  if (error.status === 400) return 'A API não aceitou os dados enviados. Revise os campos.';
  if (error.kind === 'unexpected') return 'A API devolveu uma resposta inesperada. Não foi possível confirmar a operação.';
  if (error.kind === 'network') return 'Não foi possível comunicar com a API. Verifique a conexão e a disponibilidade do serviço.';
  return 'O serviço está indisponível no momento. Tente novamente mais tarde.';
}

export class HttpClient {
  private invalidated = false;
  private controllers = new Set<AbortController>();
  private cooldownUntil = 0;
  constructor(
    private readonly baseUrl: string,
    private readonly token: string,
    private readonly onUnauthorized: () => void,
    private readonly timeout = 12000,
  ) {}

  dispose() { for (const controller of this.controllers) controller.abort(); }

  async request<T>(path: string, method: 'GET' | 'POST', parse: (data: unknown) => T,
    body?: unknown, expectedStatus = method === 'POST' ? 201 : 200): Promise<T> {
    if (Date.now() < this.cooldownUntil) throw new HttpError(429, '', 'http', this.cooldownUntil);
    const controller = new AbortController();
    this.controllers.add(controller);
    const timer = setTimeout(() => controller.abort(), this.timeout);
    try {
      const response = await fetch(this.baseUrl + path, {
        method, signal: controller.signal, redirect: 'error', cache: 'no-store', credentials: 'omit',
        headers: { Accept: 'application/json', Authorization: 'Bearer ' + this.token,
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      if (response.status === 401 && !this.invalidated) {
        this.invalidated = true;
        this.onUnauthorized();
      }
      const retryAt = response.status === 429 ? lerRetryAfter(response.headers.get('Retry-After')) : null;
      if (response.status === 429) this.cooldownUntil = retryAt ?? Date.now() + 30000;
      let data: unknown;
      try { data = await response.json(); } catch { data = undefined; }
      if (!response.ok) {
        const codigo = isRecord(data) && typeof data.codigo === 'string' ? data.codigo : '';
        throw new HttpError(response.status, codigo, 'http', retryAt);
      }
      if (response.status !== expectedStatus) throw new HttpError(response.status, '', 'unexpected');
      try { return parse(data); } catch { throw new HttpError(response.status, '', 'unexpected'); }
    } catch (error) {
      if (error instanceof HttpError) throw error;
      throw new HttpError(0, '', 'network');
    } finally {
      clearTimeout(timer);
      this.controllers.delete(controller);
    }
  }
}

