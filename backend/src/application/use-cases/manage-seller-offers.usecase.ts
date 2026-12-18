import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import type { UpdateOfferDto } from '../dtos/create-offer.dto';
import {
  OFFER_REPOSITORY,
  type OfferPhoto,
  type OfferRepository,
} from '../ports/offer.repository';

@Injectable()
export class ManageSellerOffersUseCase {
  constructor(
    @Inject(OFFER_REPOSITORY) private readonly offers: OfferRepository,
  ) {}

  update(
    sellerId: string,
    id: string,
    dto: UpdateOfferDto,
    photo?: OfferPhoto,
  ) {
    if (photo && dto.removePhoto) {
      throw new BadRequestException(
        'Pilih salah satu, ganti foto atau hapus foto.',
      );
    }

    return this.offers.updateOfferForSeller(sellerId, id, {
      name: dto.name,
      description: dto.description,
      normalPrice: dto.normalPrice,
      discountPrice: dto.discountPrice,
      totalStock: dto.totalStock,
      pickupStart: dto.pickupStart ? new Date(dto.pickupStart) : undefined,
      pickupEnd: dto.pickupEnd ? new Date(dto.pickupEnd) : undefined,
      foodSafe: dto.foodSafe,
      removePhoto: dto.removePhoto,
      photo,
    });
  }

  archive(sellerId: string, id: string) {
    return this.offers.archiveOfferForSeller(sellerId, id);
  }
}
