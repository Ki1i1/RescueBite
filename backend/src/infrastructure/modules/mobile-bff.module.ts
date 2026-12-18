import { Module } from '@nestjs/common';
import { MIDTRANS_SANDBOX_GATEWAY } from '../../application/ports/midtrans-sandbox.port';
import { OFFER_REPOSITORY } from '../../application/ports/offer.repository';
import { ORDER_REPOSITORY } from '../../application/ports/order.repository';
import { PAYMENT_GATEWAY } from '../../application/ports/payment-gateway.port';
import { CreateOrderUseCase } from '../../application/use-cases/create-order.usecase';
import { ManageOrdersUseCase } from '../../application/use-cases/manage-orders.usecase';
import { GetMobileOffersUseCase } from '../../application/use-cases/get-mobile-offers.usecase';
import { MockPaymentGateway } from '../external/mock-payment.gateway';
import { MidtransSnapSandboxGateway } from '../external/midtrans-sandbox.gateway';
import { MidtransExpiryService } from '../external/midtrans-expiry.service';
import { MobileOffersController } from '../http/controllers/mobile-offers.controller';
import { MobileOrdersController } from '../http/controllers/mobile-orders.controller';
import { PrismaOfferRepository } from '../persistence/repositories/prisma-offer.repository';
import { PrismaOrderRepository } from '../persistence/repositories/prisma-order.repository';
import { AuthModule } from './auth.module';

@Module({
  imports: [AuthModule],
  controllers: [MobileOffersController, MobileOrdersController],
  providers: [
    GetMobileOffersUseCase,
    CreateOrderUseCase,
    ManageOrdersUseCase,
    MidtransExpiryService,
    { provide: OFFER_REPOSITORY, useClass: PrismaOfferRepository },
    { provide: ORDER_REPOSITORY, useClass: PrismaOrderRepository },
    { provide: PAYMENT_GATEWAY, useClass: MockPaymentGateway },
    { provide: MIDTRANS_SANDBOX_GATEWAY, useClass: MidtransSnapSandboxGateway },
  ],
})
export class MobileBffModule {}
