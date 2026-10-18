import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useSession } from '../../shared/SessionProvider';
import { ErrorNotice, useCooldown } from '../../shared/components';
import { useAuth } from '../auth/AuthProvider';

export function PautaForm() {
  const { session } = useAuth();
  const { api } = useSession();
  const navigate = useNavigate();
  const [descricao, setDescricao] = useState('');
  const [validation, setValidation] = useState('');
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(false);
  const inFlight = useRef(false);
  const waiting = useCooldown(error);
  if (!session?.identidade.papeis.includes('ADMIN')) return <section className="card">
    <h1 tabIndex={-1}>Acesso restrito</h1><p>Somente administradores podem criar pautas.</p><Link to="/">Voltar ao início</Link>
  </section>;
  return <section className="card form-card">
    <Link to="/" className="back-link">← Voltar ao início</Link><p className="eyebrow">ADMINISTRAÇÃO</p>
    <h1 tabIndex={-1}>Uma nova pauta</h1><p>Descreva a proposta que será apresentada aos cooperados.</p>
    <form noValidate onSubmit={event => {
      event.preventDefault();
      if (inFlight.current || waiting) return;
      const text = descricao.trim();
      if (!text || text.length > 500) { setValidation('Informe uma descrição entre 1 e 500 caracteres.'); return; }
      inFlight.current = true; setLoading(true); setError(null); setValidation('');
      void api.criarPauta({ descricao: text }).then(pauta => navigate('/pautas/' + pauta.id, { state: { pautaCriada: true } }))
        .catch(setError).finally(() => { inFlight.current = false; setLoading(false); });
    }}>
      <label htmlFor="descricao">Descrição da pauta</label>
      <textarea id="descricao" rows={6} maxLength={500} value={descricao}
        onChange={e => { setDescricao(e.target.value); setValidation(''); }}
        aria-invalid={!!validation} aria-describedby="descricao-help descricao-error" required />
      <p id="descricao-help" className="hint">Até 500 caracteres. {descricao.length}/500</p>
      <p id="descricao-error" className="field-error" role={validation ? 'alert' : undefined}>{validation}</p>
      {error !== null && <ErrorNotice error={error} />}
      <div className="actions"><button disabled={loading || waiting} type="submit">{loading ? 'Criando pauta…' : 'Criar pauta'}</button>
        <Link to="/">Cancelar</Link></div>
    </form>
  </section>;
}

