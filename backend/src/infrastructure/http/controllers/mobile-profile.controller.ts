import { Body, Controller, Get, Patch, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UpdateProfileDto } from '../../../application/dtos/student-account.dto';
import { ManageAccountUseCase } from '../../../application/use-cases/manage-account.usecase';
import { Roles } from '../decorators/roles.decorator';
import { AttemptLimitGuard } from '../guards/attempt-limit.guard';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import type { AuthenticatedRequest } from '../types';

@ApiTags('Mobile BFF')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('STUDENT')
@Controller('mobile/profile')
export class MobileProfileController {
  constructor(private readonly accounts: ManageAccountUseCase) {}

  @Get()
  @ApiOperation({ summary: 'Lihat profil mahasiswa yang sedang masuk' })
  profile(@Req() req: AuthenticatedRequest) {
    return this.accounts.profile(req.user.sub, req.user.role);
  }

  @Patch()
  @UseGuards(AttemptLimitGuard)
  @ApiOperation({ summary: 'Perbarui profil mahasiswa yang sedang masuk' })
  update(@Req() req: AuthenticatedRequest, @Body() dto: UpdateProfileDto) {
    return this.accounts.updateProfile(
      req.user.sub,
      req.user.role,
      req.user.credentialVersion ?? 0,
      dto,
    );
  }
}
