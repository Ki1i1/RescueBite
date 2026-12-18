export const MIDTRANS_SANDBOX_GATEWAY = Symbol('MIDTRANS_SANDBOX_GATEWAY');
export const MIDTRANS_MIN_CHECKOUT_MS = 5 * 60_000;
export const MIDTRANS_CHECKOUT_WINDOW_MS = 15 * 60_000;

export type GetSandboxPaymentStatus = (
  providerId: string,
  amount: number,
) => Promise<VerifiedSandboxPayment | null>;

export interface SandboxPaymentRequest {
  localOrderId: string;
  gatewayOrderId: string;
  totalPrice: number;
  productName: string;
  quantity: number;
  pickupEnd: Date;
  returnOrigin?: string;
}

export interface SandboxPaymentLink {
  paymentUrl: string;
  snapToken: string;
  expiresAt: Date;
}

export interface VerifiedSandboxPayment {
  outcome: 'pending' | 'paid' | 'cancelled' | 'expired';
  transactionStatus: string;
  transactionId?: string;
  paymentType?: string;
}

export interface MidtransSandboxGateway {
  assertConfigured(): void;
  createLink(request: SandboxPaymentRequest): Promise<SandboxPaymentLink>;
  getStatus(
    gatewayOrderId: string,
    totalPrice: number,
  ): Promise<VerifiedSandboxPayment | null>;
}
