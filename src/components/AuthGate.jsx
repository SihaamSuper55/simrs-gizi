import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Eye, EyeOff } from 'lucide-react';
import App from '../App.jsx';
import { supabase } from '../lib/supabaseClient.js';
import { useStore } from '../store.js';
import { ROLES } from '../data/master.js';
import { Logo } from './Shell.jsx';

// Turn Supabase sign-in errors (English, technical) into clear Indonesian messages.
function signInErrorText(err) {
  const msg = (err && err.message ? err.message : '').toLowerCase();
  if (msg.includes('invalid login credentials')) return 'Email atau password salah. Periksa kembali, lalu coba lagi.';
  if (msg.includes('email not confirmed')) return 'Akun ini belum diaktifkan. Hubungi admin SIMRS.';
  if (msg.includes('too many') || err?.status === 429) return 'Terlalu banyak percobaan masuk. Tunggu beberapa menit, lalu coba lagi.';
  if (msg.includes('fetch') || msg.includes('network') || err?.name === 'AuthRetryableFetchError') {
    return 'Tidak dapat terhubung ke server. Periksa koneksi internet, lalu coba lagi.';
  }
  return 'Tidak dapat masuk. Coba lagi, atau hubungi admin SIMRS jika masalah berlanjut.';
}

export default function AuthGate() {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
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
    const loadAccountData = async () => {
      try {
        const { data: profile, error: profileError } = await supabase
          .from('user_profiles')
          .select('role')
          .eq('id', userId)
          .maybeSingle();
        if (profileError) throw profileError;
        if (!profile || !ROLES.some((role) => role.id === profile.role)) {
          throw new Error('Peran akun belum diatur. Hubungi admin SIMRS untuk menetapkan peran melalui Supabase.');
        }
        if (!active) return;

        useStore.getState().setUserProfile(profile.role, session.user.email || '');
        await useStore.getState().loadOnlineData();
        if (active) setDataStatus('ready');
      } catch (loadError) {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : '');
          setDataStatus('error');
        }
      }
    };
    loadAccountData();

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
      if (signInError) setError(signInErrorText(signInError));
    } catch (signInError) {
      setError(signInErrorText(signInError));
    } finally {
      setSubmitting(false);
    }
  };

  const signOut = async () => {
    try {
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) toast.error('Tidak dapat keluar', { description: 'Periksa koneksi internet lalu coba lagi.' });
    } catch (signOutError) {
      toast.error('Tidak dapat keluar', {
        description: 'Periksa koneksi internet lalu coba lagi.',
      });
    }
  };

  if (loading) {
    return <LoadingScreen text="Memeriksa sesi…" />;
  }

  if (session && dataStatus !== 'ready' && dataStatus !== 'error') {
    return <LoadingScreen text="Memuat data online…" />;
  }

  if (session && dataStatus === 'ready') return <App onSignOut={signOut} />;

  if (session && dataStatus === 'error') {
    return (
      <main className="auth-screen">
        <section className="auth-card" aria-labelledby="data-load-title">
          <div className="auth-brand">
            <div className="auth-brand-mark"><Logo size={64} /></div>
            <div>
              <div className="auth-brand-name">SIMRS Instalasi Gizi</div>
              <div className="auth-brand-sub">RS ITS</div>
            </div>
          </div>
          <h1 id="data-load-title">Data online tidak termuat</h1>
          <p className="auth-error mt16" role="alert">Profil peran atau data online tidak dapat dimuat. Lihat detail teknis atau hubungi admin SIMRS.</p>
          {error && (
            <details className="tech-detail mt8">
              <summary>Detail teknis</summary>
              <code>{error}</code>
            </details>
          )}
          <div className="row mt16">
            <button className="btn primary" onClick={() => { setError(''); setLoadAttempt((attempt) => attempt + 1); }}>Coba lagi</button>
            <button className="btn" onClick={signOut}>Keluar</button>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="auth-screen split">
      <aside className="auth-hero">
        <div className="auth-hero-logo"><Logo size={96} /></div>
        <div className="auth-hero-name">SIMRS Instalasi Gizi</div>
        <div className="auth-hero-sub">RS ITS</div>
        <p className="auth-hero-tag">Asuhan gizi, pesanan diet, produksi, dan distribusi makanan pasien.</p>
        <div className="auth-hero-foot">Dikembangkan oleh Teknologi Kedokteran</div>
      </aside>
      <section className="auth-card" aria-labelledby="auth-title">
        <div className="auth-brand">
          <div className="auth-brand-mark"><Logo size={64} /></div>
          <div>
            <div className="auth-brand-name">SIMRS Instalasi Gizi</div>
            <div className="auth-brand-sub">RS ITS</div>
          </div>
        </div>
        <h1 id="auth-title">Masuk</h1>
        <p className="auth-description">Gunakan email dan password akun SIMRS Anda.</p>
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
            <div className="pw-wrap">
              <input
                id="auth-password"
                className="input"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
              <button
                type="button"
                className="pw-toggle"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                aria-pressed={showPassword}
              >
                {showPassword ? <EyeOff size={16} aria-hidden /> : <Eye size={16} aria-hidden />}
              </button>
            </div>
          </div>
          {error && <div className="auth-error" role="alert">{error}</div>}
          <button className="btn primary lg" type="submit" disabled={submitting}>
            {submitting ? 'Memproses…' : 'Masuk'}
          </button>
        </form>
        <p className="auth-footnote">Belum punya akun atau lupa password? Hubungi admin SIMRS.</p>
      </section>
    </main>
  );
}

function LoadingScreen({ text }) {
  return (
    <main className="auth-screen loading-screen" aria-live="polite" aria-busy="true">
      <div className="loading-box">
        <div className="loading-bar" aria-hidden><span /></div>
        <div className="loading-text">{text}</div>
      </div>
    </main>
  );
}
