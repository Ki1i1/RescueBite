import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MIDTRANS_SANDBOX_GATEWAY } from '../ports/midtrans-sandbox.port';
import type { MidtransSandboxGateway } from '../ports/midtrans-sandbox.port';
import { ORDER_REPOSITORY } from '../ports/order.repository';
import type { OrderRepository } from '../ports/order.repository';

@Injectable()
export class ManageOrdersUseCase {
  constructor(
    @Inject(ORDER_REPOSITORY) private readonly orders: OrderRepository,
    private readonly config: ConfigService,
    @Inject(MIDTRANS_SANDBOX_GATEWAY)
    private readonly midtrans: MidtransSandboxGateway,
  ) {}

  private readonly getMidtransStatus = (id: string, amount: number) =>
    this.midtrans.getStatus(id, amount);

  async list(studentId: string) {
    await this.orders.reconcileMidtransPayments(this.getMidtransStatus, {
      studentId,
    });
    return {
      orders: await this.orders.getStudentOrders(studentId),
      mockPaymentsEnabled: this.config.get('MOCK_PAYMENTS_ENABLED') === 'true',
    };
  }
  pay(studentId: string, orderId: string) {
    if (this.config.get('MOCK_PAYMENTS_ENABLED') !== 'true')
      throw new ForbiddenException('Pembayaran simulasi dinonaktifkan');
    return this.orders.payMock(studentId, orderId);
  }
  cancel(studentId: string, orderId: string) {
    return this.orders.cancel(studentId, orderId);
  }
  openMidtrans(studentId: string, orderId: string, returnOrigin?: string) {
    return this.orders.openMidtransPayment(
      studentId,
      orderId,
      (request) => this.midtrans.createLink(request),
      this.getMidtransStatus,
      returnOrigin,
    );
  }
  syncMidtrans(studentId: string, orderId: string) {
    return this.orders.syncMidtransPayment(
      studentId,
      orderId,
      this.getMidtransStatus,
    );
  }
  redeem(sellerId: string, orderId: string, code: string) {
    return this.orders.redeem(sellerId, orderId, code);
  }
}
