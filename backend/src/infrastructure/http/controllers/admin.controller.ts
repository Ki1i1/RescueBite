import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsIn } from 'class-validator';
import { CreateAdminAccountDto } from '../../../application/dtos/create-admin-account.dto';
import { ManageAdminUseCase } from '../../../application/use-cases/manage-admin.usecase';
import { Roles } from '../decorators/roles.decorator';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
class MerchantStatusDto {
  @IsIn(['ACTIVE', 'INACTIVE']) status: 'ACTIVE' | 'INACTIVE';
}
@ApiTags('Admin BFF')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@Controller('admin')
export class AdminController {
  constructor(private readonly admin: ManageAdminUseCase) {}
  @Get('accounts')
  @ApiOperation({ summary: 'Daftar akun admin dan penjual' })
  accounts() {
    return this.admin.listAccounts();
  }

  @Post('accounts')
  @ApiOperation({ summary: 'Buat akun admin atau penjual' })
  createAccount(@Body() dto: CreateAdminAccountDto) {
    return this.admin.createAccount(dto);
  }

  @Get('dashboard')
  @ApiOperation({
    summary: 'Ringkasan admin, maksimal 100 kantin dan 100 transaksi terbaru',
  })
  dashboard() {
    return this.admin.dashboard();
  }
  @Patch('merchants/:id/status')
  @ApiOperation({ summary: 'Aktifkan atau nonaktifkan kantin (khusus admin)' })
  status(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MerchantStatusDto,
  ) {
    return this.admin.setMerchantStatus(id, dto.status);
  }
}
