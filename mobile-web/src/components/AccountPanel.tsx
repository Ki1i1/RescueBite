import { useId, useState } from "react";
import type { FormEvent } from "react";
import { API_URL } from "../lib/catalog";
import type { StudentProfile, StudentSession } from "../lib/catalog";
import { Icon } from "./Icon";

const displayNameLimit = 80;
const newPasswordLimit = 72;
const minimumPasswordLength = 8;
const connectionError = "Tidak dapat terhubung. Silakan coba lagi.";

function responseMessage(body: unknown, fallback: string) {
  if (typeof body !== "object" || !body || !("message" in body)) return fallback;
  if (typeof body.message === "string") return body.message;
  if (Array.isArray(body.message))
    return body.message.filter((item) => typeof item === "string").join(" ") || fallback;
  return fallback;
}

function errorMessage(error: unknown) {
  return error instanceof Error &&
    !["TimeoutError", "AbortError", "TypeError"].includes(error.name)
    ? error.message
    : connectionError;
}

function isStudentProfile(body: unknown): body is StudentProfile {
  const profile = body as Partial<StudentProfile> | null;
  return profile?.role === "STUDENT" &&
    typeof profile.id === "string" &&
    typeof profile.email === "string" &&
    (profile.displayName == null || typeof profile.displayName === "string");
}

function requireSession(body: unknown): StudentSession {
  const session = body as Partial<StudentSession> | null;
  if (!isStudentProfile(session?.user))
    throw new Error("Gunakan akun mahasiswa untuk masuk di sini.");
  if (typeof session?.accessToken !== "string" || !session.accessToken)
    throw new Error("Sesi akun belum dapat dimuat. Silakan coba lagi.");
  return { accessToken: session.accessToken, user: session.user };
}

function PasswordInput({
  label,
  name,
  autoComplete,
  disabled,
  required = false,
  onChange,
}: {
  label: string;
  name: string;
  autoComplete: "current-password" | "new-password";
  disabled: boolean;
  required?: boolean;
  onChange?: (value: string) => void;
}) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const buttonLabel = `${visible ? "Sembunyikan" : "Tampilkan"} ${label.toLocaleLowerCase("id")}`;
  return (
    <>
      <label htmlFor={id}>{label}</label>
      <div className="password-field">
        <input
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          minLength={autoComplete === "new-password" ? minimumPasswordLength : undefined}
          maxLength={autoComplete === "new-password" ? newPasswordLimit : undefined}
          autoCapitalize="none"
          spellCheck={false}
          required={required}
          disabled={disabled}
          onChange={onChange ? (event) => onChange(event.target.value) : undefined}
        />
        <button
          type="button"
          className="password-toggle"
          aria-label={buttonLabel}
          aria-controls={id}
          title={buttonLabel}
          onClick={() => setVisible((current) => !current)}
          disabled={disabled}
        >
          <Icon name={visible ? "eye-off" : "eye"} />
        </button>
      </div>
    </>
  );
}

function AuthForm({
  onAuthenticated,
  onExplore,
}: {
  onAuthenticated: (session: StudentSession, registered: boolean) => void;
  onExplore: () => void;
}) {
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email")).trim();
    const password = String(data.get("password"));
    const displayName = String(data.get("displayName") ?? "").trim();
    if (register && displayName.length < 2) {
      setError("Nama minimal 2 karakter.");
      return;
    }
    if (register && new TextEncoder().encode(password).length > newPasswordLimit) {
      setError("Kata sandi terlalu panjang. Gunakan lebih sedikit karakter.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`${API_URL}/auth/${register ? "register" : "login"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(register ? { displayName, email, password } : { email, password }),
        signal: AbortSignal.timeout(12000),
      });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(!register && response.status === 401
          ? "Email atau kata sandi salah."
          : responseMessage(body, register ? "Akun belum berhasil dibuat." : "Login belum berhasil. Silakan coba lagi."));
      onAuthenticated(requireSession(body), register);
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h2>{register ? "Buat akun mahasiswa" : "Masuk sebagai mahasiswa"}</h2>
      <form key={String(register)} onSubmit={submit} className="login-form">
        {register && (
          <>
            <label htmlFor="register-display-name">Nama</label>
            <input
              id="register-display-name"
              name="displayName"
              autoComplete="name"
              minLength={2}
              maxLength={displayNameLimit}
              required
              disabled={busy}
            />
          </>
        )}
        <label htmlFor="email">Email</label>
        <input
          id="email"
          name="email"
          type="email"
          placeholder="nama@email.com"
          autoComplete="username"
          required
          maxLength={254}
          disabled={busy}
        />
        <PasswordInput
          label="Kata sandi"
          name="password"
          autoComplete={register ? "new-password" : "current-password"}
          disabled={busy}
          required
        />
        {register && <p className="account-form-note">Gunakan minimal {minimumPasswordLength} karakter.</p>}
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="button button-green" disabled={busy}>
          {register ? (busy ? "Mendaftarkan..." : "Daftar") : (busy ? "Sedang masuk..." : "Masuk")}
          <Icon name="arrow" />
        </button>
      </form>
      <p className="guest-note">
        {register ? "Sudah punya akun? " : "Belum punya akun? "}
        <button type="button" disabled={busy} onClick={() => { setError(""); setRegister(!register); }}>
          {register ? "Masuk" : "Daftar akun"}
        </button>
      </p>
      <p className="guest-note">
        <button type="button" onClick={onExplore}>Jelajahi tanpa masuk</button>
      </p>
    </>
  );
}

function ProfileEditor({
  profile,
  session,
  onSaved,
  onCancel,
  onExpired,
}: {
  profile: StudentProfile;
  session: StudentSession;
  onSaved: (session: StudentSession) => void;
  onCancel: () => void;
  onExpired: (token: string) => void;
}) {
  const originalName = profile.displayName ?? "";
  const [displayName, setDisplayName] = useState(originalName);
  const [email, setEmail] = useState(profile.email);
  const [newPassword, setNewPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const nameChanged = displayName.trim() !== originalName;
  const emailChanged = email.trim().toLowerCase() !== profile.email.toLowerCase();
  const needsPassword = emailChanged || newPassword.length > 0;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || (!nameChanged && !needsPassword)) return;
    const currentPassword = String(new FormData(event.currentTarget).get("currentPassword") ?? "");
    if (nameChanged && displayName.trim().length < 2) {
      setError("Nama minimal 2 karakter.");
      return;
    }
    if (new TextEncoder().encode(newPassword).length > newPasswordLimit) {
      setError("Kata sandi terlalu panjang. Gunakan lebih sedikit karakter.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`${API_URL}/mobile/profile`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.accessToken}`,
        },
        body: JSON.stringify({
          displayName: nameChanged ? displayName.trim() : undefined,
          email: emailChanged ? email.trim() : undefined,
          newPassword: newPassword || undefined,
          currentPassword: needsPassword ? currentPassword : undefined,
        }),
        signal: AbortSignal.timeout(12000),
      });
      if (response.status === 401) {
        onExpired(session.accessToken);
        return;
      }
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(responseMessage(body, "Perubahan profil belum berhasil disimpan."));
      onSaved(requireSession(body));
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h2>Ubah profil</h2>
      <form onSubmit={submit} className="login-form">
        <label htmlFor="profile-display-name">Nama</label>
        <input
          id="profile-display-name"
          name="displayName"
          autoComplete="name"
          maxLength={displayNameLimit}
          value={displayName}
          onChange={(event) => setDisplayName(event.target.value)}
          disabled={busy}
        />
        <label htmlFor="profile-email">Email</label>
        <input
          id="profile-email"
          name="email"
          type="email"
          autoComplete="username"
          maxLength={254}
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          disabled={busy}
        />
        <PasswordInput
          label="Kata sandi baru"
          name="newPassword"
          autoComplete="new-password"
          disabled={busy}
          onChange={setNewPassword}
        />
        <PasswordInput
          label="Kata sandi saat ini"
          name="currentPassword"
          autoComplete="current-password"
          required={needsPassword}
          disabled={busy}
        />
        <p className="account-form-note">Kata sandi saat ini diperlukan untuk mengganti email atau kata sandi.</p>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="button button-green" disabled={busy || (!nameChanged && !needsPassword)}>
          {busy ? "Menyimpan..." : "Simpan profil"}
        </button>
        <button type="button" className="text-button account-cancel" onClick={onCancel} disabled={busy}>
          Batal
        </button>
      </form>
    </>
  );
}

export function AccountPanel({
  session,
  onAuthenticated,
  onSaved,
  onSignOut,
  onExpired,
  onExplore,
}: {
  session: StudentSession | null;
  onAuthenticated: (session: StudentSession, registered: boolean) => void;
  onSaved: (previousToken: string, session: StudentSession) => void;
  onSignOut: () => void;
  onExpired: (token: string) => void;
  onExplore: () => void;
}) {
  const [editing, setEditing] = useState<StudentProfile | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function editProfile(session: StudentSession) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`${API_URL}/mobile/profile`, {
        headers: { Authorization: `Bearer ${session.accessToken}` },
        signal: AbortSignal.timeout(12000),
      });
      if (response.status === 401) {
        onExpired(session.accessToken);
        return;
      }
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok || !isStudentProfile(body))
        throw new Error(responseMessage(body, "Profil belum bisa dimuat. Silakan coba lagi."));
      setEditing(body);
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function signOut(session: StudentSession) {
    setBusy(true);
    try {
      await fetch(`${API_URL}/auth/logout`, {
        method: "POST",
        headers: { Authorization: `Bearer ${session.accessToken}` },
        signal: AbortSignal.timeout(8000),
      });
    } catch {
      /* Still clear this device when offline. */
    } finally {
      setBusy(false);
      onSignOut();
    }
  }

  if (!session)
    return <div className="account-panel"><AuthForm onAuthenticated={onAuthenticated} onExplore={onExplore} /></div>;

  return (
    <div className="account-panel">
      {editing ? (
        <ProfileEditor
          profile={editing}
          session={session}
          onExpired={onExpired}
          onCancel={() => setEditing(null)}
          onSaved={(next) => {
            onSaved(session.accessToken, next);
            setEditing(null);
          }}
        />
      ) : (
        <>
          <span className="profile-avatar"><Icon name="user" /></span>
          <span className="section-kicker">AKUN MAHASISWA</span>
          <h2 className="profile-name">Halo, {session.user.displayName || "teman RescueBite"}!</h2>
          <p className="profile-email">{session.user.email}</p>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="button button-green profile-edit-button" type="button" disabled={busy} onClick={() => void editProfile(session)}>
            Ubah profil <Icon name="arrow" />
          </button>
          <button className="text-button logout-button" type="button" disabled={busy} onClick={() => void signOut(session)}>
            <Icon name="logout" /> Keluar dari akun
          </button>
        </>
      )}
    </div>
  );
}
