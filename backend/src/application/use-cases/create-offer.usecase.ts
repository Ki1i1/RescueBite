import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import type { CreateOfferDto } from '../dtos/create-offer.dto';
import { OFFER_REPOSITORY } from '../ports/offer.repository';
import type { OfferPhoto, OfferRepository } from '../ports/offer.repository';
import { validateOfferPrices, validatePickupWindow } from './offer-terms';

@Injectable()
export class CreateOfferUseCase {
  constructor(
    @Inject(OFFER_REPOSITORY) private readonly offers: OfferRepository,
  ) {}

  async execute(sellerId: string, dto: CreateOfferDto, photo?: OfferPhoto) {
    if (!dto.foodSafe) {
      throw new BadRequestException(
        'Konfirmasi kelayakan makanan wajib dicentang',
      );
    }
    validateOfferPrices(dto.normalPrice, dto.discountPrice);
    const pickupStart = new Date(dto.pickupStart);
    const pickupEnd = new Date(dto.pickupEnd);
    validatePickupWindow(pickupStart, pickupEnd);

    return this.offers.createOfferForSeller(sellerId, {
      name: dto.name,
      description: dto.description,
      photoUrl: dto.photoUrl ?? null,
      ...(photo && { photo }),
      normalPrice: dto.normalPrice,
      discountPrice: dto.discountPrice,
      totalStock: dto.totalStock,
      pickupStart,
      pickupEnd,
    });
  }
}
