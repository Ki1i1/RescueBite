import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import LoginPage from "./components/LoginPage";
import { AdminAccounts } from "./components/AdminAccounts";
import CreateOfferForm from "./components/CreateOfferForm";
import { Icon } from "./components/Icon";
import { Modal } from "./components/Modal";
import { PortalProfile } from "./components/PortalProfile";
import { apiJson, ApiError, clearAuth, getSession, saveAuth, sessionKey } from "./lib/api";
import type { PortalRole, PortalSession } from "./lib/api";
import {
  dateTime,
  demoAdmin,
  demoSeller,
  productStatus,
  rupiah,
  statusLabel,
} from "./lib/portal";
import type {
  AdminData,
  Merchant,
  Order,
  Product,
  SellerData,
} from "./lib/portal";

type View =
  "overview" | "products" | "orders" | "merchants" | "accounts" | "guide" | "profile";
const urlRole = () =>
  new URLSearchParams(location.search).get("role") === "admin"
    ? "ADMIN"
    : "SELLER";
function setUrl(role: PortalRole, demo: boolean) {
  const url = new URL(location.href);
  url.searchParams.set("role", role.toLowerCase());
  if (demo) url.searchParams.set("preview", "1");
  else url.searchParams.delete("preview");
  history.replaceState(null, "", url);
}
export default function App() {
  const [role, setRole] = useState<PortalRole>(urlRole),
    [demo, setDemo] = useState(
      () => new URLSearchParams(location.search).get("preview") === "1",
    ),
    [session, setSession] = useState(() => getSession(urlRole()));
  const expired = useCallback(() => {
    clearAuth(role);
    setSession(null);
  }, [role]);
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === sessionKey(role) || event.key === null)
        setSession(getSession(role));
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [role]);

  function saveProfile(previousToken: string, next: PortalSession) {
    if (getSession(role)?.accessToken !== previousToken) return false;
    saveAuth(next.accessToken, next.user);
    setSession(next);
    return true;
  }
  async function logout() {
    if (!demo) {
      const session = getSession(role);
      try {
        await apiJson("/auth/logout", {
          method: "POST",
          headers: { Authorization: `Bearer ${session?.accessToken}` },
        }, role);
      } catch {
        /* Local credentials are cleared even if the server is unavailable. */
      }
      clearAuth(role);
    }
    setSession(getSession(role));
    setDemo(false);
    setUrl(role, false);
  }
  function chooseRole(next: PortalRole) {
    setRole(next);
    setSession(getSession(next));
    setUrl(next, false);
  }
  return session || demo ? (
    <Portal
      key={`${role}-${demo}-${session?.user.id ?? "preview"}`}
      role={role}
      demo={demo}
      session={session}
      onLogout={logout}
      onExpired={expired}
      onProfileSaved={saveProfile}
    />
  ) : (
    <LoginPage
      key={role}
      role={role}
      onRole={chooseRole}
      onLoggedIn={() => setSession(getSession(role))}
      onPreview={() => {
        setDemo(true);
        setUrl(role, true);
      }}
    />
  );
}

function Badge({ status }: { status: string }) {
  return (
    <span className={`badge status-${status.toLowerCase()}`}>
      {statusLabel[status] || status}
    </span>
  );
}
function Empty({ message }: { message: string }) {
  return (
    <div className="empty-panel">
      <Icon name="bag" />
      <h3>{message}</h3>
      <p>Data akan tampil setelah ada aktivitas di RescueBite.</p>
    </div>
  );
}
function Stat({
  label,
  value,
  note,
  icon,
}: {
  label: string;
  value: number | string;
  note: string;
  icon: "bag" | "leaf" | "user" | "pin";
}) {
  return (
    <article className="stat-card">
      <div>
        <span>{label}</span>
        <Icon name={icon} />
      </div>
      <strong>{value}</strong>
      <p>{note}</p>
    </article>
  );
}

function Portal({
  role,
  demo,
  session,
  onLogout,
  onExpired,
  onProfileSaved,
}: {
  role: PortalRole;
  demo: boolean;
  session: PortalSession | null;
  onLogout: () => void;
  onExpired: () => void;
  onProfileSaved: (previousToken: string, next: PortalSession) => boolean;
}) {
  const allowedViews: View[] =
    role === "ADMIN"
      ? [
          "overview",
          "merchants",
          "orders",
          "guide",
          ...(demo ? [] : ["accounts" as const, "profile" as const]),
        ]
      : ["overview", "products", "orders", "guide", ...(demo ? [] : ["profile" as const])];
  const initialView = () =>
    allowedViews.includes(location.hash.slice(1) as View)
      ? (location.hash.slice(1) as View)
      : "overview";
  const [view, setView] = useState<View>(initialView),
    [seller, setSeller] = useState<SellerData | null>(() =>
      demo && role === "SELLER" ? demoSeller() : null,
    ),
    [admin, setAdmin] = useState<AdminData | null>(() =>
      demo && role === "ADMIN" ? demoAdmin() : null,
    );
  const [loading, setLoading] = useState(!demo),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [query, setQuery] = useState(""),
    [status, setStatus] = useState("all"),
    [creating, setCreating] = useState(false),
    [selected, setSelected] = useState<Product | null>(null);
  const [editing, setEditing] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState<Product | null>(null);
  const [orderDetail, setOrderDetail] = useState<Order | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [clock, setClock] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setClock(Date.now()), 30000);
    const navigate = () => {
      setView(initialView());
      setQuery("");
      setStatus("all");
    };
    window.addEventListener("hashchange", navigate);
    return () => {
      clearInterval(timer);
      window.removeEventListener("hashchange", navigate);
    };
  }, [role, demo]);
  const [redeeming, setRedeeming] = useState<Order | null>(null),
    [changing, setChanging] = useState<Merchant | null>(null),
    [busy, setBusy] = useState(false),
    [actionError, setActionError] = useState("");
  const load = useCallback(
    async (signal?: AbortSignal) => {
      const data = await apiJson<SellerData | AdminData>(
        role === "SELLER" ? "/seller/dashboard" : "/admin/dashboard",
        { signal },
      );
      if (signal?.aborted) return;
      if (role === "SELLER") setSeller(data as SellerData);
      else setAdmin(data as AdminData);
      setUpdatedAt(new Date());
      setError("");
      return data;
    },
    [role],
  );
  useEffect(() => {
    if (demo) return;
    const controller = new AbortController();
    let cancelled = false;
    const timeout = setTimeout(() => controller.abort(), 15000);
    Promise.resolve()
      .then(() => load(controller.signal))
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) onExpired();
        else
          setError(
            err instanceof Error && err.name !== "TypeError"
              ? err.message
              : "Tidak dapat terhubung ke server.",
          );
      })
      .finally(() => {
        clearTimeout(timeout);
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [demo, load, onExpired]);
  async function refresh() {
    if (demo) {
      setNotice(
        "Mockup menggunakan data contoh. Muat ulang halaman untuk meresetnya.",
      );
      return;
    }
    setLoading(true);
    setError("");
    try {
      await load();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) onExpired();
      else
        setError(
          err instanceof Error ? err.message : "Gagal memperbarui data.",
        );
    } finally {
      setLoading(false);
    }
  }
  function go(next: View) {
    location.hash = next;
    setView(next);
    setQuery("");
    setStatus("all");
    setNotice("");
  }
  const isAdmin = role === "ADMIN",
    data = isAdmin ? admin : seller,
    orders = data?.orders || [];
  const tabs = [
    { id: "overview", label: "Ringkasan", icon: "grid" },
    ...(isAdmin
      ? [{ id: "merchants", label: "Kantin", icon: "pin" }]
      : [{ id: "products", label: "Penawaran", icon: "bag" }]),
    { id: "orders", label: isAdmin ? "Transaksi" : "Pesanan", icon: "clock" },
    ...(isAdmin && !demo
      ? [{ id: "accounts", label: "Akun", icon: "user" }]
      : []),
    { id: "guide", label: "Panduan", icon: "info" },
  ] as const;
  const search = (text: string) =>
    text.toLowerCase().includes(query.trim().toLowerCase());
  const products = (seller?.products || []).filter(
    (p) => search(p.name) && (status === "all" || productStatus(p) === status),
  );
  const merchants = (admin?.merchants || []).filter(
    (m) =>
      search(`${m.name} ${m.locationName} ${m.ownerEmail}`) &&
      (status === "all" || m.status === status),
  );
  const visibleOrders = orders.filter(
    (o) =>
      search(
        `${o.productName} ${o.studentEmail} ${o.merchantName || ""} ${o.id}`,
      ) &&
      (status === "all" || o.status === status),
  );
  const inactive = !isAdmin && seller?.merchant.status !== "ACTIVE";
  const canRedeem = (order: Order) =>
    !inactive &&
    !loading &&
    !error &&
    order.status === "PAID" &&
    (!order.pickupStart || new Date(order.pickupStart).getTime() <= clock) &&
    (!order.pickupEnd || new Date(order.pickupEnd).getTime() > clock);
  function openRedeem(order: Order) {
    setActionError("");
    setRedeeming(order);
  }
  async function redeem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!redeeming || busy) return;
    const code = String(new FormData(event.currentTarget).get("code"))
      .trim()
      .toUpperCase();
    setBusy(true);
    setActionError("");
    try {
      if (demo) {
        if (code !== "RB-DEMO01")
          throw new Error("Gunakan kode contoh RB-DEMO01.");
        setSeller((current) => {
          if (!current) return current;
          const nextOrders = current.orders.map((o) =>
            o.id === redeeming.id ? { ...o, status: "COMPLETED" } : o,
          );
          return {
            ...current,
            orders: nextOrders,
            summary: {
              ...current.summary,
              incomingOrders: nextOrders.filter((o) => o.status === "PAID")
                .length,
              soldToday: current.summary.soldToday + redeeming.quantity,
              foodRescuedToday:
                current.summary.foodRescuedToday + redeeming.quantity,
              revenueToday: current.summary.revenueToday + redeeming.totalPrice,
            },
          };
        });
      } else
        await apiJson(`/seller/orders/${redeeming.id}/redeem`, {
          method: "POST",
          body: JSON.stringify({ pickupCode: code }),
        });
      setRedeeming(null);
      setNotice(
        demo
          ? "Pengambilan selesai di mockup. Database tidak diubah."
          : "Pengambilan berhasil diverifikasi. Pesanan selesai.",
      );
      if (!demo) await refresh();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onExpired();
      } else if (
        demo ||
        (err instanceof ApiError && err.status < 500 && err.status !== 408)
      ) {
        setActionError(
          err instanceof Error ? err.message : "Gagal memverifikasi pesanan.",
        );
      } else {
        try {
          const latest = (await load()) as SellerData;
          const current = latest.orders.find(
            (order) => order.id === redeeming.id,
          );
          if (current?.status === "COMPLETED") {
            setRedeeming(null);
            setNotice("Pengambilan sudah tercatat. Pesanan selesai.");
          } else if (
            current?.status === "PAID" &&
            latest.merchant.status === "ACTIVE" &&
            (!current.pickupStart ||
              new Date(current.pickupStart).getTime() <= Date.now()) &&
            (!current.pickupEnd ||
              new Date(current.pickupEnd).getTime() > Date.now())
          ) {
            setRedeeming(current);
            setActionError("Pengambilan belum tercatat. Silakan coba lagi.");
          } else {
            setRedeeming(null);
            setNotice("Periksa status terbaru di daftar pesanan.");
          }
        } catch (statusError) {
          if (statusError instanceof ApiError && statusError.status === 401)
            onExpired();
          else {
            setRedeeming(null);
            setNotice("");
            setError(
              "Hasil verifikasi belum dapat dipastikan. Perbarui daftar pesanan sebelum mencoba lagi.",
            );
          }
        }
      }
    } finally {
      setBusy(false);
    }
  }
  async function changeMerchant() {
    if (!changing || busy) return;
    const next = changing.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    setBusy(true);
    setActionError("");
    try {
      if (demo)
        setAdmin((current) =>
          current
            ? {
                ...current,
                merchants: current.merchants.map((m) =>
                  m.id === changing.id ? { ...m, status: next } : m,
                ),
                summary: {
                  ...current.summary,
                  activeMerchants:
                    current.summary.activeMerchants +
                    (next === "ACTIVE" ? 1 : -1),
                },
              }
            : current,
        );
      else
        await apiJson(`/admin/merchants/${changing.id}/status`, {
          method: "PATCH",
          body: JSON.stringify({ status: next }),
        });
      setChanging(null);
      setNotice(
        `${changing.name} berhasil ${next === "ACTIVE" ? "diaktifkan" : "dinonaktifkan"}${demo ? " di mockup" : ""}.`,
      );
      if (!demo) await refresh();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) onExpired();
      else
        setActionError(
          err instanceof Error ? err.message : "Gagal memperbarui kantin.",
        );
    } finally {
      setBusy(false);
    }
  }
  function updateProducts(update: (products: Product[]) => Product[]) {
    setSeller((current) => {
      if (!current) return current;
      const products = update(current.products);
      return {
        ...current,
        products,
        summary: {
          ...current.summary,
          activeProducts: products.filter((product) => productStatus(product) === "ACTIVE").length,
        },
      };
    });
  }
  async function savedOffer(product?: Product) {
    if (product?.id) {
      updateProducts((items) =>
        editing
          ? items.map((item) => item.id === product.id ? product : item)
          : [product, ...items],
      );
    }
    if (!demo) await refresh();
    setCreating(false);
    setEditing(null);
    setNotice(
      editing
        ? "Perubahan penawaran tersimpan."
        : demo
          ? "Penawaran ditambahkan ke mockup. Database tidak diubah."
          : "Penawaran terbit dan tersedia di katalog mahasiswa.",
    );
  }
  async function deleteOffer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!deleting || busy) return;
    setBusy(true);
    setActionError("");
    try {
      if (!demo) {
        await apiJson(`/seller/offers/${deleting.id}`, { method: "DELETE" });
      }
      updateProducts((items) => items.filter((item) => item.id !== deleting.id));
      if (!demo) await refresh();
      setDeleting(null);
      setNotice("Penawaran berhasil dihapus.");
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) onExpired();
      else
        setActionError(
          err instanceof Error ? err.message : "Penawaran belum dapat dihapus.",
        );
    } finally {
      setBusy(false);
    }
  }
  function orderTable(rows: Order[]) {
    return rows.length ? (
      <div className="table-scroll">
        <table>
          <caption className="sr-only">
            {isAdmin ? "Transaksi terbaru" : "Pesanan kantin"}
          </caption>
          <thead>
            <tr>
              <th>Pesanan</th>
              {isAdmin && <th>Kantin</th>}
              <th>Jumlah</th>
              <th>Total</th>
              <th>Status</th>
              <th>{isAdmin ? "Waktu" : "Pengambilan"}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((o) => (
              <tr key={o.id}>
                <td>
                  <button
                    className="order-detail-link"
                    onClick={() => setOrderDetail(o)}
                    aria-label={`Detail pesanan ${o.id}`}
                  >
                    {o.productName}
                  </button>
                  <span>{o.studentEmail}</span>
                  <small>#{o.id.slice(0, 8)}</small>
                </td>
                {isAdmin && <td>{o.merchantName}</td>}
                <td>{o.quantity} porsi</td>
                <td className="money">{rupiah(o.totalPrice)}</td>
                <td>
                  <Badge status={o.status} />
                </td>
                <td>
                  {!isAdmin && o.status === "PAID" ? (
                    <button
                      className="table-action"
                      disabled={!demo && !canRedeem(o)}
                      title={
                        !canRedeem(o)
                          ? "Kantin nonaktif atau di luar jadwal pengambilan"
                          : undefined
                      }
                      onClick={() => openRedeem(o)}
                    >
                      Verifikasi <Icon name="arrow" />
                    </button>
                  ) : (
                    <span>{dateTime(o.createdAt)}</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    ) : (
      <Empty message="Belum ada pesanan" />
    );
  }
  return (
    <div className="portal-layout">
      <a className="skip-link" href="#portal-main">
        Langsung ke konten
      </a>
      <aside className="sidebar">
        <div className="brand">rescuebite.</div>
        <span className="sidebar-label">
          PORTAL {isAdmin ? "ADMIN" : "PENJUAL"}
        </span>
        <nav aria-label="Navigasi portal">
          {tabs.map((t) => (
            <button
              key={t.id}
              className={view === t.id ? "active" : ""}
              aria-current={view === t.id ? "page" : undefined}
              onClick={() => go(t.id as View)}
            >
              <Icon
                name={
                  t.icon as "grid" | "pin" | "bag" | "clock" | "info" | "user"
                }
              />
              {t.label}
              {t.id === "orders" &&
                !isAdmin &&
                Boolean(seller?.summary.incomingOrders) && (
                  <span>{seller?.summary.incomingOrders}</span>
                )}
            </button>
          ))}
        </nav>
        <div className="sidebar-impact">
          <strong>Setiap porsi berarti.</strong>
          <p>Kesempatan kedua untuk makanan baik di kampus.</p>
        </div>
        <div className="sidebar-bottom">
          <div className="avatar">
            <Icon name="user" />
          </div>
          <div>
            <strong>
              {demo
                ? "Akun contoh"
                : session?.user.displayName || (isAdmin
                  ? "Administrator"
                  : "Mitra kantin")}
            </strong>
            <span>
              {demo ? "Mockup interaktif" : session?.user.email}
            </span>
          </div>
        </div>
        <button className="logout" onClick={onLogout}>
          <Icon name="logout" />
          {demo ? "Keluar dari mockup" : "Keluar"}
        </button>
      </aside>
      <div className="portal-body">
        <header className="portal-header">
          <span>
            Portal <span>/</span>{" "}
            <strong>{isAdmin ? "Admin" : "Penjual"}</strong>
          </span>
          <div>
            <span className="role-badge">
              <span />
              {demo ? "Mockup" : isAdmin ? "Akses admin" : "Akses penjual"}
            </span>
            <span className="header-date">
              {new Date().toLocaleDateString("id-ID", {
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </span>
            {!demo && (
              <button
                className="portal-profile-button"
                aria-current={view === "profile" ? "page" : undefined}
                onClick={() => go("profile")}
              >
                <Icon name="user" /> Profil
              </button>
            )}
          </div>
        </header>
        <main id="portal-main" className="portal-main">
          {demo && (
            <div className="demo-banner">
              <span>
                <Icon name="info" />
                <strong>Mockup interaktif</strong> · Data contoh. Tindakan tidak
                disimpan ke database.
              </span>
              <button onClick={onLogout}>
                Gunakan data asli <Icon name="arrow" />
              </button>
            </div>
          )}
          <div className="page-heading">
            <div>
              <span className="eyebrow">
                {isAdmin
                  ? "PANTAU. KELOLA. TUMBUHKAN."
                  : seller?.merchant.name || "MITRA RESCUEBITE"}
              </span>
              <h1>
                {view === "overview"
                  ? "Semua terpantau, lebih tenang."
                  : view === "products"
                    ? "Penawaran kantinmu."
                    : view === "merchants"
                      ? "Kantin dalam satu tempat."
                      : view === "accounts"
                        ? "Akun pengelola"
                        : view === "profile"
                          ? "Pengaturan profil"
                          : view === "guide"
                          ? "Langkah kecil, alur yang jelas."
                          : isAdmin
                            ? "Pantau setiap transaksi."
                            : "Pesanan mahasiswa."}
              </h1>
              <p>
                {view === "overview"
                  ? "Ringkasan aktivitas dan porsi baik yang terus bergerak."
                  : view === "products"
                    ? "Kelola penawaran surplus dan periksa sisa porsi."
                    : view === "merchants"
                      ? "Pantau mitra dan atur ketersediaan kantin di katalog."
                      : view === "accounts"
                        ? "Buat akun admin baru atau hubungkan akun penjual dengan kantinnya."
                        : view === "profile"
                          ? "Kelola nama, email, dan kata sandi akunmu."
                          : view === "guide"
                          ? "Panduan menawarkan, memesan, dan mengambil makanan surplus."
                          : isAdmin
                            ? "Menampilkan hingga 100 transaksi terbaru. Semua pembayaran masih simulasi."
                            : "Menampilkan hingga 20 pesanan terbaru dari kantin Anda."}
              </p>
            </div>
            {view !== "accounts" && view !== "profile" && (
              <div className="heading-actions">
                <button
                  className="button secondary compact"
                  disabled={loading}
                  onClick={refresh}
                >
                  <Icon name="refresh" />
                  {loading ? "Memuat..." : "Perbarui"}
                </button>
                {!isAdmin && view !== "guide" && (
                  <button
                    className="button primary compact"
                    disabled={!demo && inactive}
                    onClick={() => setCreating(true)}
                  >
                    <span className="plus" aria-hidden="true">
                      +
                    </span>
                    Tambah penawaran
                  </button>
                )}
              </div>
            )}
          </div>
          {view === "accounts" && isAdmin && !demo && (
            <AdminAccounts
              onExpired={onExpired}
              onCreated={() => {
                void refresh();
              }}
            />
          )}
          {view === "profile" && session && !demo && (
            <PortalProfile
              key={session.accessToken}
              session={session}
              onExpired={onExpired}
              onSaved={(previousToken, next) => {
                if (!onProfileSaved(previousToken, next)) return false;
                setNotice("Profil berhasil disimpan.");
                return true;
              }}
            />
          )}
          {view !== "accounts" && view !== "profile" && updatedAt && (
            <p className="sync-note" role="status">
              Terakhir diperbarui{" "}
              {updatedAt.toLocaleTimeString("id-ID", {
                timeZone: "Asia/Jakarta",
              })}{" "}
              WIB · Pembayaran simulasi
            </p>
          )}
          {view !== "accounts" && notice && (
            <p className="feedback success" role="status">
              <Icon name="check" />
              {notice}
            </p>
          )}
          {view !== "accounts" && view !== "profile" && error && (
            <div className="feedback error" role="alert">
              <span>{error}</span>
              <button onClick={refresh}>Coba lagi</button>
            </div>
          )}
          {view !== "profile" && seller?.merchant.status === "INACTIVE" && (
            <p className="feedback warning">
              Kantin sedang nonaktif. Penawaran tidak muncul di katalog; hubungi
              admin untuk mengaktifkannya.
            </p>
          )}
          {view !== "accounts" && view !== "profile" && loading && !data && (
            <div className="loading-panel" role="status">
              Memuat data portal...
            </div>
          )}
          {view === "overview" && data && (
            <>
              <section className="stats-grid" aria-label="Ringkasan aktivitas">
                {isAdmin && admin ? (
                  <>
                    <Stat
                      label="Kantin aktif"
                      value={admin.summary.activeMerchants}
                      note="Mitra yang tersedia di katalog"
                      icon="pin"
                    />
                    <Stat
                      label="Mahasiswa"
                      value={admin.summary.studentCount}
                      note="Akun mahasiswa terdaftar"
                      icon="user"
                    />
                    <Stat
                      label="Menunggu pembayaran"
                      value={admin.summary.pendingOrders}
                      note="Pesanan belum dibayar"
                      icon="bag"
                    />
                    <Stat
                      label="Porsi terambil"
                      value={admin.summary.mealsRescued}
                      note="Total porsi selesai diambil"
                      icon="leaf"
                    />
                  </>
                ) : seller ? (
                  <>
                    <Stat
                      label="Penawaran aktif"
                      value={seller.summary.activeProducts}
                      note="Stok tersedia, waktu belum lewat"
                      icon="bag"
                    />
                    <Stat
                      label="Siap diambil"
                      value={seller.summary.incomingOrders}
                      note="Pesanan sudah dibayar"
                      icon="user"
                    />
                    <Stat
                      label="Porsi terambil hari ini"
                      value={seller.summary.soldToday}
                      note="Pengambilan hari ini · WIB"
                      icon="leaf"
                    />
                    <Stat
                      label="Nilai simulasi hari ini"
                      value={rupiah(seller.summary.revenueToday)}
                      note="Simulasi · pesanan selesai"
                      icon="bag"
                    />
                  </>
                ) : null}
              </section>
              <div className="overview-grid">
                <section className="welcome-card">
                  <span className="eyebrow">PORSI BAIK, DAMPAK BAIK</span>
                  <h2>
                    {isAdmin ? (
                      <>
                        Kampus lebih hemat.
                        <br />
                        <em>Ekosistem lebih baik.</em>
                      </>
                    ) : (
                      <>
                        Surplus hari ini.
                        <br />
                        <em>Jadi pilihan mereka.</em>
                      </>
                    )}
                  </h2>
                  <p>
                    {isAdmin
                      ? "Awasi kantin dan transaksi agar penawaran tetap tersedia dari mitra yang aktif."
                      : "Tambahkan makanan surplus sebelum waktu pengambilan berakhir. Porsi berikutnya bisa jadi favorit mahasiswa."}
                  </p>
                  <button
                    className="button lime"
                    disabled={!isAdmin && !demo && inactive}
                    onClick={() =>
                      isAdmin ? go("merchants") : setCreating(true)
                    }
                  >
                    {isAdmin ? "Lihat kantin" : "Terbitkan penawaran"}
                    <Icon name="arrow" />
                  </button>
                </section>
                <section className="flow-card">
                  <div className="card-heading">
                    <h2>Alur pesanan</h2>
                    <span>{isAdmin ? "100" : "20"} terbaru</span>
                  </div>
                  {["PENDING_PAYMENT", "PAID", "COMPLETED"].map((s) => {
                    const count = orders.filter((o) => o.status === s).length;
                    return (
                      <div className="flow-row" key={s}>
                        <div>
                          <span>{statusLabel[s]}</span>
                          <strong>{count}</strong>
                        </div>
                        <div className="flow-track">
                          <span
                            className={`flow-${s.toLowerCase()}`}
                            style={{
                              width: `${orders.length ? (count / orders.length) * 100 : 0}%`,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                  <p className="flow-note">
                    <Icon name="info" />
                    Pembayaran simulasi, tanpa uang nyata.
                  </p>
                </section>
              </div>
              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <span className="eyebrow">AKTIVITAS TERBARU</span>
                    <h2>{isAdmin ? "Transaksi terbaru" : "Pesanan terbaru"}</h2>
                  </div>
                  <button className="text-button" onClick={() => go("orders")}>
                    Lihat semua <Icon name="arrow" />
                  </button>
                </div>
                {orderTable(orders.slice(0, 5))}
              </section>
              <div className="impact-footer">
                <Icon name="leaf" />
                <span>
                  {isAdmin && admin
                    ? `${rupiah(admin.summary.completedValue)} total nilai pesanan selesai (simulasi).`
                    : seller
                      ? `${seller.summary.foodRescuedToday} porsi sudah diambil hari ini. Setiap porsi berarti.`
                      : ""}
                </span>
              </div>
            </>
          )}
          {["products", "merchants", "orders"].includes(view) && data && (
            <section className="panel">
              <div className="list-toolbar">
                <div className="search-field">
                  <Icon name="search" />
                  <input
                    type="search"
                    aria-label="Cari data portal"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={
                      view === "products"
                        ? "Cari nama makanan..."
                        : view === "merchants"
                          ? "Cari kantin atau lokasi..."
                          : "Cari makanan, mahasiswa, atau ID..."
                    }
                  />
                </div>
                <select
                  aria-label="Filter status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                >
                  <option value="all">Semua status</option>
                  {(view === "products"
                    ? ["ACTIVE", "SOLD_OUT", "EXPIRED"]
                    : view === "merchants"
                      ? ["ACTIVE", "INACTIVE"]
                      : [
                          "PENDING_PAYMENT",
                          "PAID",
                          "COMPLETED",
                          "CANCELLED",
                          "EXPIRED",
                          "FAILED",
                        ]
                  ).map((s) => (
                    <option key={s} value={s}>
                      {statusLabel[s]}
                    </option>
                  ))}
                </select>
                <span>
                  {view === "products"
                    ? products.length
                    : view === "merchants"
                      ? merchants.length
                      : visibleOrders.length}{" "}
                  hasil
                </span>
              </div>
              {view === "orders" && orderTable(visibleOrders)}
              {view === "products" &&
                (products.length ? (
                  <div className="table-scroll">
                    <table>
                      <caption className="sr-only">
                        Penawaran makanan surplus
                      </caption>
                      <thead>
                        <tr>
                          <th>Makanan</th>
                          <th>Harga surplus</th>
                          <th>Sisa porsi</th>
                          <th>Jadwal pengambilan</th>
                          <th>Status</th>
                          <th>Kelola</th>
                        </tr>
                      </thead>
                      <tbody>
                        {products.map((p) => (
                          <tr key={p.id}>
                            <td>
                              <div className="product-cell">
                                <span className="product-avatar">
                                  <Icon name="bag" />
                                </span>
                                <div>
                                  <strong>{p.name}</strong>
                                  <span>
                                    Harga normal {rupiah(p.normalPrice)}
                                  </span>
                                </div>
                              </div>
                            </td>
                            <td className="money">{rupiah(p.discountPrice)}</td>
                            <td>
                              <strong>
                                {p.availableStock}{" "}
                                <small>/ {p.totalStock}</small>
                              </strong>
                              <div className="stock-track">
                                <span
                                  style={{
                                    width: `${p.totalStock ? (p.availableStock / p.totalStock) * 100 : 0}%`,
                                  }}
                                />
                              </div>
                            </td>
                            <td>
                              <strong>{dateTime(p.pickupStart)}</strong>
                              <span>s.d. {dateTime(p.pickupEnd)}</span>
                            </td>
                            <td>
                              <Badge status={productStatus(p)} />
                            </td>
                            <td>
                              <div className="offer-row-actions">
                                <button
                                  className="table-action"
                                  aria-label={`Detail ${p.name}`}
                                  onClick={() => setSelected(p)}
                                >
                                  Lihat <Icon name="arrow" />
                                </button>
                                <button
                                  className="table-action"
                                  aria-label={`Edit ${p.name}`}
                                  onClick={() => setEditing(p)}
                                >
                                  Edit
                                </button>
                                <button
                                  className="table-action danger-text"
                                  aria-label={`Hapus ${p.name}`}
                                  onClick={() => {
                                    setActionError("");
                                    setDeleting(p);
                                  }}
                                >
                                  Hapus
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <Empty message="Belum ada penawaran yang cocok" />
                ))}
              {view === "merchants" &&
                (merchants.length ? (
                  <div className="table-scroll">
                    <table>
                      <caption className="sr-only">Daftar kantin</caption>
                      <thead>
                        <tr>
                          <th>Kantin</th>
                          <th>Penjual</th>
                          <th>Penawaran</th>
                          <th>Pesanan</th>
                          <th>Status</th>
                          <th>Kelola</th>
                        </tr>
                      </thead>
                      <tbody>
                        {merchants.map((m) => (
                          <tr key={m.id}>
                            <td>
                              <strong>{m.name}</strong>
                              <span>{m.locationName}</span>
                            </td>
                            <td>{m.ownerEmail}</td>
                            <td>{m.offerCount}</td>
                            <td>{m.orderCount}</td>
                            <td>
                              <Badge status={m.status} />
                            </td>
                            <td>
                              <button
                                className={`table-action ${m.status === "ACTIVE" ? "danger-text" : ""}`}
                                onClick={() => {
                                  setActionError("");
                                  setChanging(m);
                                }}
                              >
                                {m.status === "ACTIVE"
                                  ? "Nonaktifkan"
                                  : "Aktifkan"}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <Empty message="Belum ada kantin yang cocok" />
                ))}
            </section>
          )}
          {view === "guide" && (
            <section className="guide-grid">
              {(isAdmin
                ? [
                    [
                      "01",
                      "Pantau ringkasan",
                      "Lihat jumlah kantin aktif, mahasiswa terdaftar, dan pesanan.",
                    ],
                    [
                      "02",
                      "Kelola kantin",
                      "Nonaktifkan kantin untuk menyembunyikan penawarannya dari katalog. Aktifkan kembali jika sudah siap.",
                    ],
                    [
                      "03",
                      "Awasi transaksi",
                      "Status transaksi mengikuti pembayaran simulasi dan verifikasi pengambilan oleh penjual.",
                    ],
                  ]
                : [
                    [
                      "01",
                      "Terbitkan penawaran",
                      "Isi nama, deskripsi, harga surplus, jumlah porsi, dan jadwal. Konfirmasikan makanan layak dikonsumsi.",
                    ],
                    [
                      "02",
                      "Tunggu pesanan",
                      "Mahasiswa memilih makanan dan membuat pesanan. Stok dicadangkan saat pesanan dibuat.",
                    ],
                    [
                      "03",
                      "Verifikasi pengambilan",
                      "Pilih pesanan siap diambil dan masukkan kode dari mahasiswa. Pastikan pengambilan sesuai jadwal.",
                    ],
                  ]
              ).map(([step, title, text]) => (
                <article className="guide-card" key={step}>
                  <span>{step}</span>
                  <h2>{title}</h2>
                  <p>{text}</p>
                </article>
              ))}
              <div className="guide-note">
                <Icon name="info" />
                <p>
                  Ini alur pengembangan lokal. Pembayaran menggunakan simulasi
                  dan tidak memindahkan uang. Mockup memakai data contoh;
                  perubahan mockup hilang saat halaman dimuat ulang. Dashboard
                  admin menampilkan maksimal 100 kantin dan 100 transaksi
                  terbaru.
                </p>
              </div>
            </section>
          )}
          <footer className="portal-footer">
            <span>rescuebite.</span>
            <span>Untuk kantin, mahasiswa, dan porsi yang berarti.</span>
            <span>
              Portal {isAdmin ? "admin" : "penjual"} ·{" "}
              {demo ? "Mockup" : "Lokal"}
            </span>
          </footer>
        </main>
      </div>
      {(creating || editing) && (
        <Modal
          title={editing ? `Edit ${editing.name}` : "Tambah penawaran"}
          onClose={() => {
            if (!busy) {
              setCreating(false);
              setEditing(null);
            }
          }}
        >
          <CreateOfferForm
            key={editing?.id ?? "create"}
            demo={demo}
            offer={editing ?? undefined}
            onSaved={savedOffer}
            onUnauthorized={onExpired}
            onSavingChange={setBusy}
          />
        </Modal>
      )}
      {deleting && (
        <Modal
          title={`Hapus ${deleting.name}`}
          onClose={() => {
            if (!busy) setDeleting(null);
          }}
        >
          <form className="dialog-body" onSubmit={deleteOffer}>
            <h2>Hapus penawaran?</h2>
            <p>
              <strong>{deleting.name}</strong> akan dihapus dari katalog
              mahasiswa. Pesanan yang sudah masuk dapat dilihat di menu Pesanan.
            </p>
            {actionError && <p role="alert" className="feedback error">{actionError}</p>}
            <div className="dialog-actions">
              <button
                type="button"
                className="button secondary"
                onClick={() => setDeleting(null)}
                disabled={busy}
                autoFocus
              >
                Batal
              </button>
              <button type="submit" className="button danger" disabled={busy}>
                {busy ? "Menghapus..." : "Hapus penawaran"}
              </button>
            </div>
          </form>
        </Modal>
      )}
      {selected && (
        <Modal
          title={`Detail ${selected.name}`}
          onClose={() => setSelected(null)}
        >
          <div className="dialog-body">
            <span className="eyebrow">DETAIL PENAWARAN</span>
            <h2>{selected.name}</h2>
            <Badge status={productStatus(selected)} />
            <p>{selected.description || "Tidak ada deskripsi."}</p>
            <dl className="detail-list">
              <div>
                <dt>Harga surplus</dt>
                <dd>{rupiah(selected.discountPrice)}</dd>
              </div>
              <div>
                <dt>Harga normal</dt>
                <dd>{rupiah(selected.normalPrice)}</dd>
              </div>
              <div>
                <dt>Sisa stok</dt>
                <dd>
                  {selected.availableStock} / {selected.totalStock} porsi
                </dd>
              </div>
              <div>
                <dt>Mulai ambil</dt>
                <dd>{dateTime(selected.pickupStart)}</dd>
              </div>
              <div>
                <dt>Batas ambil</dt>
                <dd>{dateTime(selected.pickupEnd)}</dd>
              </div>
            </dl>
            <button
              className="button primary"
              onClick={() => setSelected(null)}
            >
              Selesai <Icon name="check" />
            </button>
          </div>
        </Modal>
      )}
      {orderDetail && (
        <Modal title="Detail transaksi" onClose={() => setOrderDetail(null)}>
          <div className="detail-body">
            <span className="eyebrow">DETAIL PESANAN</span>
            <h2>{orderDetail.productName}</h2>
            <Badge status={orderDetail.status} />
            <dl className="transaction-details">
              <div>
                <dt>Nomor pesanan</dt>
                <dd>{orderDetail.id}</dd>
              </div>
              <div>
                <dt>Mahasiswa</dt>
                <dd>{orderDetail.studentEmail}</dd>
              </div>
              <div>
                <dt>Kantin</dt>
                <dd>{orderDetail.merchantName ?? seller?.merchant.name}</dd>
              </div>
              <div>
                <dt>Jumlah</dt>
                <dd>{orderDetail.quantity} porsi</dd>
              </div>
              <div>
                <dt>Total simulasi</dt>
                <dd>{rupiah(orderDetail.totalPrice)}</dd>
              </div>
              <div>
                <dt>Dibuat</dt>
                <dd>{dateTime(orderDetail.createdAt)}</dd>
              </div>
              {orderDetail.pickupStart && (
                <div>
                  <dt>Mulai ambil</dt>
                  <dd>{dateTime(orderDetail.pickupStart)}</dd>
                </div>
              )}
              {orderDetail.pickupEnd && (
                <div>
                  <dt>Batas ambil</dt>
                  <dd>{dateTime(orderDetail.pickupEnd)}</dd>
                </div>
              )}
            </dl>
            <p className="flow-note">Pembayaran simulasi tanpa uang nyata.</p>
            <button
              className="button primary"
              onClick={() => setOrderDetail(null)}
            >
              Selesai
            </button>
          </div>
        </Modal>
      )}
      {redeeming && (
        <Modal
          title="Verifikasi pengambilan"
          onClose={() => {
            if (!busy) setRedeeming(null);
          }}
        >
          <form className="dialog-body" onSubmit={redeem}>
            <span className="eyebrow">PESANAN SIAP DIAMBIL</span>
            <h2>Verifikasi pengambilan.</h2>
            <p>
              {redeeming.productName} · {redeeming.quantity} porsi
              <br />
              {redeeming.studentEmail}
            </p>
            <label htmlFor="pickup-code">Kode dari mahasiswa</label>
            <input
              id="pickup-code"
              name="code"
              placeholder={demo ? "RB-DEMO01" : "RB-XXXXXXXXXXXX"}
              maxLength={16}
              required
              disabled={busy}
              autoComplete="off"
            />
            {demo && (
              <p className="form-hint">
                Gunakan kode contoh <strong>RB-DEMO01</strong>. Tidak mengubah
                database.
              </p>
            )}
            {actionError && (
              <p className="feedback error" role="alert">
                {actionError}
              </p>
            )}
            <button className="button primary" disabled={busy}>
              {busy ? "Memverifikasi..." : "Konfirmasi pengambilan"}
              <Icon name="check" />
            </button>
          </form>
        </Modal>
      )}
      {changing && (
        <Modal
          title="Ubah status kantin"
          onClose={() => {
            if (!busy) setChanging(null);
          }}
        >
          <div className="dialog-body">
            <span className="eyebrow">KELOLA KANTIN</span>
            <h2>
              {changing.status === "ACTIVE" ? "Nonaktifkan" : "Aktifkan"}{" "}
              {changing.name}?
            </h2>
            <p>
              {changing.status === "ACTIVE"
                ? "Penawaran disembunyikan dari katalog. Pemesanan baru, pembayaran simulasi, dan verifikasi pengambilan diblokir selama kantin nonaktif. Status dapat diaktifkan kembali."
                : "Penawaran yang masih tersedia dan belum melewati waktu ambil akan muncul kembali di katalog."}
            </p>
            {demo && (
              <p className="feedback warning">
                Mockup: hanya mengubah tampilan data contoh.
              </p>
            )}
            {actionError && (
              <p className="feedback error" role="alert">
                {actionError}
              </p>
            )}
            <div className="dialog-actions">
              <button
                className="button secondary"
                disabled={busy}
                onClick={() => setChanging(null)}
              >
                Batal
              </button>
              <button
                className={`button ${changing.status === "ACTIVE" ? "danger" : "primary"}`}
                disabled={busy}
                onClick={changeMerchant}
              >
                {busy
                  ? "Menyimpan..."
                  : changing.status === "ACTIVE"
                    ? "Nonaktifkan kantin"
                    : "Aktifkan kantin"}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
