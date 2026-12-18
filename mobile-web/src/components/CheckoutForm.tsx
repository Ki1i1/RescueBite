import { useState } from "react";
import type { FormEvent } from "react";
import { API_URL, rupiah, readStorage, writeStorage } from "../lib/catalog";
import type { Offer, StudentSession } from "../lib/catalog";
import { Icon } from "./Icon";

export function CheckoutForm({
  offer,
  session,
  onLogin,
  onExpired,
  onCreated,
  onSavingChange,
}: {
  offer: Offer;
  session: StudentSession | null;
  onLogin: () => void;
  onExpired: (token: string) => void;
  onCreated: () => void;
  onSavingChange: (saving: boolean) => void;
}) {
  const attemptStorage = `rescuebite.checkout.${session?.user.id}.${offer.id}`;
  const [attempt, setAttempt] = useState<{
    key: string;
    quantity: number;
  } | null>(() => readStorage(attemptStorage, null));
  const [quantity, setQuantity] = useState(() => attempt?.quantity || 1),
    [saving, setSaving] = useState(false),
    [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session || saving) return;
    setSaving(true);
    onSavingChange(true);
    setError("");
    const request = attempt || { key: crypto.randomUUID(), quantity };
    setAttempt(request);
    writeStorage(attemptStorage, request);
    try {
      const r = await fetch(`${API_URL}/mobile/orders`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.accessToken}`,
        },
        body: JSON.stringify({
          offerId: offer.id,
          quantity: request.quantity,
          requestKey: request.key,
        }),
        signal: AbortSignal.timeout(15000),
      });
      const data = await r.json();
      if (r.status === 401) {
        onExpired(session.accessToken);
        return;
      }
      if (!r.ok && r.status < 500) {
        setAttempt(null);
        writeStorage(attemptStorage, null);
      }
      if (!r.ok)
        throw new Error(
          Array.isArray(data.message)
            ? data.message.join(". ")
            : data.message || "Pesanan belum berhasil dibuat.",
        );
      writeStorage(attemptStorage, null);
      setAttempt(null);
      if (data.status === "EXPIRED") {
        setQuantity(
          Math.min(request.quantity, Math.max(1, offer.availableStock)),
        );
        setError(
          "Pesanan sebelumnya kedaluwarsa. Buat pesanan baru untuk melanjutkan.",
        );
        return;
      }
      onCreated();
    } catch (err) {
      setError(
        err instanceof Error &&
          err.name !== "TypeError" &&
          err.name !== "TimeoutError"
          ? err.message
          : "Hasil permintaan belum dapat dipastikan. Coba lagi untuk memeriksa pesanan yang sama, atau lihat daftar Pesanan.",
      );
    } finally {
      setSaving(false);
      onSavingChange(false);
    }
  }
  if (!session)
    return (
      <button className="button button-green" onClick={onLogin}>
        Masuk untuk memesan <Icon name="arrow" />
      </button>
    );
  return (
    <form className="checkout-form" onSubmit={submit}>
      <div>
        <label htmlFor="order-quantity">
          Jumlah porsi
          <input
            id="order-quantity"
            type="number"
            min={1}
            max={Math.min(5, offer.availableStock)}
            step={1}
            required
            disabled={saving || Boolean(attempt)}
            value={quantity}
            onChange={(e) => setQuantity(Number(e.target.value))}
          />
        </label>
        <span>
          Total simulasi
          <strong>{rupiah(offer.discountPrice * (quantity || 0))}</strong>
        </span>
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button
        className="button button-green"
        disabled={
          saving ||
          offer.availableStock < 1 ||
          new Date(offer.pickupEnd) <= new Date()
        }
      >
        {saving
          ? "Membuat pesanan..."
          : attempt
            ? "Periksa / ulangi pesanan"
            : "Buat pesanan simulasi"}
        <Icon name="arrow" />
      </button>
      <p className="checkout-note">
        Maksimal 5 porsi. Stok dicadangkan saat pesanan dibuat. Tidak ada uang
        yang ditagihkan.
      </p>
    </form>
  );
}
