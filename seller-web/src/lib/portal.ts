export interface Product {
  id: string;
  name: string;
  description: string | null;
  photoUrl?: string | null;
  normalPrice: number;
  discountPrice: number;
  totalStock: number;
  availableStock: number;
  pickupStart: string;
  pickupEnd: string;
  status: string;
}
export interface Order {
  id: string;
  studentEmail: string;
  productName: string;
  quantity: number;
  totalPrice: number;
  status: string;
  createdAt: string;
  merchantName?: string;
  pickupStart?: string;
  pickupEnd?: string;
  locationName?: string;
}
export interface Merchant {
  id: string;
  name: string;
  locationName: string;
  status: string;
  ownerEmail?: string;
  offerCount?: number;
  orderCount?: number;
}
export interface SellerData {
  merchant: Merchant;
  summary: {
    activeProducts: number;
    incomingOrders: number;
    soldToday: number;
    revenueToday: number;
    foodRescuedToday: number;
  };
  products: Product[];
  orders: Order[];
}
export interface AdminData {
  summary: {
    activeMerchants: number;
    studentCount: number;
    pendingOrders: number;
    mealsRescued: number;
    completedValue: number;
  };
  merchants: Merchant[];
  orders: Order[];
}
export const rupiah = (n: number) => "Rp" + n.toLocaleString("id-ID");
export const dateTime = (s: string) =>
  new Date(s).toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
  });
export const statusLabel: Record<string, string> = {
  ACTIVE: "Aktif",
  INACTIVE: "Nonaktif",
  SOLD_OUT: "Habis",
  EXPIRED: "Kedaluwarsa",
  ARCHIVED: "Diarsipkan",
  PENDING_PAYMENT: "Menunggu pembayaran",
  PAID: "Siap diambil",
  COMPLETED: "Selesai",
  CANCELLED: "Dibatalkan",
  FAILED: "Gagal",
};
export function productStatus(p: Product) {
  return p.status === "ACTIVE" && new Date(p.pickupEnd) <= new Date()
    ? "EXPIRED"
    : p.status === "ACTIVE" && !p.availableStock
      ? "SOLD_OUT"
      : p.status;
}
export function demoSeller(): SellerData {
  const start = new Date(Date.now() - 30 * 60000).toISOString(),
    end = new Date(Date.now() + 3 * 3600000).toISOString();
  const products = [
    "Nasi ayam geprek",
    "Mie ayam pangsit",
    "Paket roti sore",
  ].map((name, i) => ({
    id: `demo-product-${i}`,
    name,
    description: "Makanan surplus dari kantin. Data contoh untuk mockup.",
    normalPrice: [18000, 16000, 20000][i],
    discountPrice: [9000, 8000, 10000][i],
    totalStock: [10, 8, 6][i],
    availableStock: [4, 5, 3][i],
    pickupStart: start,
    pickupEnd: end,
    status: "ACTIVE",
  }));
  const orders = [
    "PAID",
    "PENDING_PAYMENT",
    "COMPLETED",
    "PAID",
    "COMPLETED",
    "CANCELLED",
  ].map((status, i) => ({
    id: `demo-order-${i}`,
    studentEmail: `mahasiswa${i + 1}@example.test`,
    productName: products[i % 3].name,
    quantity: (i % 2) + 1,
    totalPrice: products[i % 3].discountPrice * ((i % 2) + 1),
    status,
    createdAt: new Date(Date.now() - i * 12 * 60000).toISOString(),
    merchantName: "Kantin Teknik",
  }));
  const done = orders.filter((o) => o.status === "COMPLETED");
  return {
    merchant: {
      id: "demo-merchant-0",
      name: "Kantin Teknik",
      locationName: "Gedung Teknik · Lantai 1",
      status: "ACTIVE",
    },
    products,
    orders,
    summary: {
      activeProducts: products.length,
      incomingOrders: orders.filter((o) => o.status === "PAID").length,
      soldToday: done.reduce((a, o) => a + o.quantity, 0),
      revenueToday: done.reduce((a, o) => a + o.totalPrice, 0),
      foodRescuedToday: done.reduce((a, o) => a + o.quantity, 0),
    },
  };
}
export function demoAdmin(): AdminData {
  const seller = demoSeller();
  return {
    summary: {
      activeMerchants: 3,
      studentCount: 86,
      pendingOrders: seller.orders.filter((o) => o.status === "PENDING_PAYMENT")
        .length,
      mealsRescued: seller.summary.foodRescuedToday,
      completedValue: seller.summary.revenueToday,
    },
    merchants: [
      "Kantin Teknik",
      "Dapur Hijau",
      "Roti Sudut Kampus",
      "Warung Bu Sari",
    ].map((name, i) => ({
      id: `demo-merchant-${i}`,
      name,
      locationName: [
        "Gedung Teknik · Lantai 1",
        "Kantin pusat · Lantai 2",
        "Area perpustakaan",
        "Gerbang utama",
      ][i],
      status: i === 3 ? "INACTIVE" : "ACTIVE",
      ownerEmail: `mitra${i + 1}@example.test`,
      offerCount: [3, 2, 1, 0][i],
      orderCount: [6, 0, 0, 0][i],
    })),
    orders: seller.orders,
  };
}
