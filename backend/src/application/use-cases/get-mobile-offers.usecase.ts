import { Inject, Injectable } from '@nestjs/common';
import type { OfferModel } from '../../domain/models/offer.model';
import { OFFER_REPOSITORY } from '../ports/offer.repository';
import type { OfferRepository } from '../ports/offer.repository';

@Injectable()
export class GetMobileOffersUseCase {
  constructor(
    @Inject(OFFER_REPOSITORY)
    private readonly offerRepository: OfferRepository,
  ) {}

  async execute(): Promise<OfferModel[]> {
    return this.offerRepository.getActiveOffers();
  }

  getPhoto(id: string) {
    return this.offerRepository.getOfferPhoto(id);
  }
}
