import { useCallback, useEffect, useRef, useState } from "react";
import { Icon, PlateIllustration } from "./components/Icon";
import { Modal } from "./components/Modal";
import { FoodVisual, OfferCard } from "./components/OfferCard";
import { CheckoutForm } from "./components/CheckoutForm";
import { OrdersPanel } from "./components/OrdersPanel";
import { AccountPanel } from "./components/AccountPanel";
import {
  API_URL,
  createDemoOffers,
  discount,
  pickupTime,
  readSession,
  readStorage,
  rupiah,
  writeStorage,
} from "./lib/catalog";
import type { Offer, StudentSession } from "./lib/catalog";

type View = "explore" | "saved" | "orders" | "account";
type Filter = "all" | "budget" | "discount";
const navigation = [
  { id: "explore", label: "Jelajahi", icon: "grid" },
  { id: "saved", label: "Tersimpan", icon: "heart" },
  { id: "orders", label: "Pesanan", icon: "bag" },
  { id: "account", label: "Akun saya", icon: "user" },
] as const;

async function fetchOffers(signal: AbortSignal): Promise<Offer[]> {
  const response = await fetch(`${API_URL}/mobile/offers`, { signal });
  if (!response.ok)
    throw new Error("Katalog belum bisa dimuat. Silakan coba lagi.");
  const data: unknown = await response.json();
  if (!Array.isArray(data))
    throw new Error("Katalog belum bisa dimuat. Silakan coba lagi.");
  return data;
}

export default function App() {
  const [view, setView] = useState<View>(() =>
    new URLSearchParams(location.search).has("order")
      ? "orders"
      : ["explore", "saved", "orders", "account"].includes(
            location.hash.slice(1),
          )
        ? (location.hash.slice(1) as View)
        : "explore",
  );
  const [orderVersion, setOrderVersion] = useState(0);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [demo, setDemo] = useState(false);
  const [examples] = useState(createDemoOffers);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState("ending");
  const [saved, setSaved] = useState<string[]>(() => {
    const value = readStorage<unknown>("rescuebite.student.favorites", []);
    return Array.isArray(value)
      ? value.filter((id): id is string => typeof id === "string")
      : [];
  });
  const [selected, setSelected] = useState<Offer | null>(null);
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [howItWorks, setHowItWorks] = useState(false);
  const [session, setSession] = useState(readSession);
  const sessionRef = useRef(session);
  const [toast, setToast] = useState("");
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [now, setNow] = useState(Date.now);
  const persistSession = useCallback((next: StudentSession | null) => {
    sessionRef.current = next;
    writeStorage("rescuebite.student.session", next);
    setSession(next);
  }, []);
  const expireSession = useCallback((rejectedToken: string) => {
    const active = sessionRef.current;
    if (!active || active.accessToken !== rejectedToken) return;
    const stored = readSession();
    if (stored && stored.accessToken !== rejectedToken) {
      const newer = stored.user.id === active.user.id ? stored : null;
      sessionRef.current = newer;
      setSession(newer);
      if (newer) return;
    } else {
      persistSession(null);
    }
    setSelected(null);
    setView("account");
  }, [persistSession]);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    const timeout = setTimeout(() => controller.abort(), 12000);
    fetchOffers(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setOffers(data);
          setError("");
        }
      })
      .catch(() => {
        if (!cancelled)
          setError(
            controller.signal.aborted
              ? "Koneksi terlalu lama. Silakan coba lagi."
              : "Periksa koneksi dan coba lagi.",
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
  }, [refresh]);

  useEffect(() => {
    const interval = setInterval(() => {
      setNow(Date.now());
      if (sessionRef.current && !readSession()) {
        sessionRef.current = null;
        setSession(null);
      }
    }, 30000);
    return () => {
      clearInterval(interval);
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);

  useEffect(() => {
    const sync = () => {
      const v = location.hash.slice(1);
      if (["explore", "saved", "orders", "account"].includes(v))
        setView(v as View);
    };
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);

  function notify(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 3000);
  }
  function toggleSaved(offer: Offer) {
    const exists = saved.includes(offer.id);
    const next = exists
      ? saved.filter((id) => id !== offer.id)
      : [...saved, offer.id];
    setSaved(next);
    writeStorage("rescuebite.student.favorites", next);
    notify(
      exists ? "Makanan dihapus dari favorit." : "Makanan disimpan ke favorit.",
    );
  }
  function reload() {
    setLoading(true);
    setError("");
    setRefresh((value) => value + 1);
  }
  function changeView(next: View) {
    location.hash = next;
    setView(next);
    setQuery("");
    setFilter("all");
  }

  async function buyAgain(offerId: string, isMidtrans: boolean) {
    const currentOffers = await fetchOffers(AbortSignal.timeout(12000));
    setOffers(currentOffers);
    setDemo(false);
    setError("");
    const offer = currentOffers.find((item) => item.id === offerId);
    const cutoff = Date.now() + (isMidtrans ? 5 * 60_000 : 0);
    if (
      offer &&
      offer.availableStock > 0 &&
      Date.parse(offer.pickupEnd) > cutoff
    ) {
      setSelected(offer);
      return;
    }
    changeView("explore");
    notify("Penawaran ini sudah habis atau waktu pemesanan telah berakhir.");
  }

  function authenticate(next: StudentSession, registered: boolean) {
    persistSession(next);
    changeView(
      new URLSearchParams(location.search).has("order")
        ? "orders"
        : registered ? "account" : "explore",
    );
    notify(registered ? "Akun mahasiswa berhasil dibuat." : "Berhasil masuk. Selamat datang!");
  }

  function saveProfile(previousToken: string, next: StudentSession) {
    if (sessionRef.current?.accessToken !== previousToken) return;
    persistSession(next);
    notify("Profil berhasil disimpan.");
  }

  const activeOffers = (demo ? examples : offers).filter(
    (offer) =>
      offer.availableStock > 0 && new Date(offer.pickupEnd).getTime() > now,
  );
  const visibleOffers = activeOffers
    .filter((offer) => {
      if (view === "saved" && !saved.includes(offer.id)) return false;
      if (filter === "budget" && offer.discountPrice > 10000) return false;
      if (filter === "discount" && discount(offer) < 40) return false;
      return `${offer.name} ${offer.merchantName} ${offer.locationName}`
        .toLocaleLowerCase("id")
        .includes(query.trim().toLocaleLowerCase("id"));
    })
    .sort((a, b) =>
      sort === "price"
        ? a.discountPrice - b.discountPrice
        : sort === "saving"
          ? discount(b) - discount(a)
          : new Date(a.pickupEnd).getTime() - new Date(b.pickupEnd).getTime(),
    );
  const savedCount = activeOffers.filter((offer) =>
    saved.includes(offer.id),
  ).length;

  return (
    <>
      <a className="skip-link" href="#main">
        Langsung ke konten
      </a>
      <header className="site-header">
        <div className="header-inner">
          <button
            className="brand"
            onClick={() => changeView("explore")}
            aria-label="RescueBite, beranda"
          >
            <span className="brand-mark">
              <Icon name="leaf" />
            </span>
            <span>
              rescue<span className="brand-bite">bite</span>
              <span className="brand-period">.</span>
            </span>
          </button>
          <nav className="desktop-nav" aria-label="Navigasi utama">
            {navigation.map((item) => (
              <button
                key={item.id}
                className={view === item.id ? "active" : ""}
                aria-current={view === item.id ? "page" : undefined}
                onClick={() => changeView(item.id)}
              >
                {item.label}
                {item.id === "saved" && savedCount > 0 && (
                  <span className="nav-count">{savedCount}</span>
                )}
              </button>
            ))}
          </nav>
          <div className="header-actions">
            <button className="how-button" onClick={() => setHowItWorks(true)}>
              Cara kerja <Icon name="arrow" />
            </button>
            <button
              className="account-button"
              onClick={() => changeView("account")}
            >
              <Icon name="user" />
              <span>{session ? "Akun saya" : "Masuk"}</span>
            </button>
          </div>
        </div>
      </header>

      <main id="main" className="main-shell">
        {view === "explore" && (
          <>
            <div className="welcome-row">
              <span>
                <Icon name="pin" />
                Dari kantin, untuk teman kampus.
              </span>
              <span className="welcome-caption">
                Makan hemat, langkah kecil berdampak.
              </span>
            </div>
            <section className="hero" aria-labelledby="hero-title">
              <div className="hero-copy">
                <span className="eyebrow">
                  <span />
                  PORSI BAIK, HARGA BAIK
                </span>
                <h1 id="hero-title">
                  Makan enak.
                  <br />
                  Harga <em>anak kampus.</em>
                </h1>
                <p>
                  Makanan surplus dari kantin favoritmu.
                  <br className="desktop-break" /> Lebih hemat di kantong, lebih
                  baik untuk bumi.
                </p>
                <button
                  className="button button-lime"
                  onClick={() =>
                    document
                      .getElementById("catalog")
                      ?.scrollIntoView({ behavior: "smooth", block: "start" })
                  }
                >
                  Cari makan hari ini <Icon name="arrow" />
                </button>
                <div className="hero-note">
                  <Icon name="leaf" />
                  Porsi terselamatkan, cerita dilanjutkan.
                </div>
              </div>
              <div className="hero-art">
                <span className="art-orbit" />
                <PlateIllustration />
                <span className="hero-sticker">
                  Enaknya dapet.
                  <br />
                  <strong>Hematnya juga.</strong>
                  <Icon name="heart" />
                </span>
                <span className="art-label">GOOD FOOD. SECOND CHANCE.</span>
              </div>
            </section>
            <div className="benefits">
              <span>
                <Icon name="bag" />
                <strong>Harga lebih bersahabat</strong>
              </span>
              <span>
                <Icon name="pin" />
                <strong>Ambil langsung di kantin</strong>
              </span>
              <span>
                <Icon name="leaf" />
                <strong>Kurangi makanan terbuang</strong>
              </span>
            </div>
          </>
        )}

        {(view === "explore" || view === "saved") && (
          <section
            id="catalog"
            className="catalog"
            aria-labelledby="catalog-title"
          >
            <div className="section-heading">
              <div>
                <span className="section-kicker">
                  {view === "saved" ? "PILIHANMU" : "TEMUKAN PORSI BAIKMU"}
                </span>
                <h2 id="catalog-title">
                  {view === "saved"
                    ? "Disimpan untuk nanti"
                    : "Ada yang enak hari ini?"}
                  <span className="heading-dot">.</span>
                </h2>
                <p>
                  {view === "saved"
                    ? "Makanan favoritmu, selama stok dan waktu ambil masih tersedia."
                    : "Pilih makananmu, cek waktu ambil, mampir ke kantin."}
                </p>
              </div>
              <button
                className="refresh-button"
                aria-label="Perbarui"
                disabled={loading}
                onClick={reload}
              >
                <Icon name="refresh" />
                <span>{loading ? "Memuat..." : "Perbarui"}</span>
              </button>
            </div>
            <div className="catalog-toolbar">
              <div className="search-box">
                <Icon name="search" />
                <input
                  type="search"
                  aria-label="Cari makanan, kantin, atau lokasi"
                  placeholder="Lagi pengin makan apa?"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
              <div className="sort-control">
                <label htmlFor="sort">Urutkan</label>
                <select
                  id="sort"
                  value={sort}
                  onChange={(e) => setSort(e.target.value)}
                >
                  <option value="ending">Waktu ambil terdekat</option>
                  <option value="price">Harga termurah</option>
                  <option value="saving">Diskon terbesar</option>
                </select>
              </div>
            </div>
            <div className="filter-row">
              <div className="filter-list" aria-label="Filter makanan">
                {(
                  [
                    { id: "all", label: "Semua makanan" },
                    { id: "budget", label: "Rp10.000 ke bawah" },
                    { id: "discount", label: "Hemat 40% atau lebih" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    className={`filter-chip ${filter === item.id ? "selected" : ""}`}
                    aria-pressed={filter === item.id}
                    onClick={() => setFilter(item.id)}
                  >
                    {filter === item.id && <Icon name="check" />}
                    {item.label}
                  </button>
                ))}
              </div>
              <span className="result-count" aria-live="polite">
                {loading && !demo
                  ? "Memuat katalog"
                  : `${visibleOffers.length} pilihan tersedia`}
              </span>
            </div>
            {demo && (
              <div className="demo-banner">
                <span>
                  <Icon name="info" />
                  <strong>Mode contoh</strong> — makanan ini hanya untuk mencoba
                  tampilan.
                </span>
                <button onClick={() => setDemo(false)}>
                  Kembali ke katalog asli <Icon name="arrow" />
                </button>
              </div>
            )}
            {!demo && error && (
              <div className="state-panel error-panel" role="alert">
                <span className="state-icon">
                  <Icon name="refresh" />
                </span>
                <h3>Katalog belum bisa dimuat</h3>
                <p>{error}</p>
                <button className="button button-green" onClick={reload}>
                  Coba lagi <Icon name="refresh" />
                </button>
                <button className="text-button" onClick={() => setDemo(true)}>
                  Lihat contoh tampilan
                </button>
              </div>
            )}
            {loading && !demo && (
              <div
                className="offer-grid"
                aria-label="Memuat makanan"
                aria-busy="true"
              >
                {[1, 2, 3, 4].map((key) => (
                  <div className="skeleton-card" key={key}>
                    <div />
                    <span />
                    <span />
                    <span />
                  </div>
                ))}
              </div>
            )}
            {(!loading || demo) &&
              (!error || demo) &&
              (visibleOffers.length > 0 ? (
                <div className="offer-grid">
                  {visibleOffers.map((offer) => (
                    <OfferCard
                      key={offer.id}
                      offer={offer}
                      saved={saved.includes(offer.id)}
                      onSave={() => toggleSaved(offer)}
                      onOpen={() => setSelected(offer)}
                    />
                  ))}
                </div>
              ) : (
                <div className="state-panel">
                  <span className="state-icon">
                    <Icon
                      name={
                        query || filter !== "all"
                          ? "search"
                          : view === "saved"
                            ? "heart"
                            : "bag"
                      }
                    />
                  </span>
                  <span className="section-kicker">
                    {view === "saved"
                      ? "MASIH ADA RUANG UNTUK FAVORIT"
                      : "PORSI BAIK SEDANG DISIAPKAN"}
                  </span>
                  <h3>
                    {query || filter !== "all"
                      ? "Belum ketemu yang cocok"
                      : view === "saved"
                        ? "Favoritmu mulai dari satu hati"
                        : "Belum ada makanan tersedia"}
                  </h3>
                  <p>
                    {query || filter !== "all"
                      ? "Coba kata kunci lain atau longgarkan filternya."
                      : view === "saved"
                        ? "Ketuk ikon hati di makanan yang kamu suka. Pilihanmu akan muncul di sini selama masih tersedia."
                        : "Kantin belum punya penawaran aktif. Cek lagi nanti, siapa tahu ada menu favoritmu."}
                  </p>
                  {query || filter !== "all" ? (
                    <button
                      className="button button-green"
                      onClick={() => {
                        setQuery("");
                        setFilter("all");
                      }}
                    >
                      Reset pencarian <Icon name="arrow" />
                    </button>
                  ) : view === "saved" ? (
                    <button
                      className="button button-green"
                      onClick={() => changeView("explore")}
                    >
                      Jelajahi makanan <Icon name="arrow" />
                    </button>
                  ) : (
                    <>
                      <button className="button button-green" onClick={reload}>
                        Cek lagi <Icon name="refresh" />
                      </button>
                      <button
                        className="text-button"
                        onClick={() => setDemo(true)}
                      >
                        Lihat contoh makanan <Icon name="arrow" />
                      </button>
                    </>
                  )}
                </div>
              ))}
            {view === "saved" && (
              <p className="storage-note">
                Favorit tersimpan di browser ini. Makanan yang habis atau
                melewati waktu ambil tidak ditampilkan.
              </p>
            )}
          </section>
        )}

        {view === "orders" && (
          <OrdersPanel
            key={`${session?.user.id || "guest"}-${orderVersion}`}
            session={session}
            now={now}
            onLogin={() => changeView("account")}
            onExpired={expireSession}
            onCatalog={() => changeView("explore")}
            onChanged={reload}
            onBuyAgain={buyAgain}
          />
        )}
        {view === "account" && (
          <section className="account-section" aria-labelledby="account-title">
            <div className="account-intro">
              <span className="eyebrow">TEMAN MAKAN HEMATMU</span>
              <h1 id="account-title">
                Porsi baik,
                <br />
                <em>mulai dari kamu.</em>
              </h1>
              <p>
                Kenali makanan di sekitarmu dan temukan pilihan yang pas dengan
                kantongmu.
              </p>
              <div className="account-leaf">
                <Icon name="leaf" />
              </div>
            </div>
            <AccountPanel
              key={session?.user.id ?? "guest"}
              session={session}
              onAuthenticated={authenticate}
              onSaved={saveProfile}
              onSignOut={() => {
                persistSession(null);
                notify("Kamu sudah keluar dari akun.");
              }}
              onExpired={expireSession}
              onExplore={() => changeView("explore")}
            />
          </section>
        )}

        {view === "explore" && (
          <section className="impact-strip">
            <span className="impact-mark">
              <Icon name="leaf" />
            </span>
            <div>
              <span className="section-kicker">
                KECIL LANGKAHNYA. BAIK DAMPAKNYA.
              </span>
              <h2>Makanan baik layak dapat kesempatan kedua.</h2>
              <p>
                Surplus berarti porsi berlebih. Dengan memilihnya, kamu ikut
                mengurangi makanan yang terbuang.
              </p>
            </div>
            <button className="text-button" onClick={() => setHowItWorks(true)}>
              Kenali RescueBite <Icon name="arrow" />
            </button>
          </section>
        )}
        <footer className="site-footer">
          <span className="footer-brand">rescuebite.</span>
          <span>Untuk kantong mahasiswa & bumi yang kita sayangi.</span>
          <span>
            Dibuat untuk teman kampus <Icon name="heart" />
          </span>
        </footer>
      </main>

      <nav className="mobile-nav" aria-label="Navigasi ponsel">
        {navigation.map((item) => (
          <button
            key={item.id}
            onClick={() => changeView(item.id)}
            aria-current={view === item.id ? "page" : undefined}
            className={view === item.id ? "active" : ""}
          >
            <Icon name={item.icon} />
            <span>{item.label}</span>
            {item.id === "saved" && savedCount > 0 && (
              <span className="mobile-count">{savedCount}</span>
            )}
          </button>
        ))}
      </nav>
      <div
        className={`toast ${toast ? "visible" : ""}`}
        role="status"
        aria-live="polite"
      >
        {toast && (
          <>
            <Icon name="check" />
            {toast}
          </>
        )}
      </div>
      {selected && (
        <Modal
          title={`Detail ${selected.name}`}
          onClose={() => {
            if (!checkoutBusy) setSelected(null);
          }}
        >
          <FoodVisual offer={selected} className="detail-visual" />
          <div className="detail-body">
            {demo && <span className="detail-demo">CONTOH TAMPILAN</span>}
            <p className="merchant-name">
              <span className="merchant-dot" />
              {selected.merchantName}
            </p>
            <h2>{selected.name}</h2>
            {selected.description && (
              <p className="food-description">{selected.description}</p>
            )}
            <div className="detail-price">
              <strong>{rupiah(selected.discountPrice)}</strong>
              <s>{rupiah(selected.normalPrice)}</s>
              <span className="discount-tag">Hemat {discount(selected)}%</span>
            </div>
            <div className="detail-facts">
              <div>
                <Icon name="pin" />
                <span>
                  Lokasi pengambilan<strong>{selected.locationName}</strong>
                </span>
              </div>
              <div>
                <Icon name="clock" />
                <span>
                  Jadwal pengambilan
                  <strong>
                    {selected.pickupStart &&
                      `${pickupTime(selected.pickupStart)} – `}
                    {pickupTime(selected.pickupEnd)}
                  </strong>
                </span>
              </div>
              <div>
                <Icon name="bag" />
                <span>
                  Stok tersedia<strong>{selected.availableStock} porsi</strong>
                </span>
              </div>
            </div>
            <div className="detail-note">
              <Icon name="info" />
              <p>
                {demo
                  ? "Ini contoh makanan untuk pratinjau UI. Tidak tersedia untuk dipesan."
                  : "Pesanan memakai pembayaran simulasi tanpa uang nyata. Setelah dibayar, tunjukkan kode pengambilan kepada penjual sesuai jadwal."}
              </p>
            </div>
            {!demo && (
              <CheckoutForm
                key={selected.id}
                offer={selected}
                session={session}
                onLogin={() => {
                  setSelected(null);
                  changeView("account");
                }}
                onExpired={expireSession}
                onSavingChange={setCheckoutBusy}
                onCreated={() => {
                  setSelected(null);
                  setOrderVersion((value) => value + 1);
                  changeView("orders");
                  reload();
                  notify("Pesanan dibuat. Lanjutkan pembayaran simulasi.");
                }}
              />
            )}
            <button
              className="button button-outline"
              onClick={() => toggleSaved(selected)}
            >
              <Icon name="heart" />
              {saved.includes(selected.id)
                ? "Hapus dari favorit"
                : "Simpan makanan"}
            </button>
          </div>
        </Modal>
      )}
      {howItWorks && (
        <Modal
          title="Cara kerja RescueBite"
          onClose={() => setHowItWorks(false)}
        >
          <div className="how-content">
            <span className="profile-avatar">
              <Icon name="leaf" />
            </span>
            <span className="section-kicker">MAKAN HEMAT, KURANGI SURPLUS</span>
            <h2>
              Porsi baik dalam
              <br />
              tiga langkah.
            </h2>
            <ol className="how-steps">
              <li>
                <span>01</span>
                <div>
                  <h3>Temukan yang kamu suka</h3>
                  <p>
                    Jelajahi penawaran surplus dari kantin. Cari nama makanan
                    atau pilih sesuai bujetmu.
                  </p>
                </div>
              </li>
              <li>
                <span>02</span>
                <div>
                  <h3>Cek sebelum memilih</h3>
                  <p>
                    Perhatikan harga, sisa stok, lokasi kantin, dan batas waktu
                    pengambilan.
                  </p>
                </div>
              </li>
              <li>
                <span>03</span>
                <div>
                  <h3>Pesan & ambil di kantin</h3>
                  <p>
                    Masuk, pilih jumlah porsi, dan bayar melalui simulasi.
                    Tunjukkan kode pesanan kepada penjual saat jadwal
                    pengambilan.
                  </p>
                </div>
              </li>
            </ol>
            <button
              className="button button-green"
              onClick={() => {
                setHowItWorks(false);
                changeView("explore");
              }}
            >
              Mulai jelajahi <Icon name="arrow" />
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
