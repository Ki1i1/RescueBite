import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { ApiError, apiJson } from "../lib/api";
import type { PortalProfile as Profile, PortalSession } from "../lib/api";
import { Icon } from "./Icon";
import { PasswordField } from "./PasswordField";

export function PortalProfile({
  session,
  onSaved,
  onExpired,
}: {
  session: PortalSession;
  onSaved: (previousToken: string, next: PortalSession) => boolean;
  onExpired: () => void;
}) {
  const { accessToken, user } = session;
  const [profile, setProfile] = useState<Profile | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [newPasswordLength, setNewPasswordLength] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fetchVersion, setFetchVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]);
    void apiJson<Profile>("/auth/profile", {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal,
    }, user.role)
      .then((account) => {
        if (controller.signal.aborted) return;
        if (account.id !== user.id || account.role !== user.role)
          throw new Error("Data profil tidak dapat dimuat.");
        setProfile(account);
        setDisplayName(account.displayName ?? "");
        setEmail(account.email);
        setError("");
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        if (cause instanceof ApiError && cause.status === 401) onExpired();
        else setError("Profil belum dapat dimuat. Silakan coba lagi.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [accessToken, fetchVersion, onExpired, user.id, user.role]);

  const nameChanged = displayName.trim() !== (profile?.displayName ?? "");
  const emailChanged = email.trim().toLowerCase() !== profile?.email.toLowerCase();
  const needsPassword = emailChanged || newPasswordLength > 0;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile || busy || (!nameChanged && !needsPassword)) return;
    const data = new FormData(event.currentTarget);
    const newPassword = String(data.get("newPassword") ?? "");
    const currentPassword = String(data.get("currentPassword") ?? "");
    const name = displayName.trim();
    if (nameChanged && [...name].length < 2) {
      setError("Nama minimal 2 karakter.");
      return;
    }
    if (newPassword && (!newPassword.trim() || new TextEncoder().encode(newPassword).length > 72)) {
      setError("Kata sandi baru harus berisi karakter selain spasi dan maksimal 72 byte.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      const next = await apiJson<PortalSession>("/auth/profile", {
        method: "PATCH",
        headers: { Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({
          displayName: nameChanged ? name : undefined,
          email: emailChanged ? email.trim() : undefined,
          currentPassword: needsPassword ? currentPassword : undefined,
          newPassword: newPassword || undefined,
        }),
      }, user.role);
      if (next.user?.id !== user.id || next.user.role !== user.role || !next.accessToken)
        throw new Error("Sesi baru belum dapat dimuat. Silakan masuk kembali.");
      if (!onSaved(accessToken, next)) {
        setError("Sesi sudah diperbarui. Silakan coba lagi.");
      }
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) onExpired();
      else setError(cause instanceof ApiError ? cause.message : "Profil belum dapat disimpan. Silakan coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <div className="loading-panel" role="status">Memuat profil…</div>;
  if (!profile) {
    return (
      <div className="feedback error" role="alert">
        <span>{error}</span>
        <button onClick={() => { setLoading(true); setFetchVersion((version) => version + 1); }}>Coba lagi</button>
      </div>
    );
  }

  return (
    <section className="panel portal-profile" aria-label="Ubah profil">
      <form onSubmit={submit}>
        <fieldset disabled={busy}>
          <div className="form-grid">
            <label>
              Nama
              <input name="displayName" autoComplete="name" maxLength={80} value={displayName} onChange={(event) => setDisplayName(event.target.value)} />
            </label>
            <label>
              Email
              <input name="email" type="email" autoComplete="username" maxLength={254} required value={email} onChange={(event) => setEmail(event.target.value)} />
            </label>
            <PasswordField label="Kata sandi baru" name="newPassword" autoComplete="new-password" minLength={12} maxLength={72} onChange={(event) => setNewPasswordLength(event.target.value.length)} />
            <PasswordField label="Kata sandi saat ini" name="currentPassword" autoComplete="current-password" maxLength={128} required={needsPassword} />
          </div>
          <p className="form-hint">Untuk mengganti email atau kata sandi, masukkan kata sandi saat ini. Kata sandi baru minimal 12 karakter.</p>
          {error && <p className="feedback error" role="alert">{error}</p>}
          <button type="submit" className="button primary" disabled={busy || (!nameChanged && !needsPassword)}>
            {busy ? "Menyimpan…" : "Simpan profil"} <Icon name="check" />
          </button>
        </fieldset>
      </form>
    </section>
  );
}
