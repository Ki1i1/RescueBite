import type {
  GetSandboxPaymentStatus,
  SandboxPaymentLink,
  SandboxPaymentRequest,
} from './midtrans-sandbox.port';

export const ORDER_REPOSITORY = Symbol('ORDER_REPOSITORY');

export interface CreateOrderInput {
  requestKey?: string;
  productName: string;
  unitPrice: number;
  id: string;
  studentId: string;
  offerId: string;
  merchantId: string;
  quantity: number;
  totalPrice: number;
  pickupCode: string;
  qrPayload: string;
  pickupStart: Date;
  pickupEnd: Date;
}

export interface PaymentAttachment {
  gateway: string;
  gatewayOrderId: string;
  paymentUrl: string;
  grossAmount: number;
}

export interface OrderReceipt {
  orderId: string;
  status: string;
  totalPrice: number;
  paymentUrl: string;
  pickupEnd: Date;
}
export interface OrderRepository {
  findRequest(
    studentId: string,
    key: string,
    offerId: string,
    quantity: number,
  ): Promise<OrderReceipt | null>;

  createOrder(
    input: CreateOrderInput,
    payment: PaymentAttachment,
  ): Promise<OrderReceipt>;
  getStudentOrders(studentId: string): Promise<StudentOrder[]>;
  reconcileMidtransPayments(
    getStatus: GetSandboxPaymentStatus,
    scope: { studentId?: string; after?: string },
  ): Promise<string | undefined>;
  openMidtransPayment(
    studentId: string,
    orderId: string,
    createLink: (request: SandboxPaymentRequest) => Promise<SandboxPaymentLink>,
    getStatus: GetSandboxPaymentStatus,
    returnOrigin?: string,
  ): Promise<StudentOrder>;
  syncMidtransPayment(
    studentId: string,
    orderId: string,
    getStatus: GetSandboxPaymentStatus,
  ): Promise<StudentOrder>;
  payMock(studentId: string, orderId: string): Promise<StudentOrder>;
  cancel(studentId: string, orderId: string): Promise<StudentOrder>;
  redeem(
    sellerId: string,
    orderId: string,
    pickupCode: string,
  ): Promise<{ id: string; status: string }>;
}

export interface StudentOrder {
  id: string;
  offerId: string;
  productName: string;
  merchantName: string;
  locationName: string;
  quantity: number;
  totalPrice: number;
  status: string;
  pickupStart: Date;
  pickupEnd: Date;
  pickupCode: string | null;
  paymentGateway: string | null;
  paymentUrl: string | null;
  paymentExpiresAt: Date | null;
  canOpenPayment: boolean;
  canCancel: boolean;
  createdAt: Date;
}
