import { useCallback, useEffect, useRef, useState } from 'react';
import { useSession } from '../../shared/SessionProvider';
import { ErrorNotice, useCooldown } from '../../shared/components';
import { HttpError } from '../../shared/http';
import type { ResultadoResponse } from '../../shared/contracts';
export type EstadoSessao = 'loading' | 'sem-sessao' | 'andamento' | 'encerrada' | 'erro';

export function ResultadoPanel({ pautaId, refresh, onEstado }: { pautaId: string; refresh: number; onEstado: (estado: EstadoSessao) => void }) {
  const { api } = useSession();
  const [resultado, setResultado] = useState<ResultadoResponse | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [semSessao, setSemSessao] = useState(false);
  const [notice, setNotice] = useState('');
  const inFlight = useRef(false);
  const mounted = useRef(true);
  const waiting = useCooldown(error);
  const carregar = useCallback(async (manual = false) => {
    if (inFlight.current) return;
    inFlight.current = true; setLoading(true); setError(null); setNotice('');
    onEstado('loading');
    try {
      const data = await api.consultarResultado(pautaId);
      if (!mounted.current) return;
      setResultado(data); setSemSessao(false);
      onEstado(data.status === 'EM_ANDAMENTO' ? 'andamento' : 'encerrada');
      if (manual) setNotice('Resultado atualizado.');
    } catch (failure) {
      if (!mounted.current) return;
      setResultado(null);
      // Este componente só monta após a consulta bem-sucedida da pauta.
      if (failure instanceof HttpError && failure.status === 404 &&
          failure.codigo === 'NOT_FOUND') {
        setSemSessao(true); onEstado('sem-sessao');
        if (manual) setNotice('Consulta atualizada. Nenhuma sessão encontrada.');
      } else { setSemSessao(false); setError(failure); onEstado('erro'); }
    } finally {
      inFlight.current = false;
      if (mounted.current) setLoading(false);
    }
  }, [api, pautaId, onEstado]);
  useEffect(() => { mounted.current = true; void carregar(); return () => { mounted.current = false; }; }, [carregar, refresh]);
  const labels = { APROVADA: 'Pauta aprovada', REPROVADA: 'Pauta reprovada', EMPATE: 'Empate', EM_ANDAMENTO: 'Votação em andamento' };
  return <section className="card resultado-card" aria-labelledby="resultado-title">
    <div className="section-top"><div><p className="eyebrow">ACOMPANHAMENTO</p><h2 id="resultado-title" tabIndex={-1}>Resultado da votação</h2></div>
      <button type="button" className="secondary" aria-disabled={loading || waiting} onClick={() => {
        if (!loading && !waiting) void carregar(true);
      }}>
        {loading ? 'Consultando…' : 'Atualizar resultado'}</button></div>
    {loading && <p role="status">Consultando o estado no servidor…</p>}
    {!loading && semSessao && <div className="empty-state"><span className="badge">AGUARDANDO ABERTURA</span><p>Nenhuma sessão encontrada para esta pauta.</p></div>}
    {error !== null && <ErrorNotice error={error} />}
    {!loading && resultado && <><span className="badge">{labels[resultado.status]}</span>
      {resultado.status === 'EM_ANDAMENTO' ? <p>Os totais não são divulgados enquanto a votação está em andamento.</p> :
        <dl className="totals"><div><dt>Votos SIM</dt><dd>{resultado.totalSim}</dd></div><div><dt>Votos NÃO</dt><dd>{resultado.totalNao}</dd></div></dl>}
    </>}
    <p className="hint">Consulta manual. O servidor determina a situação atual da votação.</p>
    <p className="sr-only" role="status">{notice}</p>
  </section>;
}

