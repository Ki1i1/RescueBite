import { useState } from 'react';
import type { FormEvent } from 'react';
import { apiJson, saveAuth } from '../lib/api';
import type { PortalRole, PortalSession } from '../lib/api';
import { Icon } from './Icon';
import mealPhoto from '../assets/nasi-ayam.png';
import { PasswordField } from './PasswordField';
export default function LoginPage({
  role,
  onRole,
  onLoggedIn,
  onPreview,
}: {
  role: PortalRole;
  onRole: (role: PortalRole) => void;
  onLoggedIn: () => void;
  onPreview: () => void;
}) {
  const [error, setError] = useState(''),
    [loading, setLoading] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError('');
    const form = new FormData(event.currentTarget);
    try {
      const data = await apiJson<PortalSession>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: String(form.get('email')).trim(),
          password: String(form.get('password')),
        }),
      });
      if (data.user.role !== role)
        throw new Error(
          `Gunakan akun ${role === 'ADMIN' ? 'admin' : 'penjual'} untuk portal ini.`,
        );
      saveAuth(data.accessToken, data.user);
      onLoggedIn();
    } catch (err) {
      setError(
        err instanceof Error &&
          err.name !== 'TypeError' &&
          err.name !== 'TimeoutError'
          ? err.message
          : 'Tidak dapat terhubung ke server. Coba lagi.',
      );
    } finally {
      setLoading(false);
    }
  }
  return (
    <main className="login-layout">
      <section className="login-story">
        <div className="brand">rescuebite.</div>
        <span className="eyebrow">
          PORTAL {role === 'ADMIN' ? 'ADMIN' : 'MITRA KANTIN'}
        </span>
        <h1>
          {role === 'ADMIN' ? (
            <>
              Kelola ekosistem.
              <br />
              <em>Tumbuhkan dampak.</em>
            </>
          ) : (
            <>
              Porsi berlebih.
              <br />
              <em>Kesempatan baru.</em>
            </>
          )}
        </h1>
        <p>
          {role === 'ADMIN'
            ? 'Pantau kantin, pesanan, dan makanan yang terselamatkan dalam satu tempat.'
            : 'Hubungkan makanan surplus kantinmu dengan mahasiswa yang mencari porsi baik.'}
        </p>
        <img className="login-meal" src={mealPhoto} alt="" />
      </section>
      <section className="login-panel">
        <div className="role-switch" aria-label="Pilih portal">
          <button
            aria-pressed={role === 'SELLER'}
            onClick={() => {
              setError('');
              onRole('SELLER');
            }}
          >
            Penjual
          </button>
          <button
            aria-pressed={role === 'ADMIN'}
            onClick={() => {
              setError('');
              onRole('ADMIN');
            }}
          >
            Admin
          </button>
        </div>
        <span className="eyebrow">SELAMAT DATANG KEMBALI</span>
        <h2>Masuk sebagai {role === 'ADMIN' ? 'Admin' : 'Penjual'}</h2>
        <p>Gunakan akun RescueBite yang terdaftar.</p>
        <form className="login-form" onSubmit={submit}>
          <label htmlFor="portal-email">Email</label>
          <input
            id="portal-email"
            name="email"
            type="email"
            required
            autoComplete="username"
            placeholder={
              role === 'ADMIN' ? 'admin@rescuebite.id' : 'seller@rescuebite.id'
            }
            disabled={loading}
          />
          <PasswordField
            label="Kata sandi"
            name="password"
            required
            autoComplete="current-password"
            placeholder="Masukkan kata sandi"
            disabled={loading}
          />
          {error && (
            <p className="feedback error" role="alert">
              {error}
            </p>
          )}
          <button className="button primary" disabled={loading}>
            {loading ? 'Sedang masuk...' : 'Masuk ke portal'}
            <Icon name="arrow" />
          </button>
        </form>
        <div className="preview-entry">
          <span>Mau melihat desainnya dulu?</span>
          <button onClick={onPreview}>
            Buka mockup {role === 'ADMIN' ? 'admin' : 'penjual'}
            <Icon name="arrow" />
          </button>
          <small>Data contoh. Bisa dicoba tanpa login.</small>
        </div>
        <a className="student-link" href="http://localhost:5174">
          Buka web mahasiswa <Icon name="arrow" />
        </a>
      </section>
    </main>
  );
}
