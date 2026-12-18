export const PAYMENT_GATEWAY = Symbol('PAYMENT_GATEWAY');

export interface PaymentRequest {
  orderId: string;
  grossAmount: number;
  itemName: string;
  quantity: number;
}

export interface PaymentResult {
  gateway: string;
  gatewayOrderId: string;
  paymentUrl: string;
}

export interface PaymentGateway {
  createPayment(request: PaymentRequest): Promise<PaymentResult>;
}
