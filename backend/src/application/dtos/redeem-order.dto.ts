import { Transform } from 'class-transformer';
import { IsString, Matches } from 'class-validator';

export class RedeemOrderDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @Matches(/^RB-[A-F0-9]{6,12}$/)
  pickupCode: string;
}
