const nativeApi =
  location.origin === "https://app.rescuebite.local"
    ? new URLSearchParams(location.search).get("api")
    : null;
export const API_URL = (
  nativeApi ||
  import.meta.env.VITE_API_URL ||
  "/api"
).replace(/\/$/, "");
export interface Offer {
  id: string;
  name: string;
  description?: string | null;
  merchantName: string;
  locationName: string;
  photoUrl: string | null;
  normalPrice: number;
  discountPrice: number;
  availableStock: number;
  pickupStart?: string;
  pickupEnd: string;
}
export interface StudentProfile {
  id: string;
  email: string;
  role: "STUDENT";
  displayName?: string | null;
}
export interface StudentSession {
  accessToken: string;
  user: StudentProfile;
}
export const rupiah = (value: number) => "Rp" + value.toLocaleString("id-ID");
export const discount = (offer: Offer) =>
  offer.normalPrice > 0
    ? Math.max(
        0,
        Math.round((1 - offer.discountPrice / offer.normalPrice) * 100),
      )
    : 0;
export const pickupTime = (iso: string) =>
  new Date(iso).toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    timeZoneName: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
export function readStorage<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) || "null") ?? fallback;
  } catch {
    return fallback;
  }
}
export function writeStorage(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* Use in-memory state if storage is unavailable. */
  }
}
export function readSession(): StudentSession | null {
  const session = readStorage<StudentSession | null>(
    "rescuebite.student.session",
    null,
  );
  if (
    !session ||
    session.user?.role !== "STUDENT" ||
    typeof session.accessToken !== "string"
  )
    return null;
  try {
    const payload = JSON.parse(
      atob(
        session.accessToken.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"),
      ),
    );
    return payload.exp * 1000 > Date.now() ? session : null;
  } catch {
    return null;
  }
}
export function createDemoOffers(): Offer[] {
  const end = new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString();
  return [
    {
      id: "demo-geprek",
      name: "Nasi ayam geprek",
      merchantName: "Kantin Teknik",
      locationName: "Kantin Teknik · Lantai 1",
      photoUrl: null,
      normalPrice: 18000,
      discountPrice: 9000,
      availableStock: 4,
      pickupEnd: end,
    },
    {
      id: "demo-roti",
      name: "Paket roti sore",
      merchantName: "Roti Sudut Kampus",
      locationName: "Area perpustakaan",
      photoUrl: null,
      normalPrice: 20000,
      discountPrice: 10000,
      availableStock: 6,
      pickupEnd: end,
    },
    {
      id: "demo-salad",
      name: "Salad sayur segar",
      merchantName: "Dapur Hijau",
      locationName: "Kantin pusat · Lantai 2",
      photoUrl: null,
      normalPrice: 25000,
      discountPrice: 15000,
      availableStock: 3,
      pickupEnd: end,
    },
    {
      id: "demo-mie",
      name: "Mie ayam pangsit",
      merchantName: "Warung Bu Sari",
      locationName: "Area gerbang utama",
      photoUrl: null,
      normalPrice: 16000,
      discountPrice: 8000,
      availableStock: 5,
      pickupEnd: end,
    },
  ];
}
export function foodEmoji(name: string) {
  if (/roti|kue|donat/i.test(name)) return "🥐";
  if (/salad|sayur/i.test(name)) return "🥗";
  if (/mie|mi |bakso|soto/i.test(name)) return "🍜";
  if (/minum|kopi|teh|jus/i.test(name)) return "🥤";
  return "🍱";
}
