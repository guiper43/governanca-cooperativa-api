import { useEffect, useRef, useState } from 'react';
import { useSession } from '../../shared/SessionProvider';
import { ErrorNotice, useCooldown } from '../../shared/components';
import { formatarData } from '../../shared/contracts';
import type { SessaoResponse } from '../../shared/contracts';

export function SessaoForm({ pautaId, podeAbrir, onOpened }: { pautaId: string; podeAbrir: boolean; onOpened: () => void }) {
  const { api } = useSession();
  const [duracao, setDuracao] = useState('');
  const [validation, setValidation] = useState('');
  const [sessao, setSessao] = useState<SessaoResponse | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(false);
  const inFlight = useRef(false);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (sessao) title.current?.focus(); }, [sessao]);
  const waiting = useCooldown(error);
  return <section className="card" aria-labelledby="sessao-title">
    <p className="eyebrow">ADMINISTRAÇÃO</p><h2 id="sessao-title" tabIndex={-1} ref={title}>Sessão de votação</h2>
    {sessao ? <div><p className="notice success" role="status">Sessão aberta com sucesso.</p>
      <dl className="date-list"><div><dt>Abertura</dt><dd>{formatarData(sessao.dataAbertura)}</dd></div>
        <div><dt>Fechamento</dt><dd>{formatarData(sessao.dataFechamento)}</dd></div></dl>
      <p className="hint">Horários informados pelo servidor, sem conversão de fuso. Estas datas não autorizam o envio de votos.</p>
    </div> : <><p className="hint">As datas da sessão não estão disponíveis nesta página. A API atual só as fornece na resposta da abertura; elas não são recuperadas após recarregar.</p>
      {podeAbrir ? <form noValidate onSubmit={event => {
        event.preventDefault();
        if (inFlight.current || waiting) return;
        const value = duracao.trim() === '' ? null : Number(duracao);
        if (value !== null && (!Number.isInteger(value) || value < 1 || value > 10080)) {
          setValidation('Use um número inteiro entre 1 e 10080, ou deixe em branco.'); return;
        }
        inFlight.current = true; setLoading(true); setError(null); setValidation('');
        void api.abrirSessao(pautaId, { duracaoMinutos: value }).then(data => { setSessao(data); onOpened(); })
          .catch(setError).finally(() => { inFlight.current = false; setLoading(false); });
      }}>
        <label htmlFor="duracao">Duração em minutos <span className="optional">(opcional)</span></label>
        <input id="duracao" type="number" inputMode="numeric" min={1} max={10080} step={1} value={duracao}
          onChange={e => { setDuracao(e.target.value); setValidation(''); }}
          aria-invalid={!!validation} aria-describedby="duracao-help duracao-error" />
        <p id="duracao-help" className="hint">Em branco: 1 minuto. Máximo: 10080 minutos (7 dias).</p>
        <p id="duracao-error" className="field-error" role={validation ? 'alert' : undefined}>{validation}</p>
        {error !== null && <ErrorNotice error={error} />}
        <button disabled={loading || waiting} type="submit">{loading ? 'Abrindo sessão…' : 'Abrir sessão'}</button>
      </form> : <p>Consulte o resultado para verificar o estado da sessão. Uma pauta só pode ter uma sessão.</p>}</>}
  </section>;
}

