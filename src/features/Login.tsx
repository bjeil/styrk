import { useState } from 'react';
import { BuildVersion } from '../components/BuildVersion';
import { StyrkLogo } from '../components/StyrkLogo';
import { login } from '../lib/auth';

export function Login({ onSuccess }: { onSuccess: () => void }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await login(username, password);
      if (res.ok) {
        onSuccess();
      } else {
        setError(res.error ?? 'Kunne ikke logge inn.');
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-[100dvh] flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex flex-col items-center text-center space-y-2">
          <StyrkLogo size={56} />
          <h1 className="font-display text-3xl tracking-tight text-app-text">Styrk</h1>
          <p className="text-sm text-app-muted">Øktplaner og treningslogg for styrke og cardio</p>
        </div>

        <form onSubmit={handleSubmit} className="card p-5 space-y-4">
          <div>
            <label htmlFor="login-user" className="block text-xs font-medium text-app-muted mb-1">
              Brukernavn
            </label>
            <input
              id="login-user"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              className="input-field"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="f.eks. bjorn"
              required
            />
          </div>

          <div>
            <label htmlFor="login-pass" className="block text-xs font-medium text-app-muted mb-1">
              Passord
            </label>
            <input
              id="login-pass"
              type="password"
              autoComplete="current-password"
              className="input-field"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required
            />
          </div>

          {error && (
            <p role="alert" className="text-xs text-app-danger bg-app-danger/10 border border-app-danger/30 rounded-xl px-3 py-2">
              {error}
            </p>
          )}

          <button type="submit" disabled={loading} className="btn-primary w-full py-3">
            {loading ? 'Logger inn…' : 'Logg inn'}
          </button>
        </form>

        <BuildVersion className="text-center" />
      </div>
    </div>
  );
}
