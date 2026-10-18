import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import { useSession } from '../../shared/SessionProvider';
import { CopyField, ErrorNotice, useCooldown } from '../../shared/components';
import { HttpError } from '../../shared/http';
import type { VotoEscolha, VotoResponse } from '../../shared/contracts';

export function VotoPanel({ pautaId, emAndamento }: { pautaId: string; emAndamento: boolean }) {
  const { session } = useAuth();
  const { api, registros, marcarRegistro, limparRegistro } = useSession();
  const [escolha, setEscolha] = useState<VotoEscolha | ''>('');
  const [revisando, setRevisando] = useState(false);
  const [loading, setLoading] = useState(false);
  const [validation, setValidation] = useState('');
  const [error, setError] = useState<unknown>(null);
  const [comprovante, setComprovante] = useState<VotoResponse | null>(null);
  const inFlight = useRef(false);
  const reviewTitle = useRef<HTMLHeadingElement>(null);
  const reviewButton = useRef<HTMLButtonElement>(null);
  const statusTitle = useRef<HTMLHeadingElement>(null);
  const returnFocus = useRef(false);
  const waiting = useCooldown(error);
  const registro = registros.get(pautaId);
  useEffect(() => {
    if (revisando) reviewTitle.current?.focus();
    else if (returnFocus.current) { reviewButton.current?.focus(); returnFocus.current = false; }
  }, [revisando]);
  useEffect(() => { if (!loading && registro) statusTitle.current?.focus(); }, [loading, registro]);
  if (!session) return null;
  if (registro && !loading) return <section className="card" aria-labelledby="voto-status-title">
    <p className="eyebrow">PARTICIPAÇÃO</p>
    <h2 id="voto-status-title" ref={statusTitle} tabIndex={-1}>{registro === 'ENVIO_INCERTO' ? 'Envio incerto' : 'Participação registrada'}</h2>
    {registro === 'ENVIO_INCERTO' ? <><p>Não foi possível confirmar se o servidor registrou seu voto. Isso não significa sucesso nem falha definitiva.</p>
      <p>Para evitar um novo envio, esta versão não oferece reenvio nesta sessão local. Consultar o resultado da pauta não confirma sua participação.</p>
    </> : comprovante ? <><p>Guarde seu protocolo agora. Ele comprova participação; a API atual não oferece recuperação.</p>
      <CopyField label="Protocolo" value={comprovante.protocolo} />
      <dl className="receipt"><div><dt>Pauta</dt><dd>{comprovante.pautaId}</dd></div><div><dt>Status</dt><dd>{comprovante.status}</dd></div></dl>
    </> : <p>O registro foi confirmado nesta sessão local. O protocolo foi exibido ao concluir o envio e não pode ser recuperado pela API.</p>}
    <Link to={'/pautas/' + pautaId} onClick={() => document.getElementById('resultado-title')?.focus()}>Voltar ao acompanhamento da pauta</Link>
    <p className="hint">Não recarregue nem troque de identidade para tentar reenviar. A proteção local é mantida somente em memória.</p>
  </section>;
  if (!/^\d{11}$/.test(session.identidade.subject)) return <section className="card">
    <h2>Votação indisponível para esta identidade</h2><p>O contrato atual exige que o sub do access token seja o CPF de 11 dígitos.
      A identidade fornecida não é compatível. Solicite orientação à administração; não é possível informar outro CPF nesta interface.</p>
  </section>;
  async function enviar() {
    if (inFlight.current || !escolha || !session || waiting) return;
    inFlight.current = true; setLoading(true); setError(null);
    marcarRegistro(pautaId, 'ENVIO_INCERTO');
    const votoEscolha = escolha;
    setEscolha('');
    try {
      const data = await api.registrarVoto(pautaId, { associadoId: session.identidade.subject, votoEscolha });
      setComprovante(data); marcarRegistro(pautaId, 'REGISTRADO');
    } catch (failure) {
      if (failure instanceof HttpError && failure.status >= 400 && failure.status < 500) {
        limparRegistro(pautaId); setError(failure); returnFocus.current = true;
      }
      // Falhas de rede, timeout, 5xx e respostas inesperadas não comprovam rejeição.
    } finally {
      setRevisando(false); setLoading(false); inFlight.current = false;
    }
  }
  return <section className="card voto-card" aria-labelledby="voto-title">
    <p className="eyebrow">SUA PARTICIPAÇÃO</p><h2 id="voto-title">Registrar voto</h2>
    <p>Você participa com a identidade autenticada. A API verifica a elegibilidade e o estado da sessão no envio.</p>
    {loading ? <p role="status">Enviando voto… Aguarde a confirmação.</p> : revisando ?
      <section className="review" aria-labelledby="review-title">
        <h3 id="review-title" tabIndex={-1} ref={reviewTitle}>Revise antes de confirmar</h3>
        <p>Sua escolha: <strong>{escolha === 'SIM' ? 'SIM' : 'NÃO'}</strong></p>
        <p>Confira a proposta acima. Após o registro, esta API não permite alterar seu voto.</p>
        <div className="actions"><button type="button" onClick={() => void enviar()} disabled={loading || waiting}>Confirmar e enviar voto</button>
          <button type="button" className="secondary" onClick={() => { returnFocus.current = true; setRevisando(false); }}>Cancelar e corrigir</button></div>
      </section> : <>
      {!emAndamento && <p className="notice">A consulta atual não indica votação em andamento. Atualize o resultado para verificar.</p>}
      <form onSubmit={event => {
        event.preventDefault();
        if (!escolha) { setValidation('Selecione SIM ou NÃO antes de revisar.'); return; }
        setValidation(''); setRevisando(true);
      }}>
        <fieldset disabled={!emAndamento || waiting}><legend>Qual é seu voto nesta pauta?</legend>
          <div className="vote-options">{(['SIM', 'NAO'] as const).map(value =>
            <label className={'vote-option' + (escolha === value ? ' selected' : '')} key={value}>
              <input type="radio" name="votoEscolha" value={value} checked={escolha === value}
                onChange={() => { setEscolha(value); setValidation(''); }}
                aria-describedby="voto-error" />
              <span>{value === 'SIM' ? 'SIM' : 'NÃO'}</span>
            </label>)}</div>
        </fieldset>
        <p id="voto-error" className="field-error" role={validation ? 'alert' : undefined}>{validation}</p>
        {error !== null && <ErrorNotice error={error} />}
        <button ref={reviewButton} type="submit" disabled={!emAndamento || waiting}>Revisar voto</button>
      </form></>}
  </section>;
}

