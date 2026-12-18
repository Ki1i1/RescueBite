import { createHash } from 'node:crypto';
import { PrismaService } from '../../persistence/prisma/prisma.service';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import type { AuthenticatedRequest } from '../types';
import {
  Body,
  Controller,
  Get,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { LoginDto } from '../../../application/dtos/login.dto';
import {
  RegisterStudentDto,
  UpdateProfileDto,
} from '../../../application/dtos/student-account.dto';
import { LoginUseCase } from '../../../application/use-cases/login.usecase';
import { ManageAccountUseCase } from '../../../application/use-cases/manage-account.usecase';

import { AttemptLimitGuard } from '../guards/attempt-limit.guard';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly loginUseCase: LoginUseCase,
    private readonly accounts: ManageAccountUseCase,
    private readonly db: PrismaService,
  ) {}

  @Post('register')
  @UseGuards(AttemptLimitGuard)
  @ApiOperation({ summary: 'Daftar akun mahasiswa dan masuk' })
  register(@Body() dto: RegisterStudentDto) {
    return this.accounts.register(dto);
  }

  @Post('login')
  @UseGuards(AttemptLimitGuard)
  @ApiOperation({
    summary: 'Login student / seller / admin, mengembalikan JWT',
  })
  login(@Body() dto: LoginDto) {
    return this.loginUseCase.execute(dto.email, dto.password);
  }

  @Get('profile')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Lihat profil akun yang sedang masuk' })
  profile(@Req() req: AuthenticatedRequest) {
    return this.accounts.profile(req.user.sub, req.user.role);
  }

  @Patch('profile')
  @UseGuards(JwtAuthGuard, AttemptLimitGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Perbarui profil akun yang sedang masuk' })
  updateProfile(
    @Req() req: AuthenticatedRequest,
    @Body() dto: UpdateProfileDto,
  ) {
    return this.accounts.updateProfile(
      req.user.sub,
      req.user.role,
      req.user.credentialVersion ?? 0,
      dto,
    );
  }

  @Post('logout')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Cabut token sesi saat ini' })
  async logout(@Req() req: AuthenticatedRequest) {
    const digest = createHash('sha256')
      .update(req.headers.authorization!.slice(7))
      .digest('hex');
    const payload = req.user as typeof req.user & { exp: number };
    await this.db.revokedToken.upsert({
      where: { digest },
      update: {},
      create: { digest, expiresAt: new Date(payload.exp * 1000) },
    });
    await this.db.revokedToken.deleteMany({
      where: { expiresAt: { lt: new Date() } },
    });
    return { success: true };
  }
}
