import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { apiJson, ApiError } from "../lib/api";
import type { PortalRole } from "../lib/api";
import { dateTime } from "../lib/portal";
import type { Merchant } from "../lib/portal";
import { Icon } from "./Icon";
import { Modal } from "./Modal";
import { PasswordField } from "./PasswordField";

interface Account {
  id: string;
  email: string;
  role: PortalRole;
  createdAt: string;
  merchant: Merchant | null;
}

const roleLabels: Record<PortalRole, string> = {
  SELLER: "Penjual",
  ADMIN: "Admin",
};

export function AdminAccounts({
  onExpired,
  onCreated,
}: {
  onExpired: () => void;
  onCreated: () => void;
}) {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [creating, setCreating] = useState(false);

  const loadAccounts = useCallback(
    async (unmountSignal?: AbortSignal) => {
      const timeout = AbortSignal.timeout(15000);
      const signal = unmountSignal
        ? AbortSignal.any([unmountSignal, timeout])
        : timeout;
      try {
        const rows = await apiJson<Account[]>("/admin/accounts", { signal });
        if (!unmountSignal?.aborted) {
          setAccounts(rows);
          setError("");
        }
      } catch (error) {
        if (unmountSignal?.aborted) return;
        if (error instanceof ApiError && error.status === 401) onExpired();
        else setError("Daftar akun belum dapat dimuat. Coba perbarui.");
      } finally {
        if (!unmountSignal?.aborted) setLoading(false);
      }
    },
    [onExpired],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadAccounts(controller.signal);
    return () => controller.abort();
  }, [loadAccounts]);

  const visibleAccounts = accounts.filter(
    ({ role, email, merchant }) =>
      (filter === "all" || role === filter) &&
      `${email} ${merchant?.name ?? ""}`
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );

  function refresh() {
    setLoading(true);
    void loadAccounts();
  }

  function added(account: Account) {
    setAccounts((current) => [
      account,
      ...current.filter(({ id }) => id !== account.id),
    ]);
    setQuery("");
    setFilter("all");
    setCreating(false);
    setNotice(
      `Akun ${roleLabels[account.role].toLowerCase()} ${account.email} berhasil dibuat.`,
    );
    onCreated();
  }

  return (
    <>
      {notice && (
        <p className="feedback success" role="status">
          <Icon name="check" />
          {notice}
        </p>
      )}
      {error && (
        <p className="feedback error" role="alert">
          {error}
        </p>
      )}
      <section className="panel" aria-label="Daftar akun pengelola">
        <div className="list-toolbar">
          <div className="search-field">
            <Icon name="search" />
            <input
              type="search"
              aria-label="Cari akun"
              placeholder="Cari email atau kantin…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <select
            aria-label="Filter peran"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          >
            <option value="all">Semua peran</option>
            <option value="SELLER">Penjual</option>
            <option value="ADMIN">Admin</option>
          </select>
          <button
            className="button secondary compact"
            onClick={refresh}
            disabled={loading}
          >
            <Icon name="refresh" /> Perbarui
          </button>
          <button
            className="button primary compact"
            disabled={loading}
            onClick={() => {
              setNotice("");
              setCreating(true);
            }}
          >
            <span className="plus" aria-hidden="true">
              +
            </span>{" "}
            Tambah akun
          </button>
        </div>
        {loading ? (
          <div className="loading-panel" role="status">
            Memuat akun…
          </div>
        ) : visibleAccounts.length ? (
          <div className="table-scroll">
            <table>
              <caption className="sr-only">Akun penjual dan admin</caption>
              <thead>
                <tr>
                  <th scope="col">Email</th>
                  <th scope="col">Peran</th>
                  <th scope="col">Kantin</th>
                  <th scope="col">Dibuat</th>
                </tr>
              </thead>
              <tbody>
                {visibleAccounts.map((account) => (
                  <tr key={account.id}>
                    <td>
                      <strong>{account.email}</strong>
                    </td>
                    <td>
                      <span className="badge">{roleLabels[account.role]}</span>
                    </td>
                    <td>
                      {account.merchant ? (
                        <>
                          <strong>{account.merchant.name}</strong>
                          <span>{account.merchant.locationName}</span>
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td>{dateTime(account.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          !error && (
            <div className="empty-panel">
              <Icon name="user" />
              <h3>
                {query || filter !== "all"
                  ? "Tidak ada akun yang cocok"
                  : "Belum ada akun pengelola"}
              </h3>
            </div>
          )
        )}
      </section>
      {creating && (
        <CreateAccountForm
          onClose={() => setCreating(false)}
          onCreated={added}
          onExpired={onExpired}
        />
      )}
    </>
  );
}

function CreateAccountForm({
  onClose,
  onCreated,
  onExpired,
}: {
  onClose: () => void;
  onCreated: (account: Account) => void;
  onExpired: () => void;
}) {
  const [role, setRole] = useState<PortalRole>("SELLER");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email")).trim();
    const password = String(form.get("password"));
    if (!password.trim() || new TextEncoder().encode(password).length > 72) {
      setError(
        "Kata sandi harus berisi minimal 12 karakter, maksimal 72 byte, dan tidak boleh hanya spasi.",
      );
      return;
    }

    const merchant =
      role === "SELLER"
        ? {
            merchantName: String(form.get("merchantName")).trim(),
            locationName: String(form.get("locationName")).trim(),
          }
        : {};
    setBusy(true);
    setError("");
    try {
      const account = await apiJson<Account>("/admin/accounts", {
        method: "POST",
        body: JSON.stringify({ email, password, role, ...merchant }),
      });
      onCreated(account);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) onExpired();
      else if (
        error instanceof ApiError &&
        error.status < 500 &&
        error.status !== 408
      )
        setError(error.message);
      else
        setError(
          "Hasil pembuatan akun belum dapat dipastikan. Tutup dialog dan perbarui daftar akun sebelum mengirim lagi.",
        );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Tambah akun" onClose={busy ? () => {} : onClose}>
      <div className="offer-form">
        <h2>Tambah akun</h2>
        <form onSubmit={submit}>
          <fieldset disabled={busy}>
            <div className="form-grid">
              <label className="full-width">
                <span id="account-role-label">Peran</span>
                <select
                  name="role"
                  aria-labelledby="account-role-label"
                  value={role}
                  onChange={(event) =>
                    setRole(event.target.value as PortalRole)
                  }
                >
                  <option value="SELLER">Penjual</option>
                  <option value="ADMIN">Admin</option>
                </select>
              </label>
              <label className="full-width">
                Email
                <input
                  type="email"
                  name="email"
                  autoComplete="off"
                  maxLength={254}
                  required
                />
              </label>
              <div className="full-width">
                <PasswordField
                  label="Kata sandi awal"
                  name="password"
                  autoComplete="new-password"
                  minLength={12}
                  maxLength={72}
                  aria-describedby="account-password-hint"
                  required
                />
              </div>
              {role === "SELLER" && (
                <>
                  <label>
                    Nama kantin
                    <input
                      name="merchantName"
                      minLength={2}
                      maxLength={100}
                      required
                    />
                  </label>
                  <label>
                    Lokasi kantin
                    <input
                      name="locationName"
                      minLength={2}
                      maxLength={200}
                      required
                    />
                  </label>
                </>
              )}
            </div>
            <p className="form-hint" id="account-password-hint">
              Gunakan minimal 12 karakter. Berikan kata sandi secara pribadi
              kepada pemilik akun.
            </p>
            {role === "ADMIN" && (
              <p className="feedback warning">
                Akun ini memiliki akses admin penuh, termasuk membuat akun admin
                lain.
              </p>
            )}
            {error && (
              <p className="feedback error" role="alert">
                {error}
              </p>
            )}
            <button type="submit" className="button primary">
              {busy ? "Membuat akun…" : "Buat akun"} <Icon name="check" />
            </button>
          </fieldset>
        </form>
      </div>
    </Modal>
  );
}
