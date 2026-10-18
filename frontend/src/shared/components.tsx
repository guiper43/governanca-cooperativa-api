import { useEffect, useId, useState } from 'react';
import { HttpError, mensagemErro } from './http';

export function ErrorNotice({ error }: { error: unknown }) {
  return <div className="notice error" role="alert"><strong>Não foi possível concluir</strong><p>{mensagemErro(error)}</p></div>;
}
export function useCooldown(error: unknown): boolean {
  const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    if (!(error instanceof HttpError) || error.status !== 429) { setWaiting(false); return; }
    let timer: ReturnType<typeof setTimeout>;
    const until = error.retryAt ?? Date.now() + 30000;
    const check = () => {
      const remaining = until - Date.now();
      setWaiting(remaining > 0);
      if (remaining > 0) timer = setTimeout(check, Math.min(remaining, 2147483647));
    };
    check();
    return () => clearTimeout(timer);
  }, [error]);
  return waiting;
}
export function CopyField({ label, value }: { label: string; value: string }) {
  const [notice, setNotice] = useState('');
  const id = useId();
  return <div className="copy-field">
    <label htmlFor={id}>{label}</label>
    <div className="input-action"><input id={id} readOnly value={value} onFocus={e => e.currentTarget.select()} />
      <button type="button" className="secondary" onClick={() => {
        setNotice('');
        void navigator.clipboard?.writeText(value).then(() => setNotice(label + ' copiado.'))
          .catch(() => setNotice('Cópia automática indisponível. Selecione o campo e copie manualmente.'));
        if (!navigator.clipboard) setNotice('Cópia automática indisponível. Selecione o campo e copie manualmente.');
      }}>Copiar {label.toLowerCase()}</button>
    </div><p className="hint" role="status">{notice}</p>
  </div>;
}

