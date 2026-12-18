import { BadRequestException } from '@nestjs/common';
import { CreateOfferUseCase } from './create-offer.usecase';
import type { OfferRepository } from '../ports/offer.repository';

describe('CreateOfferUseCase', () => {
  const createOfferForSeller = jest.fn();
  const repository: OfferRepository = {
    createOfferForSeller,
    updateOfferForSeller: jest.fn(),
    archiveOfferForSeller: jest.fn(),
    getActiveOffers: jest.fn(),
    getOfferById: jest.fn(),
    getOfferPhoto: jest.fn(),
    getSellerDashboard: jest.fn(),
  };
  const useCase = new CreateOfferUseCase(repository);
  const valid = () => ({
    name: 'Nasi ayam',
    description: 'Nasi dan ayam surplus kantin',
    normalPrice: 15000,
    discountPrice: 8000,
    totalStock: 5,
    pickupStart: new Date(Date.now() + 60000).toISOString(),
    pickupEnd: new Date(Date.now() + 3600000).toISOString(),
    foodSafe: true,
  });

  beforeEach(() => {
    createOfferForSeller.mockReset();
  });

  it('uses the authenticated seller and converts the pickup dates', async () => {
    createOfferForSeller.mockResolvedValue({ id: 'new-offer' });
    const dto = valid();
    await expect(useCase.execute('seller-one', dto)).resolves.toEqual({
      id: 'new-offer',
    });
    expect(createOfferForSeller).toHaveBeenCalledWith('seller-one', {
      name: dto.name,
      description: dto.description,
      photoUrl: null,
      normalPrice: 15000,
      discountPrice: 8000,
      totalStock: 5,
      pickupStart: new Date(dto.pickupStart),
      pickupEnd: new Date(dto.pickupEnd),
    });
  });

  it.each([15000, 16000])(
    'rejects a discount price of %i against normal price 15000',
    async (price) => {
      await expect(
        useCase.execute('seller-one', { ...valid(), discountPrice: price }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(createOfferForSeller).not.toHaveBeenCalled();
    },
  );

  it('requires the seller confirmation', async () => {
    await expect(
      useCase.execute('seller-one', { ...valid(), foodSafe: false }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(createOfferForSeller).not.toHaveBeenCalled();
  });

  it('rejects an inverted pickup window', async () => {
    const dto = valid();
    await expect(
      useCase.execute('seller-one', {
        ...dto,
        pickupStart: dto.pickupEnd,
        pickupEnd: dto.pickupStart,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(createOfferForSeller).not.toHaveBeenCalled();
  });

  it('rejects an expired window', async () => {
    await expect(
      useCase.execute('seller-one', {
        ...valid(),
        pickupStart: new Date(Date.now() - 120000).toISOString(),
        pickupEnd: new Date(Date.now() - 60000).toISOString(),
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(createOfferForSeller).not.toHaveBeenCalled();
  });
});
