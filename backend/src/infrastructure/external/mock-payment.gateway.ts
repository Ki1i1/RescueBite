import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  PaymentGateway,
  PaymentRequest,
  PaymentResult,
} from '../../application/ports/payment-gateway.port';

@Injectable()
export class MockPaymentGateway implements PaymentGateway {
  constructor(private readonly config: ConfigService) {}
  async createPayment(request: PaymentRequest): Promise<PaymentResult> {
    return {
      gateway: 'mock',
      gatewayOrderId: `MOCK-${request.orderId}`,
      paymentUrl: `${(this.config.get<string>('STUDENT_WEB_URL') || 'http://localhost:5174').replace(/\/$/, '')}/?order=${request.orderId}`,
    };
  }
}
