import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { GetSellerDashboardUseCase } from '../../../application/use-cases/get-seller-dashboard.usecase';
import { Roles } from '../decorators/roles.decorator';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import type { AuthenticatedRequest } from '../types';

@ApiTags('Seller BFF')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('SELLER')
@Controller('seller/dashboard')
export class SellerDashboardController {
  constructor(private readonly getSellerDashboard: GetSellerDashboardUseCase) {}

  @Get()
  @ApiOperation({
    summary: 'Dashboard DETAIL untuk web penjual (wajib login seller)',
  })
  getDashboard(@Req() req: AuthenticatedRequest) {
    return this.getSellerDashboard.execute(req.user.sub);
  }
}
