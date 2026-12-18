import { useState } from "react";
import type { Offer } from "../lib/catalog";
import { API_URL, discount, foodEmoji, pickupTime, rupiah } from "../lib/catalog";
import { Icon } from "./Icon";
export function FoodVisual({
  offer,
  className = "",
}: {
  offer: Offer;
  className?: string;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const photoUrl = offer.photoUrl?.startsWith("/api/mobile/photos/")
    ? new URL(offer.photoUrl, new URL(API_URL, location.href)).href
    : offer.photoUrl;
  return (
    <div
      className={`food-visual ${className}`}
      data-food={foodEmoji(offer.name)}
    >
      {photoUrl && photoUrl !== failedUrl ? (
        <img
          src={photoUrl}
          alt={offer.name}
          loading="lazy"
          onError={() => setFailedUrl(photoUrl)}
        />
      ) : (
        <>
          <span className="food-emoji" aria-hidden="true">
            {foodEmoji(offer.name)}
          </span>
          <span className="visual-caption">
            {offer.id.startsWith("demo-")
              ? "Ilustrasi makanan"
              : "Foto belum tersedia"}
          </span>
        </>
      )}
    </div>
  );
}
export function OfferCard({
  offer,
  saved,
  onSave,
  onOpen,
}: {
  offer: Offer;
  saved: boolean;
  onSave: () => void;
  onOpen: () => void;
}) {
  return (
    <article className="offer-card">
      <div className="card-image-wrap">
        <button
          className="card-image-button"
          onClick={onOpen}
          aria-label={`Lihat detail ${offer.name}`}
        >
          <FoodVisual offer={offer} />
        </button>
        <span className="discount-badge">Hemat {discount(offer)}%</span>
        <button
          className={`favorite-button ${saved ? "is-saved" : ""}`}
          onClick={onSave}
          aria-pressed={saved}
          aria-label={`${saved ? "Hapus" : "Simpan"} ${offer.name} ${saved ? "dari" : "ke"} favorit`}
        >
          <Icon name="heart" />
        </button>
        <span
          className={`stock-badge ${offer.availableStock <= 3 ? "low-stock" : ""}`}
        >
          {offer.availableStock <= 3 ? "Tinggal" : "Tersedia"}{" "}
          {offer.availableStock} porsi
        </span>
      </div>
      <div className="card-body">
        <p className="merchant-name">
          <span className="merchant-dot" />
          {offer.merchantName}
        </p>
        <h3>
          <button onClick={onOpen}>{offer.name}</button>
        </h3>
        <p className="card-location">
          <Icon name="pin" />
          {offer.locationName}
        </p>
        <div className="card-price">
          <strong>{rupiah(offer.discountPrice)}</strong>
          <s>{rupiah(offer.normalPrice)}</s>
          <span>/ porsi</span>
        </div>
        <div className="card-footer">
          <span>
            <Icon name="clock" />
            Ambil s.d. {pickupTime(offer.pickupEnd)}
          </span>
          <button
            onClick={onOpen}
            className="card-arrow"
            aria-label={`Buka ${offer.name}`}
          >
            <Icon name="arrow" />
          </button>
        </div>
      </div>
    </article>
  );
}
