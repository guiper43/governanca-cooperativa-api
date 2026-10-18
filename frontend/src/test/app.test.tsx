import { render, screen, waitFor, within } from '@testing-library/react';
import { it, expect, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { http, HttpResponse, delay } from 'msw';
import axe from 'axe-core';
import { App } from '../App';
import { server } from './server';
import { mockApiUrl, pautaAbertaId, pautaSemSessaoId, pautaEncerradaId } from '../mocks/handlers';
const config = { mode: 'mock', apiUrl: mockApiUrl } as const;
async function iniciar(path = '/', perfil = 'AMBOS') {
  const user = userEvent.setup();
  const view = render(<MemoryRouter initialEntries={[path]}><App config={config} /></MemoryRouter>);
  await user.selectOptions(screen.getByLabelText('Perfil fictício'), perfil);
  return { user, ...view };
}
it('navega por UUID, valida entrada e mantém foco de rota', async () => {
  const { user } = await iniciar();
  await user.type(screen.getByLabelText('Identificador da pauta'), 'inválido');
  await user.click(screen.getByRole('button', { name: 'Consultar pauta' }));
  expect(screen.getByRole('alert')).toHaveTextContent('UUID');
  await user.clear(screen.getByLabelText('Identificador da pauta'));
  await user.paste(pautaAbertaId);
  await user.click(screen.getByRole('button', { name: 'Consultar pauta' }));
  expect(await screen.findByRole('heading', { level: 1, name: /Ampliação/ })).toHaveFocus();
  expect(await screen.findByText('Votação em andamento')).toBeVisible();
  expect(screen.queryByText('Votos SIM')).not.toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Registrar voto' })).toBeVisible();
  expect(screen.getByRole('heading', { name: 'Sessão de votação' })).toBeVisible();
});
it('cria pauta e abre sessão com duração padrão e datas nominais', async () => {
  const { user } = await iniciar('/pautas/nova');
  await user.type(screen.getByLabelText('Descrição da pauta'), 'Melhoria da biblioteca comunitária');
  await user.click(screen.getByRole('button', { name: 'Criar pauta' }));
  expect(await screen.findByRole('heading', { level: 1, name: 'Melhoria da biblioteca comunitária' })).toBeVisible();
  expect(screen.getByText(/Pauta criada com sucesso/)).toBeVisible();
  await user.click(await screen.findByRole('button', { name: 'Abrir sessão' }));
  expect(await screen.findByText('Sessão aberta com sucesso.')).toBeVisible();
  expect(screen.getByRole('heading', { name: 'Sessão de votação' })).toHaveFocus();
  expect(screen.getByText(/Horários informados pelo servidor/)).toBeVisible();
  expect(await screen.findByText('Votação em andamento')).toBeVisible();
});
it('valida duração e trata conflito sem presumir sua causa', async () => {
  const { user } = await iniciar('/pautas/' + pautaSemSessaoId, 'ADMIN');
  const submit = await screen.findByRole('button', { name: 'Abrir sessão' });
  await user.type(screen.getByLabelText(/Duração em minutos/), '10081');
  await user.click(submit);
  expect(screen.getByRole('alert')).toHaveTextContent('10080');
  await user.clear(screen.getByLabelText(/Duração em minutos/));
  server.use(http.post(mockApiUrl + '/v1/pautas/:id/sessoes', () => HttpResponse.json({ codigo: 'CONFLITO' }, { status: 409 })));
  await user.click(submit);
  expect(await screen.findByRole('alert')).toHaveTextContent('conflito com o estado atual');
});
it('revisa por teclado, cancela, evita envio duplo e mostra comprovante sem escolha', async () => {
  let requests = 0;
  const protocolo = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  server.use(http.post(mockApiUrl + '/v1/pautas/:id/votos', async ({ request }) => {
    requests++;
    expect(await request.json()).toEqual({ associadoId: '12345678901', votoEscolha: 'SIM' });
    await delay(80);
    return HttpResponse.json({ protocolo, pautaId: pautaAbertaId, status: 'REGISTRADO' }, { status: 201 });
  }));
  const { user } = await iniciar('/pautas/' + pautaAbertaId, 'COOPERADO');
  const sim = await screen.findByRole('radio', { name: 'SIM' });
  await waitFor(() => expect(sim).toBeEnabled());
  sim.focus(); await user.keyboard(' ');
  await user.click(screen.getByRole('button', { name: 'Revisar voto' }));
  expect(screen.getByRole('heading', { name: 'Revise antes de confirmar' })).toHaveFocus();
  await user.click(screen.getByRole('button', { name: 'Cancelar e corrigir' }));
  expect(screen.getByRole('button', { name: 'Revisar voto' })).toHaveFocus();
  expect(requests).toBe(0);
  await user.keyboard('{Enter}');
  await user.dblClick(screen.getByRole('button', { name: 'Confirmar e enviar voto' }));
  expect(await screen.findByLabelText('Protocolo')).toHaveValue(protocolo);
  expect(requests).toBe(1);
  expect(screen.queryByRole('radio')).not.toBeInTheDocument();
  expect(screen.queryByText('Sua escolha:')).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Copiar protocolo' }));
  expect(await screen.findByText('Protocolo copiado.')).toBeVisible();
  vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('blocked'));
  await user.click(screen.getByRole('button', { name: 'Copiar protocolo' }));
  expect(await screen.findByText(/Cópia automática indisponível/)).toBeVisible();
  expect(screen.getByLabelText('Protocolo')).toHaveAttribute('readonly');
});
it.each(['network', '500', 'unexpected'])('mantém envio incerto após %s, inclusive ao voltar à pauta', async failure => {
  let calls = 0;
  server.use(http.post(mockApiUrl + '/v1/pautas/:id/votos', () => {
    calls++;
    if (failure === 'network') return HttpResponse.error();
    if (failure === '500') return new HttpResponse(null, { status: 500 });
    return HttpResponse.json({ protocolo: 'inválido' }, { status: 201 });
  }));
  const { user } = await iniciar('/pautas/' + pautaAbertaId, 'COOPERADO');
  const sim = await screen.findByRole('radio', { name: 'SIM' });
  await waitFor(() => expect(sim).toBeEnabled());
  await user.click(sim);
  await user.click(screen.getByRole('button', { name: 'Revisar voto' }));
  await user.click(screen.getByRole('button', { name: 'Confirmar e enviar voto' }));
  expect(await screen.findByRole('heading', { name: 'Envio incerto' })).toHaveFocus();
  expect(screen.queryByRole('button', { name: /enviar voto/i })).not.toBeInTheDocument();
  await user.click(screen.getByRole('link', { name: 'Início' }));
  await user.click(screen.getByRole('link', { name: 'Pauta com votação em andamento' }));
  expect(await screen.findByRole('heading', { name: 'Envio incerto' })).toBeVisible();
  expect(calls).toBe(1);
});
it('mostra zero no resultado encerrado sem liberar voto', async () => {
  await iniciar('/pautas/' + pautaEncerradaId, 'COOPERADO');
  expect(await screen.findByText('Empate')).toBeVisible();
  expect(screen.getAllByText('0')).toHaveLength(2);
  expect(screen.getByRole('button', { name: 'Revisar voto' })).toBeDisabled();
});
it('não consulta resultado de pauta inexistente', async () => {
  let calls = 0;
  server.use(http.get(mockApiUrl + '/v1/pautas/:id/resultado', () => { calls++; return HttpResponse.json({}); }));
  await iniciar('/pautas/ffffffff-ffff-ffff-ffff-ffffffffffff');
  expect(await screen.findByRole('alert')).toHaveTextContent('não foi encontrado');
  expect(calls).toBe(0);
});
it('preserva sessão em 403 e encerra sessão local em 401', async () => {
  server.use(http.get(mockApiUrl + '/v1/pautas/:id', () => new HttpResponse(null, { status: 403 })));
  const { user } = await iniciar('/pautas/' + pautaAbertaId);
  expect(await screen.findByRole('alert')).toHaveTextContent('Acesso negado');
  expect(screen.getByRole('button', { name: 'Sair' })).toBeVisible();
  server.use(http.get(mockApiUrl + '/v1/pautas/:id', () => new HttpResponse(null, { status: 401 })));
  await user.click(screen.getByRole('button', { name: 'Tentar consulta novamente' }));
  expect(await screen.findByLabelText('Perfil fictício')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Sair' })).not.toBeInTheDocument();
});
it('não deixa outra identidade herdar comprovante nem grava dados sensíveis', async () => {
  const storage = vi.spyOn(Storage.prototype, 'setItem');
  const { user } = await iniciar('/pautas/' + pautaAbertaId);
  const sim = await screen.findByRole('radio', { name: 'SIM' });
  await waitFor(() => expect(sim).toBeEnabled());
  await user.click(sim);
  await user.click(screen.getByRole('button', { name: 'Revisar voto' }));
  await user.click(screen.getByRole('button', { name: 'Confirmar e enviar voto' }));
  await screen.findByLabelText('Protocolo');
  await user.selectOptions(screen.getByLabelText('Trocar perfil fictício'), 'ADMIN');
  expect(screen.queryByLabelText('Protocolo')).not.toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Registrar voto' })).not.toBeInTheDocument();
  expect(storage).not.toHaveBeenCalled();
  expect(window.location.href).not.toContain('12345678901');
});
it('restringe administração mesmo acessando a rota diretamente', async () => {
  const { user } = await iniciar('/pautas/nova', 'COOPERADO');
  expect(screen.getByRole('heading', { name: 'Acesso restrito' })).toBeVisible();
  expect(screen.queryByRole('link', { name: 'Nova pauta' })).not.toBeInTheDocument();
  await user.click(screen.getByRole('link', { name: 'Voltar ao início' }));
  expect(screen.getByRole('heading', { level: 1 })).toHaveFocus();
});
it('não apresenta violações axe na consulta e confirmação', async () => {
  const { user, container } = await iniciar('/pautas/' + pautaAbertaId);
  const sim = await screen.findByRole('radio', { name: 'SIM' });
  await waitFor(() => expect(sim).toBeEnabled());
  const options = { rules: { 'color-contrast': { enabled: false } } };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  expect((await axe.run(container, options)).violations).toEqual([]);
  await user.click(sim);
  await user.click(screen.getByRole('button', { name: 'Revisar voto' }));
  expect((await axe.run(container, options)).violations).toEqual([]);
  expect(within(screen.getByRole('region', { name: 'Revise antes de confirmar' })).getByRole('button', { name: 'Cancelar e corrigir' })).toBeVisible();
});

it('desabilita atualização durante limite e não infere ausência de sessão de 404 desconhecido', async () => {
  server.use(http.get(mockApiUrl + '/v1/pautas/:id/resultado', () =>
    new HttpResponse(null, { status: 429, headers: { 'Retry-After': '60' } })));
  const { user } = await iniciar('/pautas/' + pautaAbertaId);
  expect(await screen.findByRole('alert')).toHaveTextContent('Limite de requisições');
  expect(screen.getByRole('button', { name: 'Atualizar resultado' })).toHaveAttribute('aria-disabled', 'true');
  expect(screen.getByRole('button', { name: 'Revisar voto' })).toBeDisabled();
  server.use(http.get(mockApiUrl + '/v1/pautas/:id/resultado', () => new HttpResponse(null, { status: 404 })));
  await user.selectOptions(screen.getByLabelText('Trocar perfil fictício'), 'ADMIN');
  expect(await screen.findByRole('alert')).toHaveTextContent('não foi encontrado');
  expect(screen.queryByRole('button', { name: 'Abrir sessão' })).not.toBeInTheDocument();
});

it('explica rejeição 422 sem declarar voto duplicado', async () => {
  server.use(http.post(mockApiUrl + '/v1/pautas/:id/votos', () =>
    HttpResponse.json({ codigo: 'REGRA_DE_NEGOCIO', mensagem: 'mensagem não usada para decidir fluxo' }, { status: 422 })));
  const { user } = await iniciar('/pautas/' + pautaAbertaId, 'COOPERADO');
  const sim = await screen.findByRole('radio', { name: 'SIM' });
  await waitFor(() => expect(sim).toBeEnabled());
  await user.click(sim);
  await user.click(screen.getByRole('button', { name: 'Revisar voto' }));
  await user.click(screen.getByRole('button', { name: 'Confirmar e enviar voto' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('regras de negócio');
  expect(screen.queryByRole('heading', { name: 'Envio incerto' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Revisar voto' })).toHaveFocus();
});

it('bloqueia voto com subject incompatível sem permitir edição livre de CPF', async () => {
  server.use(http.get(mockApiUrl + '/v1/pautas/:id', () => HttpResponse.json({ id: pautaAbertaId, descricao: 'Pauta de teste' })),
    http.get(mockApiUrl + '/v1/pautas/:id/resultado', () => HttpResponse.json({ pautaId: pautaAbertaId, status: 'EM_ANDAMENTO', totalSim: null, totalNao: null })));
  const user = userEvent.setup();
  render(<MemoryRouter initialEntries={['/pautas/' + pautaAbertaId]}><App config={{ mode: 'token', apiUrl: mockApiUrl }} /></MemoryRouter>);
  const token = 'fixture.' + btoa(JSON.stringify({ sub: 'identidade-opaca', roles: ['COOPERADO'] })) + '.fixture';
  await user.click(screen.getByLabelText('Bearer token de desenvolvimento'));
  await user.paste(token);
  await user.click(screen.getByRole('button', { name: 'Entrar com token' }));
  expect(await screen.findByRole('heading', { name: 'Votação indisponível para esta identidade' })).toBeVisible();
  expect(screen.queryByRole('radio')).not.toBeInTheDocument();
  expect(screen.queryByLabelText(/CPF/)).not.toBeInTheDocument();
});

it('oferece retorno de rota desconhecida mesmo sem autenticação', () => {
  render(<MemoryRouter initialEntries={['/desconhecida']}><App config={config} /></MemoryRouter>);
  expect(screen.getByRole('heading', { name: 'Vamos voltar ao início?' })).toHaveFocus();
  expect(screen.getByRole('link', { name: 'Voltar ao início' })).toHaveAttribute('href', '/');
});

it('mantém foco no botão durante e depois da atualização manual', async () => {
  const { user } = await iniciar('/pautas/' + pautaAbertaId);
  await screen.findByText('Votação em andamento');
  const button = screen.getByRole('button', { name: 'Atualizar resultado' });
  let calls = 0;
  server.use(http.get(mockApiUrl + '/v1/pautas/:id/resultado', async () => {
    calls++; await delay(100);
    return HttpResponse.json({ pautaId: pautaAbertaId, status: 'EM_ANDAMENTO', totalSim: null, totalNao: null });
  }));
  await user.dblClick(button);
  expect(button).toHaveFocus();
  await screen.findByText('Resultado atualizado.');
  expect(button).toHaveFocus();
  expect(calls).toBe(1);
});

