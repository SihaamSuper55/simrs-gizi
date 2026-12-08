import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import App from '../App.jsx';
import { supabase } from '../lib/supabaseClient.js';
import { useStore } from '../store.js';
import { BrandMark } from './Shell.jsx';

export default function AuthGate() {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [dataStatus, setDataStatus] = useState('idle');
  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      setLoading(false);
    });

    supabase.auth.getSession()
      .then(({ data, error: sessionError }) => {
        if (!active) return;
        if (sessionError) setError(sessionError.message);
        else setSession(data.session);
      })
      .catch((sessionError) => {
        if (active) setError(sessionError instanceof Error ? sessionError.message : 'Sesi tidak dapat dimuat.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const userId = session?.user?.id;
  useEffect(() => {
    if (!userId) {
      setDataStatus('idle');
      return undefined;
    }

    let active = true;
    setDataStatus('loading');
    useStore.getState().loadOnlineData()
      .then(() => {
        if (active) setDataStatus('ready');
      })
      .catch((loadError) => {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : 'Data online tidak dapat dimuat.');
          setDataStatus('error');
        }
      });

    return () => {
      active = false;
    };
  }, [userId, loadAttempt]);

  const signIn = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setError('');

    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInError) setError(signInError.message);
    } catch (signInError) {
      setError(signInError instanceof Error ? signInError.message : 'Tidak dapat masuk. Coba lagi.');
    } finally {
      setSubmitting(false);
    }
  };

  const signOut = async () => {
    try {
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) toast.error('Tidak dapat keluar', { description: signOutError.message });
    } catch (signOutError) {
      toast.error('Tidak dapat keluar', {
        description: signOutError instanceof Error ? signOutError.message : 'Coba lagi.',
      });
    }
  };

  if (loading) {
    return <main className="auth-screen" aria-live="polite">Memeriksa sesi...</main>;
  }

  if (session && dataStatus !== 'ready' && dataStatus !== 'error') {
    return <main className="auth-screen" aria-live="polite">Memuat data online...</main>;
  }

  if (session && dataStatus === 'ready') return <App onSignOut={signOut} />;

  if (session && dataStatus === 'error') {
    return (
      <main className="auth-screen">
        <section className="auth-card" aria-labelledby="data-load-title">
          <div className="auth-brand">
            <div className="auth-brand-mark"><BrandMark size={28} /></div>
            <div>
              <div className="auth-brand-name">SIMRS · Instalasi Gizi</div>
              <div className="auth-brand-sub">RS ITS Kelas B (1)</div>
            </div>
          </div>
          <h1 id="data-load-title">Data online tidak termuat</h1>
          <p className="auth-error mt16" role="alert">{error}</p>
          <div className="row mt16">
            <button className="btn primary" onClick={() => { setError(''); setLoadAttempt((attempt) => attempt + 1); }}>Coba lagi</button>
            <button className="btn" onClick={signOut}>Keluar</button>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="auth-screen">
      <section className="auth-card" aria-labelledby="auth-title">
        <div className="auth-brand">
          <div className="auth-brand-mark"><BrandMark size={28} /></div>
          <div>
            <div className="auth-brand-name">SIMRS · Instalasi Gizi</div>
            <div className="auth-brand-sub">RS ITS Kelas B (1)</div>
          </div>
        </div>
        <h1 id="auth-title">Masuk ke aplikasi</h1>
        <p className="auth-description">Gunakan akun yang telah dibuat oleh pengelola proyek.</p>
        <form className="auth-form" onSubmit={signIn}>
          <div className="field">
            <label htmlFor="auth-email">Email</label>
            <input
              id="auth-email"
              className="input"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="auth-password">Password</label>
            <input
              id="auth-password"
              className="input"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </div>
          {error && <div className="auth-error" role="alert">{error}</div>}
          <button className="btn primary lg" type="submit" disabled={submitting}>
            {submitting ? 'Memeriksa...' : 'Masuk'}
          </button>
        </form>
        <p className="auth-footnote">Pendaftaran mandiri tidak tersedia. Hubungi pengelola untuk akses.</p>
      </section>
    </main>
  );
}
