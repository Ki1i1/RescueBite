import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { TOKEN_SERVICE } from '../../application/ports/token.service';
import { USER_REPOSITORY } from '../../application/ports/user.repository';
import { LoginUseCase } from '../../application/use-cases/login.usecase';
import { ManageAccountUseCase } from '../../application/use-cases/manage-account.usecase';
import { AuthController } from '../http/controllers/auth.controller';
import { MobileProfileController } from '../http/controllers/mobile-profile.controller';
import { JwtAuthGuard } from '../http/guards/jwt-auth.guard';
import { RolesGuard } from '../http/guards/roles.guard';
import { PrismaUserRepository } from '../persistence/repositories/prisma-user.repository';
import { JwtTokenService } from '../security/jwt-token.service';

@Module({
  imports: [
    JwtModule.registerAsync({
      global: true,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('JWT_SECRET'),
        signOptions: {
          expiresIn: Number(config.get<string>('JWT_EXPIRES_IN', '86400')),
        },
      }),
    }),
  ],
  controllers: [AuthController, MobileProfileController],
  providers: [
    LoginUseCase,
    ManageAccountUseCase,
    { provide: USER_REPOSITORY, useClass: PrismaUserRepository },
    { provide: TOKEN_SERVICE, useClass: JwtTokenService },
    JwtAuthGuard,
    RolesGuard,
  ],
  exports: [JwtAuthGuard, RolesGuard],
})
export class AuthModule {}
