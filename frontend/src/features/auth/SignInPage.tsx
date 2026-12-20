import { useState, type FormEvent } from 'react';
import { useAuth } from './AuthContext';
import './SignInPage.css';

export function SignInPage() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Enter your email and password.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await signIn(trimmedEmail, password);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Invalid email or password.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="signin-shell">
      <div className="signin-container">
        <div className="signin-brand">
          <div className="brand-mark">
            <span className="brand-dot" aria-hidden="true" />
            Accountable
          </div>
          <div className="brand-tagline">Calm daily sales ledger</div>
        </div>

        <section className="signin-card" aria-labelledby="signin-heading">
          <h1 id="signin-heading" className="signin-title">
            Sign in
          </h1>
          <p className="signin-subtitle">
            Use your team email and password to continue.
          </p>

          <form className="signin-form" onSubmit={handleSubmit} noValidate>
            <div className="form-field">
              <label htmlFor="signin-email">Email</label>
              <input
                id="signin-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
                disabled={submitting}
              />
            </div>

            <div className="form-field">
              <label htmlFor="signin-password">Password</label>
              <input
                id="signin-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                disabled={submitting}
              />
            </div>

            {error && (
              <div className="form-error" role="alert">
                {error}
              </div>
            )}

            <button
              type="submit"
              className="btn btn-primary signin-submit"
              disabled={submitting}
            >
              {submitting ? 'Signing in...' : 'Sign in'}
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}
