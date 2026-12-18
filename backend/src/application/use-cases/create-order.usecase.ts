import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import type { CreateOrderDto } from '../dtos/create-order.dto';
import { OFFER_REPOSITORY } from '../ports/offer.repository';
import type { OfferRepository } from '../ports/offer.repository';
import { ORDER_REPOSITORY } from '../ports/order.repository';
import type { OrderRepository } from '../ports/order.repository';
import { PAYMENT_GATEWAY } from '../ports/payment-gateway.port';
import type { PaymentGateway } from '../ports/payment-gateway.port';
import {
  MIDTRANS_MIN_CHECKOUT_MS,
  MIDTRANS_SANDBOX_GATEWAY,
} from '../ports/midtrans-sandbox.port';
import type { MidtransSandboxGateway } from '../ports/midtrans-sandbox.port';

export interface CreateOrderResult {
  orderId: string;
  status: string;
  totalPrice: number;
  paymentUrl: string;
  pickupEnd: Date;
}

@Injectable()
export class CreateOrderUseCase {
  constructor(
    @Inject(OFFER_REPOSITORY)
    private readonly offerRepository: OfferRepository,
    @Inject(ORDER_REPOSITORY)
    private readonly orderRepository: OrderRepository,
    @Inject(PAYMENT_GATEWAY)
    private readonly paymentGateway: PaymentGateway,
    @Inject(MIDTRANS_SANDBOX_GATEWAY)
    private readonly midtrans: MidtransSandboxGateway,
    private readonly config: ConfigService,
  ) {}

  async execute(
    studentId: string,
    dto: CreateOrderDto,
  ): Promise<CreateOrderResult> {
    if (dto.requestKey) {
      const previous = await this.orderRepository.findRequest(
        studentId,
        dto.requestKey,
        dto.offerId,
        dto.quantity,
      );
      if (previous) return previous;
    }
    const provider =
      this.config.get<string>('PAYMENT_PROVIDER')?.trim() || 'mock';
    if (provider === 'midtrans') this.midtrans.assertConfigured();
    else if (provider !== 'mock') {
      throw new ServiceUnavailableException(
        'Penyedia pembayaran belum dikonfigurasi.',
      );
    } else if (this.config.get('MOCK_PAYMENTS_ENABLED') !== 'true') {
      throw new ForbiddenException('Pemesanan simulasi belum diaktifkan');
    }
    const offer = await this.offerRepository.getOfferById(dto.offerId);

    if (!offer) throw new BadRequestException('Penawaran tidak tersedia');
    if (
      provider === 'midtrans' &&
      offer.pickupEnd.getTime() - Date.now() < MIDTRANS_MIN_CHECKOUT_MS
    ) {
      throw new BadRequestException(
        'Waktu pengambilan terlalu dekat untuk pembayaran Midtrans.',
      );
    }

    const orderId = randomUUID();
    const pickupCode =
      'RB-' + randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase();
    const qrPayload = `${orderId}|${pickupCode}`;
    const totalPrice = offer.discountPrice * dto.quantity;

    // The Midtrans link is created on demand after the stock reservation commits.
    const payment =
      provider === 'midtrans'
        ? { gateway: 'midtrans', gatewayOrderId: '', paymentUrl: '' }
        : await this.paymentGateway.createPayment({
            orderId,
            grossAmount: totalPrice,
            itemName: offer.name,
            quantity: dto.quantity,
          });

    return this.orderRepository.createOrder(
      {
        requestKey: dto.requestKey,
        productName: offer.name,
        unitPrice: offer.discountPrice,
        id: orderId,
        studentId,
        offerId: offer.id,
        merchantId: offer.merchant.id,
        quantity: dto.quantity,
        totalPrice,
        pickupCode,
        qrPayload,
        pickupStart: offer.pickupStart,
        pickupEnd: offer.pickupEnd,
      },
      {
        gateway: payment.gateway,
        gatewayOrderId: payment.gatewayOrderId,
        paymentUrl: payment.paymentUrl,
        grossAmount: totalPrice,
      },
    );
  }
}
