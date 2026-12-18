import { Module } from '@nestjs/common';
import { ADMIN_REPOSITORY } from '../../application/ports/admin.repository';
import { ManageAdminUseCase } from '../../application/use-cases/manage-admin.usecase';
import { AdminController } from '../http/controllers/admin.controller';
import { PrismaAdminRepository } from '../persistence/repositories/prisma-admin.repository';
import { AuthModule } from './auth.module';
@Module({
  imports: [AuthModule],
  controllers: [AdminController],
  providers: [
    ManageAdminUseCase,
    { provide: ADMIN_REPOSITORY, useClass: PrismaAdminRepository },
  ],
})
export class AdminBffModule {}
