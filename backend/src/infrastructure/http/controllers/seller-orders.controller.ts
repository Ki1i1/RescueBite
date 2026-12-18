import {
  Body,
  Controller,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ManageOrdersUseCase } from '../../../application/use-cases/manage-orders.usecase';
import { RedeemOrderDto } from '../../../application/dtos/redeem-order.dto';
import { Roles } from '../decorators/roles.decorator';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import type { AuthenticatedRequest } from '../types';

import { AttemptLimitGuard } from '../guards/attempt-limit.guard';

@ApiTags('Seller BFF')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('SELLER')
@Controller('seller/orders')
export class SellerOrdersController {
  constructor(private readonly orders: ManageOrdersUseCase) {}
  @Post(':id/redeem')
  @UseGuards(AttemptLimitGuard)
  @ApiOperation({
    summary: 'Verifikasi kode pengambilan pesanan PAID milik kantin penjual',
  })
  redeem(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RedeemOrderDto,
  ) {
    return this.orders.redeem(req.user.sub, id, dto.pickupCode);
  }
}
