export const ADMIN_REPOSITORY = Symbol('ADMIN_REPOSITORY');
export interface AdminDashboard {
  summary: {
    activeMerchants: number;
    studentCount: number;
    pendingOrders: number;
    mealsRescued: number;
    completedValue: number;
  };
  merchants: {
    id: string;
    name: string;
    locationName: string;
    status: string;
    ownerEmail: string;
    offerCount: number;
    orderCount: number;
  }[];
  orders: {
    id: string;
    studentEmail: string;
    productName: string;
    merchantName: string;
    quantity: number;
    totalPrice: number;
    status: string;
    createdAt: Date;
  }[];
}
export type AdminAccountRole = 'ADMIN' | 'SELLER';

export interface AdminAccount {
  id: string;
  email: string;
  role: AdminAccountRole;
  createdAt: Date;
  merchant: {
    id: string;
    name: string;
    locationName: string;
    status: 'ACTIVE' | 'INACTIVE';
  } | null;
}

export type CreateAdminAccount = { email: string; passwordHash: string } & (
  | { role: 'ADMIN' }
  | { role: 'SELLER'; merchantName: string; locationName: string }
);

export interface AdminRepository {
  listAccounts(): Promise<AdminAccount[]>;
  createAccount(account: CreateAdminAccount): Promise<AdminAccount>;
  getDashboard(): Promise<AdminDashboard>;
  setMerchantStatus(
    id: string,
    status: 'ACTIVE' | 'INACTIVE',
  ): Promise<{ id: string; name: string; status: string }>;
}
