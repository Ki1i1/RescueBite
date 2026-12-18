import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from './infrastructure/modules/auth.module';
import { MobileBffModule } from './infrastructure/modules/mobile-bff.module';
import { PrismaModule } from './infrastructure/modules/prisma.module';
import { SellerBffModule } from './infrastructure/modules/seller-bff.module';
import { AdminBffModule } from './infrastructure/modules/admin-bff.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    AuthModule,
    MobileBffModule,
    SellerBffModule,
    AdminBffModule,
  ],
})
export class AppModule {}
