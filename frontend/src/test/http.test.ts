import { http, HttpResponse, delay } from 'msw';
import { it, expect, vi } from 'vitest';
import { server } from './server';
import { HttpClient, HttpError, lerRetryAfter, mensagemErro } from '../shared/http';
import { lerPauta } from '../shared/contracts';
import { mockApiUrl, pautaAbertaId } from '../mocks/handlers';
const path = '/v1/pautas/' + pautaAbertaId;
function client(callback = vi.fn(), timeout?: number) { return new HttpClient(mockApiUrl, 'mock-ambos', callback, timeout); }

it.each([401, 403, 404, 409, 422, 429, 503])('trata HTTP %s sem depender da mensagem nem de JSON válido', async status => {
  server.use(http.get(mockApiUrl + path, () => new HttpResponse('unexpected body', { status })));
  try { await client().request(path, 'GET', lerPauta); expect.fail('Deveria rejeitar'); }
  catch (error) { expect(error).toBeInstanceOf(HttpError); expect(error).toMatchObject({ status }); expect(mensagemErro(error)).not.toContain('unexpected body'); }
});
it('invalida uma única vez em 401 e não invalida em 403', async () => {
  const invalidar = vi.fn();
  const api = client(invalidar);
  server.use(http.get(mockApiUrl + path, () => new HttpResponse(null, { status: 401 })));
  await Promise.allSettled([api.request(path, 'GET', lerPauta), api.request(path, 'GET', lerPauta)]);
  expect(invalidar).toHaveBeenCalledTimes(1);
  server.use(http.get(mockApiUrl + path, () => new HttpResponse(null, { status: 403 })));
  await expect(api.request(path, 'GET', lerPauta)).rejects.toMatchObject({ status: 403 });
  expect(invalidar).toHaveBeenCalledTimes(1);
});
it('interpreta Retry-After delta e HTTP-date e rejeita valores inválidos', () => {
  const now = Date.parse('2026-10-18T12:00:00Z');
  expect(lerRetryAfter('60', now)).toBe(now + 60000);
  expect(lerRetryAfter('Sun, 18 Oct 2026 12:02:00 GMT', now)).toBe(now + 120000);
  for (const value of [null, '', '-1', '1.5', 'tomorrow', '999999999999999999999999'])
    expect(lerRetryAfter(value, now)).toBeNull();
});
it('impede chamadas durante Retry-After, sem retry automático', async () => {
  let calls = 0;
  server.use(http.get(mockApiUrl + path, () => { calls++; return new HttpResponse(null, { status: 429, headers: { 'Retry-After': '60' } }); }));
  const api = client();
  await expect(api.request(path, 'GET', lerPauta)).rejects.toMatchObject({ status: 429 });
  await expect(api.request(path, 'GET', lerPauta)).rejects.toMatchObject({ status: 429 });
  expect(calls).toBe(1);
});
it.each(['empty', 'html', 'wrong-contract'])('recusa sucesso %s inesperado', async kind => {
  server.use(http.get(mockApiUrl + path, () => kind === 'empty' ? new HttpResponse(null, { status: 200 }) :
    kind === 'html' ? HttpResponse.html('<h1>Erro</h1>') : HttpResponse.json({ id: 123 })));
  await expect(client().request(path, 'GET', lerPauta)).rejects.toMatchObject({ kind: 'unexpected' });
});
it('trata timeout e falha de rede sem repetir POST', async () => {
  let calls = 0;
  server.use(http.post(mockApiUrl + path, async () => { calls++; await delay(100); return HttpResponse.json({}, { status: 201 }); }));
  await expect(client(vi.fn(), 20).request(path, 'POST', lerPauta, {})).rejects.toMatchObject({ kind: 'network' });
  expect(calls).toBe(1);
  server.use(http.post(mockApiUrl + path, () => { calls++; return HttpResponse.error(); }));
  await expect(client().request(path, 'POST', lerPauta, {})).rejects.toMatchObject({ kind: 'network' });
  expect(calls).toBe(2);
});

