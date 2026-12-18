import { Transform } from 'class-transformer';
import { OmitType, PartialType } from '@nestjs/swagger';
import {
  Equals,
  IsBoolean,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';

function multipartInteger({ value }: { value: unknown }) {
  return typeof value === 'string' && /^\d+$/.test(value)
    ? Number(value)
    : value;
}

export class CreateOfferDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(5)
  @MaxLength(1000)
  description: string;

  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(2000)
  photoUrl?: string;

  @Transform(multipartInteger)
  @IsInt()
  @Min(1)
  @Max(1000000)
  normalPrice: number;

  @Transform(multipartInteger)
  @IsInt()
  @Min(1)
  @Max(1000000)
  discountPrice: number;

  @Transform(multipartInteger)
  @IsInt()
  @Min(1)
  @Max(1000)
  totalStock: number;

  @IsISO8601({ strict: true })
  pickupStart: string;

  @IsISO8601({ strict: true })
  pickupEnd: string;

  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value,
  )
  @IsBoolean()
  @Equals(true, { message: 'Konfirmasi kelayakan makanan wajib dicentang' })
  foodSafe: boolean;
}

export class UpdateOfferDto extends PartialType(
  OmitType(CreateOfferDto, ['photoUrl']),
  {
    skipNullProperties: false,
  },
) {
  @ValidateIf((_offer, value: unknown) => value !== undefined)
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  removePhoto?: boolean;
}
