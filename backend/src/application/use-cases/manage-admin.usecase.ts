import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import bcrypt from 'bcryptjs';
import type { CreateAdminAccountDto } from '../dtos/create-admin-account.dto';
import { ADMIN_REPOSITORY } from '../ports/admin.repository';
import type { AdminRepository } from '../ports/admin.repository';
@Injectable()
export class ManageAdminUseCase {
  constructor(
    @Inject(ADMIN_REPOSITORY) private readonly admin: AdminRepository,
  ) {}
  listAccounts() {
    return this.admin.listAccounts();
  }

  async createAccount(dto: CreateAdminAccountDto) {
    if (bcrypt.truncates(dto.password)) {
      throw new BadRequestException('Kata sandi maksimal 72 byte.');
    }
    const passwordHash = await bcrypt.hash(dto.password, 12);
    const credentials = { email: dto.email, passwordHash };
    if (dto.role === 'ADMIN') {
      return this.admin.createAccount({ ...credentials, role: 'ADMIN' });
    }
    const { merchantName, locationName } = dto;
    if (!merchantName || !locationName) {
      throw new BadRequestException(
        'Penjual wajib memiliki nama dan lokasi kantin.',
      );
    }
    return this.admin.createAccount({
      ...credentials,
      role: 'SELLER',
      merchantName,
      locationName,
    });
  }

  dashboard() {
    return this.admin.getDashboard();
  }
  setMerchantStatus(id: string, status: 'ACTIVE' | 'INACTIVE') {
    return this.admin.setMerchantStatus(id, status);
  }
}
