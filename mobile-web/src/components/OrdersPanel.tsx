import { useCallback, useEffect, useState } from "react";
import { API_URL, pickupTime, rupiah } from "../lib/catalog";
import type { StudentSession } from "../lib/catalog";
import { Icon } from "./Icon";
import { Modal } from "./Modal";
interface StudentOrder {
  id: string;
  offerId?: string;
  productName: string;
  merchantName: string;
  locationName: string;
  quantity: number;
  totalPrice: number;
  status: string;
  pickupStart: string;
  pickupEnd: string;
  pickupCode: string | null;
  paymentGateway: string | null;
  paymentUrl?: string | null;
  paymentExpiresAt?: string | null;
  canOpenPayment?: boolean;
  canCancel?: boolean;
  createdAt: string;
}
const labels: Record<string, string> = {
  PENDING_PAYMENT: "Menunggu pembayaran",
  PAID: "Siap diambil",
  COMPLETED: "Sudah diambil",
  CANCELLED: "Dibatalkan",
  EXPIRED: "Kedaluwarsa",
  FAILED: "Gagal",
};
function snapUrl(value?: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.origin === "https://app.sandbox.midtrans.com" &&
      !url.username &&
      !url.password &&
      url.pathname.startsWith("/snap/")
      ? url.href
      : null;
  } catch {
    return null;
  }
}

export function OrdersPanel({
  session,
  now,
  onLogin,
  onExpired,
  onCatalog,
  onChanged,
  onBuyAgain,
}: {
  session: StudentSession | null;
  now: number;
  onLogin: () => void;
  onExpired: (token: string) => void;
  onCatalog: () => void;
  onChanged: () => void;
  onBuyAgain: (offerId: string, isMidtrans: boolean) => Promise<void>;
}) {
  const [orders, setOrders] = useState<StudentOrder[]>([]),
    [enabled, setEnabled] = useState(false),
    [loading, setLoading] = useState(Boolean(session)),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [gatewayError, setGatewayError] = useState(""),
    [busy, setBusy] = useState(false),
    [pending, setPending] = useState<{
      order: StudentOrder;
      action: "pay" | "cancel";
    } | null>(null),
    [actionError, setActionError] = useState("");
  const token = session?.accessToken;
  const load = useCallback(
    async (signal?: AbortSignal) => {
      if (!token) return;
      const response = await fetch(`${API_URL}/mobile/orders`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: signal ?? AbortSignal.timeout(15000),
      });
      if (response.status === 401) {
        onExpired(token);
        return;
      }
      if (!response.ok)
        throw new Error("Pesanan belum bisa dimuat. Coba lagi.");
      const body = await response.json();
      if (signal?.aborted) return;
      const loadedOrders = body.orders as StudentOrder[];
      setOrders(loadedOrders);
      setEnabled(body.mockPaymentsEnabled);
      setError("");
      return loadedOrders;
    },
    [token, onExpired],
  );
  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    let cancelled = false;
    const timer = setTimeout(() => controller.abort(), 15000);
    Promise.resolve()
      .then(() => load(controller.signal))
      .catch(() => {
        if (!cancelled)
          setError("Pesanan belum bisa dimuat. Periksa koneksi dan coba lagi.");
      })
      .finally(() => {
        clearTimeout(timer);
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
      clearTimeout(timer);
      controller.abort();
    };
  }, [load, token]);
  const hasPendingCheckout = orders.some(
    (order) =>
      order.status === "PENDING_PAYMENT" &&
      order.paymentGateway === "midtrans" &&
      (order.paymentUrl || order.paymentExpiresAt),
  );
  useEffect(() => {
    if (!hasPendingCheckout || busy || loading) return;
    let controller: AbortController | undefined;
    const checkOrders = () => {
      if (document.visibilityState === "hidden" || controller) return;
      controller = new AbortController();
      const signal = AbortSignal.any([
        controller.signal,
        AbortSignal.timeout(15000),
      ]);
      void load(signal)
        .catch(() => {
          // A short outage should leave the last known status visible.
        })
        .finally(() => { controller = undefined; });
    };
    const interval = window.setInterval(checkOrders, 8000);
    window.addEventListener("focus", checkOrders);
    document.addEventListener("visibilitychange", checkOrders);
    return () => {
      controller?.abort();
      window.clearInterval(interval);
      window.removeEventListener("focus", checkOrders);
      document.removeEventListener("visibilitychange", checkOrders);
    };
  }, [busy, hasPendingCheckout, load, loading]);

  async function refresh() {
    setLoading(true);
    setError("");
    setGatewayError("");
    try {
      await load();
    } catch {
      setError("Pesanan belum bisa dimuat. Periksa koneksi dan coba lagi.");
    } finally {
      setLoading(false);
    }
  }
  async function buyAgain(order: StudentOrder) {
    if (busy || !order.offerId) return;
    setBusy(true);
    setGatewayError("");
    try {
      await onBuyAgain(order.offerId, order.paymentGateway === "midtrans");
    } catch {
      setGatewayError("Stok terbaru belum bisa diperiksa. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }
  async function midtrans(
    order: StudentOrder,
    action: "midtrans" | "payment-status",
  ) {
    if (busy || loading || !token) return;
    setBusy(true);
    setGatewayError("");
    setNotice("");
    try {
      const response = await fetch(
        `${API_URL}/mobile/orders/${order.id}/${action}`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(20000),
        },
      );
      if (response.status === 401) {
        onExpired(token);
        return;
      }
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        const message =
          typeof body?.message === "string"
            ? body.message
            : "Status pembayaran belum bisa diperiksa. Coba lagi.";
        setGatewayError(message);
        return;
      }
      const updated = body as StudentOrder | null;
      if (updated?.id !== order.id || updated.paymentGateway !== "midtrans") {
        setGatewayError(
          "Respons pembayaran tidak dapat dibaca. Perbarui daftar pesanan.",
        );
        return;
      }
      setOrders((current) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      );
      if (updated.status !== order.status) onChanged();
      if (updated.status === "PAID" || updated.status === "COMPLETED") {
        setNotice("Midtrans telah mengonfirmasi pembayaran sandbox.");
      } else if (updated.status === "EXPIRED") {
        setNotice(
          "Waktu pembayaran habis. Kamu bisa memesan lagi jika penawarannya masih tersedia.",
        );
      } else if (updated.status !== "PENDING_PAYMENT") {
        setNotice(
          `Status pesanan diperbarui: ${labels[updated.status] ?? updated.status}.`,
        );
      } else if (updated.canOpenPayment === false) {
        setNotice("Waktu checkout habis. Periksa kembali status pembayaran.");
      } else if (action === "payment-status") {
        setNotice(
          "Midtrans belum mengonfirmasi pembayaran. Periksa kembali setelah menyelesaikannya.",
        );
      } else if (snapUrl(updated.paymentUrl)) {
        setNotice(
          "Checkout siap. Buka halaman Midtrans Sandbox untuk melanjutkan.",
        );
      } else {
        setGatewayError(
          "Tautan Midtrans Sandbox belum tersedia. Coba perbarui pesanan.",
        );
      }
    } catch {
      setGatewayError(
        "Midtrans belum bisa dihubungi. Coba lagi atau perbarui daftar pesanan.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function confirm() {
    if (!pending || busy || !token) return;
    const { order, action } = pending;
    setBusy(true);
    setActionError("");
    const success =
      action === "pay"
        ? "Pembayaran simulasi berhasil. Tunjukkan kode saat mengambil makanan."
        : "Pesanan dibatalkan. Stok telah dikembalikan.";
    try {
      const r = await fetch(
        `${API_URL}/mobile/orders/${order.id}/${action === "pay" ? "mock-pay" : "cancel"}`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(15000),
        },
      );
      if (r.status === 401) {
        onExpired(token);
        return;
      }
      if (r.status >= 500 || r.status === 408)
        throw new Error("Unknown status");
      if (!r.ok) {
        const body = await r.json().catch(() => ({}));
        setActionError(body.message || "Permintaan belum berhasil.");
        return;
      }
      setPending(null);
      setNotice(success);
      onChanged();
      try {
        await load();
      } catch {
        setError(
          "Status berhasil diubah. Klik Perbarui untuk melihat daftar terbaru.",
        );
      }
    } catch {
      try {
        const current = (await load())?.find((item) => item.id === order.id);
        if (current?.status === "PENDING_PAYMENT") {
          setActionError(
            "Pesanan masih menunggu pembayaran. Silakan coba lagi.",
          );
          return;
        }
        setPending(null);
        const confirmed =
          action === "pay"
            ? current?.status === "PAID" || current?.status === "COMPLETED"
            : current?.status === "CANCELLED";
        setNotice(
          confirmed ? success : "Periksa status pesanan terbaru di daftar.",
        );
        onChanged();
      } catch {
        setPending(null);
        setNotice("");
        setError(
          "Hasil belum dapat dipastikan. Perbarui daftar untuk memeriksa status sebelum mencoba lagi.",
        );
      }
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="orders-section">
      <div className="section-heading">
        <div>
          <span className="section-kicker">PORSI YANG KAMU PILIH</span>
          <h2>
            Pesananmu<span className="heading-dot">.</span>
          </h2>
          <p>
            Menampilkan hingga 100 pesanan terbaru. Ambil sesuai jadwal WIB.
          </p>
        </div>
        {session && (
          <button
            className="refresh-button"
            aria-label="Perbarui"
            disabled={loading || busy}
            onClick={refresh}
          >
            <Icon name="refresh" />
            <span>Perbarui</span>
          </button>
        )}
      </div>
      {!session ? (
        <div className="state-panel">
          <span className="state-icon">
            <Icon name="bag" />
          </span>
          <h3>Masuk untuk melihat pesanan</h3>
          <p>
            Pesanan dan kode pengambilan hanya terlihat oleh akun mahasiswa
            pemiliknya.
          </p>
          <button className="button button-green" onClick={onLogin}>
            Masuk sebagai mahasiswa <Icon name="arrow" />
          </button>
        </div>
      ) : (
        <>
          <div className="demo-banner order-simulation-banner">
            <span>
              <Icon name="info" />
              <strong>Simulasi pembayaran</strong> — tidak ada transaksi uang
              nyata.
            </span>
          </div>
          {notice && (
            <p className="order-notice" role="status">
              {notice}
            </p>
          )}
          {gatewayError && (
            <p className="form-error" role="alert">
              {gatewayError}
            </p>
          )}
          {error && (
            <div className="form-error" role="alert">
              {error}
              <button className="text-button" onClick={refresh}>
                Coba lagi
              </button>
            </div>
          )}
          {loading ? (
            <p className="order-loading" role="status">
              Memuat pesanan...
            </p>
          ) : (
            !error &&
            (!orders.length ? (
              <div className="state-panel">
                <span className="state-icon">
                  <Icon name="bag" />
                </span>
                <h3>Pesanan pertamamu menunggu</h3>
                <p>
                  Jelajahi makanan surplus, pilih jumlah porsi, lalu buat
                  pesanan.
                </p>
                <button className="button button-green" onClick={onCatalog}>
                  Jelajahi makanan <Icon name="arrow" />
                </button>
              </div>
            ) : (
              <div className="order-list">
                {orders.map((order) => {
                  const isMidtrans = order.paymentGateway === "midtrans";
                  const url = isMidtrans ? snapUrl(order.paymentUrl) : null;
                  const beforePickupEnd = Date.parse(order.pickupEnd) > now;
                  const paymentDeadline = order.paymentExpiresAt
                    ? Date.parse(order.paymentExpiresAt)
                    : Infinity;
                  const hasCheckout = Boolean(
                    order.paymentUrl || order.paymentExpiresAt,
                  );
                  const canOpenPayment =
                    beforePickupEnd &&
                    order.canOpenPayment !== false &&
                    paymentDeadline > now;
                  return (
                    <article className="student-order" key={order.id}>
                      <div className="order-card-top">
                        <span
                          className={`order-status order-${order.status.toLowerCase()}`}
                        >
                          {labels[order.status] || order.status}
                        </span>
                        <span>#{order.id.slice(0, 8)}</span>
                      </div>
                      <div className="order-info">
                        <div>
                          <p className="merchant-name">
                            <span className="merchant-dot" />
                            {order.merchantName}
                          </p>
                          <h3>{order.productName}</h3>
                          <p>
                            {order.quantity} porsi ·{" "}
                            <strong>{rupiah(order.totalPrice)}</strong>
                          </p>
                        </div>
                        <span className="order-bag">
                          <Icon name="bag" />
                        </span>
                      </div>
                      <div className="order-pickup">
                        <span>
                          <Icon name="pin" />
                          {order.locationName}
                        </span>
                        <span>
                          <Icon name="clock" />
                          {pickupTime(order.pickupStart)} –{" "}
                          {pickupTime(order.pickupEnd)}
                        </span>
                      </div>
                      {order.pickupCode && (
                        <div className="pickup-code">
                          <span>Kode pengambilan</span>
                          <code>{order.pickupCode}</code>
                          <p>
                            {order.status === "COMPLETED"
                              ? "Makanan sudah diambil. Terima kasih telah menyelamatkan satu porsi baik."
                              : new Date(order.pickupEnd) <= new Date()
                                ? "Batas pengambilan sudah lewat. Hubungi kantin terkait pesanan ini."
                                : "Tunjukkan kode ini kepada penjual saat jadwal pengambilan."}
                          </p>
                        </div>
                      )}
                      {order.status === "PENDING_PAYMENT" && (
                        <div className="order-actions">
                          {(order.canCancel ??
                            (!isMidtrans || !order.paymentUrl)) && (
                            <button
                              className="button button-outline"
                              disabled={busy}
                              onClick={() => {
                                setActionError("");
                                setPending({ order, action: "cancel" });
                              }}
                            >
                              Batalkan pesanan
                            </button>
                          )}
                          {isMidtrans ? (
                            <>
                              {url && canOpenPayment && (
                                <a
                                  className="button button-green"
                                  href={url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={(event) => {
                                    if (
                                      paymentDeadline <= Date.now() ||
                                      Date.parse(order.pickupEnd) <= Date.now()
                                    ) {
                                      event.preventDefault();
                                      void midtrans(order, "payment-status");
                                    }
                                  }}
                                >
                                  Buka Midtrans Sandbox <Icon name="arrow" />
                                </a>
                              )}
                              {!hasCheckout && canOpenPayment && (
                                <button
                                  className="button button-green"
                                  disabled={busy}
                                  onClick={() =>
                                    void midtrans(order, "midtrans")
                                  }
                                >
                                  Siapkan checkout Midtrans{" "}
                                  <Icon name="arrow" />
                                </button>
                              )}
                              {(hasCheckout || !canOpenPayment) && (
                                <button
                                  className="button button-outline"
                                  disabled={busy}
                                  onClick={() =>
                                    void midtrans(order, "payment-status")
                                  }
                                >
                                  Cek status pembayaran
                                </button>
                              )}
                              <p className="payment-note">
                                {!canOpenPayment
                                  ? "Waktu checkout habis. Status pembayaran diperbarui otomatis."
                                  : order.paymentUrl
                                    ? "Selesaikan pembayaran di tab Midtrans. Status pesanan akan diperbarui otomatis."
                                    : "Gunakan metode pembayaran uji di Midtrans Sandbox."}
                              </p>
                            </>
                          ) : order.paymentGateway === "mock" ? (
                            <button
                              className="button button-green"
                              disabled={busy || !enabled || !beforePickupEnd}
                              onClick={() => {
                                setActionError("");
                                setPending({ order, action: "pay" });
                              }}
                            >
                              Bayar simulasi <Icon name="arrow" />
                            </button>
                          ) : null}
                        </div>
                      )}
                      {order.status === "EXPIRED" && (
                        <div className="order-actions">
                          <button
                            className="button button-green"
                            disabled={busy}
                            onClick={
                              order.offerId
                                ? () => void buyAgain(order)
                                : onCatalog
                            }
                          >
                            {order.offerId ? "Beli lagi" : "Lihat penawaran"}
                            <Icon name="arrow" />
                          </button>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            ))
          )}
        </>
      )}
      {pending && (
        <Modal
          title={
            pending.action === "pay"
              ? "Konfirmasi pembayaran simulasi"
              : "Batalkan pesanan"
          }
          onClose={() => {
            if (!busy) setPending(null);
          }}
        >
          <div className="how-content">
            <span className="section-kicker">
              {pending.action === "pay"
                ? "SIMULASI · TANPA UANG NYATA"
                : "PEMBATALAN PESANAN"}
            </span>
            <h2>
              {pending.action === "pay"
                ? "Bayar pesanan ini?"
                : "Batalkan pesanan ini?"}
            </h2>
            <p className="confirmation-copy">
              {pending.order.productName} · {pending.order.quantity} porsi
              <br />
              <strong>{rupiah(pending.order.totalPrice)}</strong>
              <br />
              {pending.action === "pay"
                ? "Hanya mengubah status pembayaran simulasi. Tidak ada uang yang ditagihkan."
                : "Stok yang dicadangkan akan dikembalikan ke kantin."}
            </p>
            {actionError && (
              <p role="alert" className="form-error">
                {actionError}
              </p>
            )}
            <button
              className="button button-green"
              disabled={busy}
              onClick={confirm}
            >
              {busy
                ? "Memproses..."
                : pending.action === "pay"
                  ? "Konfirmasi bayar simulasi"
                  : "Ya, batalkan pesanan"}
              <Icon name="check" />
            </button>
            <button
              className="text-button"
              disabled={busy}
              onClick={() => setPending(null)}
            >
              Kembali
            </button>
          </div>
        </Modal>
      )}
    </section>
  );
}
