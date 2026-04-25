import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useAuth } from '@/features/auth/AuthContext';
import { Spinner } from '@/components/Spinner';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async () => {
    setIsLoading(true);
    setError(null);
    try {
      await login();
      navigate('/dashboard');
    } catch {
      setError('Login failed. Make sure the API is running.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="card login-card">
        <div className="login-card__logo">✂️ Shorts Capture AI</div>
        <div className="login-card__tagline">
          Turn long-form videos into short-form clips, automatically.
        </div>

        {error && (
          <div
            style={{
              padding: '10px 14px',
              background: 'var(--color-danger-light)',
              color: '#991b1b',
              borderRadius: 'var(--radius)',
              fontSize: 13,
              marginBottom: 16,
            }}
          >
            {error}
          </div>
        )}

        <button
          className="btn btn--primary btn--full btn--lg"
          onClick={() => void handleLogin()}
          disabled={isLoading}
        >
          {isLoading ? <Spinner size="sm" variant="light" /> : null}
          {isLoading ? 'Signing in…' : 'Sign in as Dev User'}
        </button>

        <p
          style={{ marginTop: 16, fontSize: 12, color: 'var(--color-gray-400)', textAlign: 'center' }}
        >
          Development mode — no OAuth required
        </p>
      </div>
    </div>
  );
}
