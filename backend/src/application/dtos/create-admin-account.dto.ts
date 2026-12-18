import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import type { AdminAccountRole } from '../ports/admin.repository';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreateAdminAccountDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail({}, { message: 'Masukkan alamat email yang valid.' })
  @MaxLength(254, { message: 'Email maksimal 254 karakter.' })
  email: string;

  @IsString({ message: 'Kata sandi wajib diisi.' })
  @MinLength(12, { message: 'Kata sandi minimal 12 karakter.' })
  @MaxLength(72, { message: 'Kata sandi maksimal 72 byte.' })
  @Matches(/\S/, { message: 'Kata sandi tidak boleh hanya berisi spasi.' })
  password: string;

  @IsIn(['SELLER', 'ADMIN'], { message: 'Pilih peran Penjual atau Admin.' })
  role: AdminAccountRole;

  @ValidateIf((account: CreateAdminAccountDto) => account.role === 'SELLER')
  @Transform(trim)
  @IsString({ message: 'Nama kantin wajib diisi.' })
  @MinLength(2, { message: 'Nama kantin minimal 2 karakter.' })
  @MaxLength(100, { message: 'Nama kantin maksimal 100 karakter.' })
  merchantName?: string;

  @ValidateIf((account: CreateAdminAccountDto) => account.role === 'SELLER')
  @Transform(trim)
  @IsString({ message: 'Lokasi kantin wajib diisi.' })
  @MinLength(2, { message: 'Lokasi kantin minimal 2 karakter.' })
  @MaxLength(200, { message: 'Lokasi kantin maksimal 200 karakter.' })
  locationName?: string;
}
