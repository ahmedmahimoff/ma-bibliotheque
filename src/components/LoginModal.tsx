import { useState } from 'react';
import type { FormEvent } from 'react';
import { Loader2 } from 'lucide-react';
import Modal from './Modal';

interface Props {
  onLogin: (email: string, password: string) => Promise<void>;
  onClose: () => void;
}

export default function LoginModal({ onLogin, onClose }: Props) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onLogin(email.trim(), password);
    } catch (err) {
      const code = (err as { code?: string }).code ?? '';
      setError(
        code === 'auth/too-many-requests'
          ? 'Trop de tentatives. Réessaie dans quelques minutes.'
          : code === 'auth/network-request-failed'
            ? 'Problème de connexion réseau.'
            : 'E-mail ou mot de passe incorrect.',
      );
      setBusy(false);
    }
  }

  return (
    <Modal title="Connexion administrateur" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="label" htmlFor="login-email">E-mail</label>
          <input id="login-email" type="email" autoComplete="username" required autoFocus className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="login-password">Mot de passe</label>
          <input id="login-password" type="password" autoComplete="current-password" required className="input" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        {error && <p className="text-sm text-danger">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={onClose}>Annuler</button>
          <button type="submit" className="btn-primary" disabled={busy}>
            {busy && <Loader2 size={16} className="animate-spin" />}
            Se connecter
          </button>
        </div>
      </form>
    </Modal>
  );
}
