import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';

export class CreateOrderDto {
  @IsOptional()
  @IsUUID()
  requestKey?: string;

  @IsUUID()
  offerId: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  quantity: number;
}
