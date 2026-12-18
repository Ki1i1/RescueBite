export type OrderStatus =
  'PENDING_PAYMENT' | 'PAID' | 'COMPLETED' | 'CANCELLED' | 'EXPIRED' | 'FAILED';

export interface OrderModel {
  id: string;
  studentEmail: string;
  productName: string;
  quantity: number;
  totalPrice: number;
  status: OrderStatus;
  pickupStart: Date;
  pickupEnd: Date;
  createdAt: Date;
}
