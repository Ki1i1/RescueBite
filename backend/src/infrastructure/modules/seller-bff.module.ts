import { Module } from '@nestjs/common';
import { MIDTRANS_SANDBOX_GATEWAY } from '../../application/ports/midtrans-sandbox.port';
import { OFFER_REPOSITORY } from '../../application/ports/offer.repository';
import { GetSellerDashboardUseCase } from '../../application/use-cases/get-seller-dashboard.usecase';
import { SellerDashboardController } from '../http/controllers/seller-dashboard.controller';
import { PrismaOfferRepository } from '../persistence/repositories/prisma-offer.repository';
import { AuthModule } from './auth.module';
import { CreateOfferUseCase } from '../../application/use-cases/create-offer.usecase';
import { ManageSellerOffersUseCase } from '../../application/use-cases/manage-seller-offers.usecase';
import { SellerOffersController } from '../http/controllers/seller-offers.controller';
import { SellerOrdersController } from '../http/controllers/seller-orders.controller';
import { ManageOrdersUseCase } from '../../application/use-cases/manage-orders.usecase';
import { ORDER_REPOSITORY } from '../../application/ports/order.repository';
import { PrismaOrderRepository } from '../persistence/repositories/prisma-order.repository';
import { MidtransSnapSandboxGateway } from '../external/midtrans-sandbox.gateway';

@Module({
  imports: [AuthModule],
  controllers: [
    SellerDashboardController,
    SellerOffersController,
    SellerOrdersController,
  ],
  providers: [
    GetSellerDashboardUseCase,
    CreateOfferUseCase,
    ManageSellerOffersUseCase,
    ManageOrdersUseCase,
    { provide: ORDER_REPOSITORY, useClass: PrismaOrderRepository },
    { provide: OFFER_REPOSITORY, useClass: PrismaOfferRepository },
    { provide: MIDTRANS_SANDBOX_GATEWAY, useClass: MidtransSnapSandboxGateway },
  ],
})
export class SellerBffModule {}
