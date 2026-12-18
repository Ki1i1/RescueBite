import { BadRequestException } from '@nestjs/common';

export function validateOfferPrices(
  normalPrice: number,
  discountPrice: number,
) {
  if (discountPrice >= normalPrice) {
    throw new BadRequestException(
      'Harga diskon harus lebih rendah dari harga normal',
    );
  }
}

export function validatePickupWindow(start: Date, end: Date) {
  if (
    !Number.isFinite(start.getTime()) ||
    !Number.isFinite(end.getTime()) ||
    start >= end
  ) {
    throw new BadRequestException(
      'Waktu selesai harus setelah waktu mulai pengambilan',
    );
  }
  if (end <= new Date()) {
    throw new BadRequestException(
      'Batas pengambilan harus berada di masa depan',
    );
  }
}
