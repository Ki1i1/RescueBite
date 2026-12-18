import { Inject, Injectable } from '@nestjs/common';
import { OFFER_REPOSITORY } from '../ports/offer.repository';
import type {
  OfferRepository,
  SellerDashboardData,
} from '../ports/offer.repository';

@Injectable()
export class GetSellerDashboardUseCase {
  constructor(
    @Inject(OFFER_REPOSITORY)
    private readonly offerRepository: OfferRepository,
  ) {}

  async execute(sellerId: string): Promise<SellerDashboardData> {
    return this.offerRepository.getSellerDashboard(sellerId);
  }
}
