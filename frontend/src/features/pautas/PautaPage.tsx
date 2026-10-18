import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { useSession } from '../../shared/SessionProvider';
import { CopyField, ErrorNotice, useCooldown } from '../../shared/components';
import { isRecord, isUuid } from '../../shared/contracts';
import type { PautaResponse } from '../../shared/contracts';
import { useAuth } from '../auth/AuthProvider';
import { ResultadoPanel } from '../resultados/ResultadoPanel';
import type { EstadoSessao } from '../resultados/ResultadoPanel';
import { SessaoForm } from '../sessoes/SessaoForm';
import { VotoPanel } from '../votos/VotoPanel';

export function PautaPage() {
  const { pautaId = '' } = useParams();
  const { api } = useSession();
  const { session } = useAuth();
  const location = useLocation();
  const [pauta, setPauta] = useState<PautaResponse | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const [estado, setEstado] = useState<EstadoSessao>('loading');
  const waiting = useCooldown(error);
  useEffect(() => {
    if (!isUuid(pautaId)) return;
    let active = true;
    setLoading(true); setPauta(null); setError(null);
    void api.buscarPauta(pautaId).then(value => { if (active) setPauta(value); })
      .catch(failure => { if (active) setError(failure); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [pautaId, api, retry]);
  if (!isUuid(pautaId)) return <section className="card"><h1 tabIndex={-1}>Identificador inválido</h1>
    <p>O endereço deve conter um UUID completo.</p><Link to="/">Consultar outra pauta</Link></section>;
  const criada = isRecord(location.state) && location.state.pautaCriada === true;
  return <div className="pauta-layout">
    <Link className="back-link" to="/">← Consultar outra pauta</Link>
    <section className="pauta-heading"><p className="eyebrow">PAUTA DA COOPERATIVA</p>
      <h1 tabIndex={-1}>{pauta?.descricao ?? 'Consultar pauta'}</h1>
      {loading && <p role="status">Carregando pauta…</p>}
      {error !== null && <><ErrorNotice error={error} /><button className="secondary" disabled={waiting} onClick={() => setRetry(value => value + 1)}>Tentar consulta novamente</button></>}
      {pauta && <><p className="identifier">Identificador: <span>{pauta.id}</span></p>
        {criada && <p className="notice success" role="status">Pauta criada com sucesso. Compartilhe o link com os participantes.</p>}
        <CopyField label="Link da pauta" value={window.location.origin + '/pautas/' + pauta.id} /></>}
    </section>
    {pauta && <div className="pauta-columns"><div className="stack">
      <ResultadoPanel pautaId={pauta.id} refresh={refresh} onEstado={setEstado} />
      {session?.identidade.papeis.includes('COOPERADO') && <VotoPanel pautaId={pauta.id} emAndamento={estado === 'andamento'} />}
    </div><aside className="stack">
      {session?.identidade.papeis.includes('ADMIN') && <SessaoForm pautaId={pauta.id} podeAbrir={estado === 'sem-sessao'} onOpened={() => setRefresh(value => value + 1)} />}
      <section className="guidance"><h2>Antes de participar</h2><p>Leia a proposta com atenção e confira sua escolha na etapa de revisão.</p>
        <p>Após votar, copie o protocolo. A API não possui consulta de protocolos anteriores.</p>
        <p>A consulta do resultado não comprova a participação individual.</p></section>
    </aside></div>}
  </div>;
}

