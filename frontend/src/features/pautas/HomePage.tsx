import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { isUuid } from '../../shared/contracts';
import { useAuth } from '../auth/AuthProvider';

export function HomePage() {
  const [pautaId, setPautaId] = useState('');
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const { config, session } = useAuth();
  return <div className="home-grid">
    <section className="home-intro">
      <p className="eyebrow">ESPAÇO DE PARTICIPAÇÃO</p>
      <h1 tabIndex={-1}>Decisões coletivas.<br /><span>Participação consciente.</span></h1>
      <p className="lead">Consulte uma pauta, participe da votação e acompanhe o resultado da sua cooperativa.</p>
      <ol className="steps"><li><span>01</span><div><strong>Encontre a pauta</strong><p>Use o identificador compartilhado pela administração.</p></div></li>
        <li><span>02</span><div><strong>Participe com atenção</strong><p>Leia a proposta e revise sua escolha antes de enviar.</p></div></li>
        <li><span>03</span><div><strong>Guarde seu protocolo</strong><p>Salve o comprovante de participação após o registro.</p></div></li></ol>
    </section>
    <section className="card access-card" aria-labelledby="consultar-title">
      <div className="card-number" aria-hidden="true">↗</div><p className="eyebrow">CONSULTA DIRETA</p>
      <h2 id="consultar-title">Qual pauta vamos consultar?</h2>
      <p>Informe o identificador recebido ou abra o link compartilhado com você.</p>
      <form noValidate onSubmit={event => {
        event.preventDefault();
        if (!isUuid(pautaId.trim())) { setError('Informe um UUID completo no formato indicado.'); return; }
        navigate('/pautas/' + pautaId.trim().toLowerCase());
      }}>
        <label htmlFor="pauta-id">Identificador da pauta</label>
        <input id="pauta-id" value={pautaId} onChange={e => { setPautaId(e.target.value); setError(''); }}
          placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" autoComplete="off" spellCheck={false}
          aria-invalid={!!error} aria-describedby="pauta-id-help pauta-id-error" />
        <p className="hint" id="pauta-id-help">UUID com 32 caracteres hexadecimais e quatro hífens.</p>
        <p id="pauta-id-error" className="field-error" role={error ? 'alert' : undefined}>{error}</p>
        <button type="submit" className="full-width">Consultar pauta <span aria-hidden="true">→</span></button>
      </form>
      {session?.identidade.papeis.includes('ADMIN') && <p className="card-footer">Vai propor uma decisão? <Link to="/pautas/nova">Criar nova pauta</Link></p>}
      {config.mode === 'mock' && <div className="demo-links"><strong>Experimente com dados simulados</strong>
        <Link to="/pautas/11111111-1111-1111-1111-111111111111">Pauta com votação em andamento</Link>
        <Link to="/pautas/22222222-2222-2222-2222-222222222222">Pauta aguardando abertura</Link>
        <Link to="/pautas/33333333-3333-3333-3333-333333333333">Resultado encerrado, sem votos</Link>
      </div>}
    </section>
  </div>;
}

