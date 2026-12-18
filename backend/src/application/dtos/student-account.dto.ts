import { PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';

class ProfileFields {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString({ message: 'Nama wajib diisi.' })
  @MinLength(2, { message: 'Nama minimal 2 karakter.' })
  @MaxLength(80, { message: 'Nama maksimal 80 karakter.' })
  displayName: string;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail({}, { message: 'Masukkan alamat email yang valid.' })
  @MaxLength(254, { message: 'Email maksimal 254 karakter.' })
  email: string;
}

export class RegisterStudentDto extends ProfileFields {
  @IsString({ message: 'Kata sandi wajib diisi.' })
  @MinLength(8, { message: 'Kata sandi minimal 8 karakter.' })
  @MaxLength(72, { message: 'Kata sandi maksimal 72 byte.' })
  @Matches(/\S/, { message: 'Kata sandi tidak boleh hanya berisi spasi.' })
  password: string;
}

export class UpdateProfileDto extends PartialType(ProfileFields, {
  skipNullProperties: false,
}) {
  @ValidateIf((_profile, value: unknown) => value !== undefined)
  @IsString({ message: 'Masukkan kata sandi saat ini.' })
  @MaxLength(128, { message: 'Kata sandi saat ini maksimal 128 karakter.' })
  currentPassword?: string;

  @ValidateIf((_profile, value: unknown) => value !== undefined)
  @IsString({ message: 'Kata sandi baru wajib diisi.' })
  @MinLength(8, { message: 'Kata sandi baru minimal 8 karakter.' })
  @MaxLength(72, { message: 'Kata sandi baru maksimal 72 byte.' })
  @Matches(/\S/, { message: 'Kata sandi baru tidak boleh hanya berisi spasi.' })
  newPassword?: string;
}
