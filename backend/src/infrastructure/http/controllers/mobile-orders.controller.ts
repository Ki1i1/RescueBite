import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CreateOrderDto } from '../../../application/dtos/create-order.dto';
import { CreateOrderUseCase } from '../../../application/use-cases/create-order.usecase';
import { ManageOrdersUseCase } from '../../../application/use-cases/manage-orders.usecase';
import { Roles } from '../decorators/roles.decorator';
import { AttemptLimitGuard } from '../guards/attempt-limit.guard';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import type { AuthenticatedRequest } from '../types';

@ApiTags('Mobile BFF')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('STUDENT')
@Controller('mobile/orders')
export class MobileOrdersController {
  constructor(
    private readonly createOrder: CreateOrderUseCase,
    private readonly manageOrders: ManageOrdersUseCase,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Pesanan milik mahasiswa yang sedang login' })
  list(@Req() req: AuthenticatedRequest) {
    return this.manageOrders.list(req.user.sub);
  }

  @Post(':id/mock-pay')
  @ApiOperation({ summary: 'Bayar simulasi lokal, tanpa transaksi uang nyata' })
  pay(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.manageOrders.pay(req.user.sub, id);
  }

  @Post(':id/cancel')
  @ApiOperation({
    summary: 'Batalkan pesanan belum dibayar dan kembalikan stok',
  })
  cancel(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.manageOrders.cancel(req.user.sub, id);
  }

  @Post(':id/midtrans')
  @UseGuards(AttemptLimitGuard)
  @ApiOperation({ summary: 'Buka atau lanjutkan pembayaran Midtrans Sandbox' })
  openMidtrans(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('origin') origin?: string,
  ) {
    return this.manageOrders.openMidtrans(req.user.sub, id, origin);
  }

  @Post(':id/payment-status')
  @UseGuards(AttemptLimitGuard)
  @ApiOperation({
    summary: 'Periksa status pesanan langsung ke Midtrans Sandbox',
  })
  paymentStatus(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.manageOrders.syncMidtrans(req.user.sub, id);
  }

  @Post()
  @ApiOperation({
    summary: 'Checkout pesanan mahasiswa, mengembalikan paymentUrl',
  })
  create(@Req() req: AuthenticatedRequest, @Body() dto: CreateOrderDto) {
    return this.createOrder.execute(req.user.sub, dto);
  }
}
