import {
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import {
  MIDTRANS_SANDBOX_GATEWAY,
  type MidtransSandboxGateway,
} from '../../application/ports/midtrans-sandbox.port';
import {
  ORDER_REPOSITORY,
  type OrderRepository,
} from '../../application/ports/order.repository';

@Injectable()
export class MidtransExpiryService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(MidtransExpiryService.name);
  private timer?: NodeJS.Timeout;
  private sweep?: Promise<void>;
  private cursor?: string;

  constructor(
    @Inject(ORDER_REPOSITORY) private readonly orders: OrderRepository,
    @Inject(MIDTRANS_SANDBOX_GATEWAY)
    private readonly midtrans: MidtransSandboxGateway,
  ) {}

  onApplicationBootstrap() {
    this.timer = setInterval(() => this.checkPendingPayments(), 10_000);
    this.timer.unref();
  }

  async onModuleDestroy() {
    clearInterval(this.timer);
    await this.sweep;
  }

  checkPendingPayments() {
    if (this.sweep) return this.sweep;
    this.sweep = this.orders
      .reconcileMidtransPayments(
        (id, amount) => this.midtrans.getStatus(id, amount),
        { after: this.cursor },
      )
      .then((cursor) => {
        this.cursor = cursor;
      })
      .catch(() => this.logger.warn('Gagal menyinkronkan pembayaran Midtrans.'))
      .finally(() => {
        this.sweep = undefined;
      });
    return this.sweep;
  }
}
