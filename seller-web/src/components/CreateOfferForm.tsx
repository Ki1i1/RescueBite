import { useEffect, useId, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { apiJson, ApiError } from '../lib/api';
import type { Product } from '../lib/portal';
import { Icon } from './Icon';

const photoTypes = ['image/jpeg', 'image/png', 'image/webp'];
const photoAccept = [...photoTypes, '.jpg', '.jpeg', '.png', '.webp'].join(',');
const photoLimit = 5 * 1024 * 1024;

const localDateTime = (date: Date) =>
  new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
const initialForm = (offer?: Product) => ({
  name: offer?.name ?? '',
  description: offer?.description ?? '',
  normalPrice: offer ? String(offer.normalPrice) : '',
  discountPrice: offer ? String(offer.discountPrice) : '',
  totalStock: offer ? String(offer.totalStock) : '',
  pickupStart: localDateTime(offer ? new Date(offer.pickupStart) : new Date()),
  pickupEnd: localDateTime(
    offer ? new Date(offer.pickupEnd) : new Date(Date.now() + 2 * 3600000),
  ),
  foodSafe: false,
});
export default function CreateOfferForm({
  demo = false,
  offer,
  onSaved,
  onUnauthorized,
  onSavingChange,
}: {
  demo?: boolean;
  offer?: Product;
  onSaved: (product?: Product) => Promise<void>;
  onUnauthorized: () => void;
  onSavingChange: (saving: boolean) => void;
}) {
  const [original] = useState(() => initialForm(offer));
  const [form, setForm] = useState(original),
    [saving, setSaving] = useState(false),
    [error, setError] = useState('');
  const [photo, setPhoto] = useState<{ file: File; preview: string } | null>(
    null,
  );
  const [photoError, setPhotoError] = useState('');
  const [removeExistingPhoto, setRemoveExistingPhoto] = useState(false);
  const photoInput = useRef<HTMLInputElement>(null);
  const photoHintId = useId();
  const edited = Object.entries(form).some(
    ([key, value]) => value !== original[key as keyof typeof original],
  );
  const pickupChanged =
    form.pickupStart !== original.pickupStart ||
    form.pickupEnd !== original.pickupEnd;
  const currentPhoto = offer?.photoUrl?.startsWith('/api/mobile/photos/')
    ? new URL(
        offer.photoUrl,
        new URL(import.meta.env.VITE_API_URL || '/api', location.href),
      ).href
    : offer?.photoUrl;

  useEffect(() => {
    return () => {
      if (photo) URL.revokeObjectURL(photo.preview);
    };
  }, [photo]);

  function choosePhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    setPhotoError('');
    if (!file) {
      setPhoto(null);
      return;
    }
    const allowedType = file.type
      ? photoTypes.includes(file.type)
      : /\.(jpe?g|png|webp)$/i.test(file.name);
    if (file.size === 0 || file.size > photoLimit || !allowedType) {
      setPhoto(null);
      setPhotoError(
        'Pilih file JPG, PNG, atau WebP dengan ukuran maksimal 5 MB.',
      );
      return;
    }
    setPhoto({ file, preview: URL.createObjectURL(file) });
  }

  function clearPhotoSelection() {
    if (photoInput.current) photoInput.current.value = '';
    setPhoto(null);
    setPhotoError('');
    photoInput.current?.focus();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || photoError) return;
    setError('');
    const normalPrice = Number(form.normalPrice),
      discountPrice = Number(form.discountPrice),
      pickupStart = new Date(
        offer && form.pickupStart === original.pickupStart
          ? offer.pickupStart
          : form.pickupStart,
      ),
      pickupEnd = new Date(
        offer && form.pickupEnd === original.pickupEnd
          ? offer.pickupEnd
          : form.pickupEnd,
      ),
      totalStock = Number(form.totalStock),
      reserved = offer ? offer.totalStock - offer.availableStock : 0;
    if (discountPrice >= normalPrice) {
      setError('Harga diskon harus lebih rendah dari harga normal.');
      return;
    }
    if (
      (!offer || pickupChanged) &&
      (pickupStart >= pickupEnd || pickupEnd <= new Date())
    ) {
      setError(
        'Batas pengambilan harus setelah waktu mulai dan belum terlewati.',
      );
      return;
    }
    if (demo && totalStock < reserved) {
      setError('Total porsi kurang dari jumlah yang sudah dipesan.');
      return;
    }
    setSaving(true);
    onSavingChange(true);
    try {
      const body = {
        ...form,
        name: form.name.trim(),
        description: form.description.trim(),
        normalPrice,
        discountPrice,
        totalStock,
        pickupStart: pickupStart.toISOString(),
        pickupEnd: pickupEnd.toISOString(),
      };
      if (demo)
        await onSaved({
          ...body,
          id: offer?.id ?? `demo-product-${Date.now()}`,
          availableStock: totalStock - reserved,
          status: offer?.status ?? 'ACTIVE',
          photoUrl: removeExistingPhoto ? null : offer?.photoUrl,
        });
      else {
        const fields: Record<string, string | number | boolean> = offer
          ? Object.fromEntries(
              Object.entries(body).filter(([key, value]) =>
                key === 'foodSafe'
                  ? value === true
                  : value !== (offer[key as keyof Product] ?? ''),
              ),
            )
          : body;
        if (removeExistingPhoto && !photo) fields.removePhoto = true;
        let payload: string | FormData = JSON.stringify(fields);
        if (photo) {
          const data = new FormData();
          for (const [key, value] of Object.entries(fields)) {
            data.append(key, String(value));
          }
          data.append('photo', photo.file);
          payload = data;
        }
        const saved = await apiJson<Product>(
          offer ? `/seller/offers/${offer.id}` : '/seller/offers',
          {
            method: offer ? 'PATCH' : 'POST',
            body: payload,
            signal: photo ? AbortSignal.timeout(60000) : undefined,
          },
        );
        await onSaved(saved);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(
        err instanceof Error && err.name !== 'TypeError'
          ? err.message
          : 'Tidak dapat menghubungi server. Coba lagi.',
      );
    } finally {
      setSaving(false);
      onSavingChange(false);
    }
  }
  return (
    <div className="offer-form">
      <span className="eyebrow">
        {demo ? 'MOCKUP · DATA CONTOH' : 'PORSI BAIK DARI KANTINMU'}
      </span>
      <h2>{offer ? 'Edit penawaran' : 'Tambahkan penawaran.'}</h2>
      {offer && <p>{offer.name}</p>}
      {!offer && <p>Tawarkan porsi surplus yang masih layak dikonsumsi.</p>}
      <form onSubmit={submit}>
        <fieldset disabled={saving}>
          <div className="form-grid">
            <label>
              Nama makanan
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                minLength={2}
                maxLength={100}
                placeholder="Nasi ayam geprek"
                required
              />
            </label>
            <label>
              {offer ? 'Total porsi' : 'Jumlah porsi'}
              <input
                type="number"
                min={1}
                max={1000}
                step={1}
                value={form.totalStock}
                onChange={(e) =>
                  setForm({ ...form, totalStock: e.target.value })
                }
                placeholder="5"
                required
              />
            </label>
            <label className="full-width">
              Deskripsi
              <textarea
                value={form.description}
                onChange={(e) =>
                  setForm({ ...form, description: e.target.value })
                }
                minLength={5}
                maxLength={1000}
                rows={3}
                placeholder="Jelaskan isi porsi dan kondisi makanan."
                required={!offer || Boolean(offer.description)}
              />
            </label>
            <label>
              Harga normal (Rp)
              <input
                type="number"
                min={1}
                max={1000000}
                step={1}
                value={form.normalPrice}
                onChange={(e) =>
                  setForm({ ...form, normalPrice: e.target.value })
                }
                placeholder="15000"
                required
              />
            </label>
            <label>
              Harga surplus (Rp)
              <input
                type="number"
                min={1}
                max={1000000}
                step={1}
                value={form.discountPrice}
                onChange={(e) =>
                  setForm({ ...form, discountPrice: e.target.value })
                }
                placeholder="8000"
                required
              />
            </label>
            <label>
              Mulai pengambilan
              <input
                type="datetime-local"
                value={form.pickupStart}
                onChange={(e) =>
                  setForm({ ...form, pickupStart: e.target.value })
                }
                required
              />
            </label>
            <label>
              Batas pengambilan
              <input
                type="datetime-local"
                value={form.pickupEnd}
                onChange={(e) =>
                  setForm({ ...form, pickupEnd: e.target.value })
                }
                required
              />
            </label>
            <div className="offer-photo full-width">
              <label>
                {currentPhoto
                  ? 'Ganti foto makanan'
                  : 'Foto makanan (opsional)'}
                <input
                  ref={photoInput}
                  type="file"
                  accept={photoAccept}
                  onChange={choosePhoto}
                  aria-describedby={photoHintId}
                  aria-invalid={Boolean(photoError)}
                />
              </label>
              <p
                id={photoHintId}
                className="offer-photo-hint"
                aria-live="polite"
              >
                {photoError || 'JPG, PNG, atau WebP. Maksimal 5 MB.'}
              </p>
              {photo && (
                <img src={photo.preview} alt="Pratinjau foto makanan" />
              )}
              {currentPhoto && !photo && !removeExistingPhoto && (
                <img src={currentPhoto} alt="Foto makanan saat ini" />
              )}
              {(photo || photoError) && (
                <button
                  type="button"
                  className="offer-photo-remove"
                  onClick={clearPhotoSelection}
                >
                  {offer ? 'Hapus foto pilihan' : 'Hapus foto'}
                </button>
              )}
              {currentPhoto && !photo && !photoError && (
                <button
                  type="button"
                  className="offer-photo-remove"
                  onClick={() => setRemoveExistingPhoto(!removeExistingPhoto)}
                >
                  {removeExistingPhoto
                    ? 'Pertahankan foto lama'
                    : 'Hapus foto lama'}
                </button>
              )}
            </div>
            <label className="checkbox-label full-width">
              <input
                type="checkbox"
                checked={form.foodSafe}
                onChange={(e) =>
                  setForm({ ...form, foodSafe: e.target.checked })
                }
                required={!offer}
              />
              <span>
                Saya memastikan makanan masih layak dikonsumsi sampai batas
                pengambilan.
              </span>
            </label>
          </div>
          <p className="form-hint">
            Jadwal menggunakan waktu lokal perangkat Anda.
          </p>
          {error && (
            <p role="alert" className="feedback error">
              {error}
            </p>
          )}
          <button
            type="submit"
            className="button primary"
            disabled={
              saving ||
              Boolean(photoError) ||
              Boolean(offer && !edited && !photo && !removeExistingPhoto)
            }
          >
            {saving
              ? 'Menyimpan...'
              : offer
                ? 'Simpan perubahan'
                : demo
                  ? 'Tambahkan ke mockup'
                  : 'Terbitkan penawaran'}
            <Icon name="arrow" />
          </button>
        </fieldset>
      </form>
    </div>
  );
}
