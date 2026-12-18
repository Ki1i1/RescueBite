import {
  Controller,
  Get,
  Header,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  StreamableFile,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { GetMobileOffersUseCase } from '../../../application/use-cases/get-mobile-offers.usecase';

@ApiTags('Mobile BFF')
@Controller('mobile')
export class MobileOffersController {
  constructor(private readonly getMobileOffers: GetMobileOffersUseCase) {}

  @Get('offers')
  @ApiOperation({
    summary: 'Daftar penawaran RINGKAS untuk mobile mahasiswa',
    description:
      'BFF mobile hanya mengembalikan field yang dibutuhkan card mobile: foto, nama, tenant, lokasi, harga, stok, batas ambil.',
  })
  async getOffers() {
    const offers = await this.getMobileOffers.execute();

    return offers.map((offer) => ({
      id: offer.id,
      name: offer.name,
      merchantName: offer.merchant.name,
      description: offer.description,
      locationName: offer.merchant.locationName,
      photoUrl: offer.photoUrl,
      normalPrice: offer.normalPrice,
      discountPrice: offer.discountPrice,
      availableStock: offer.availableStock,
      pickupStart: offer.pickupStart,
      pickupEnd: offer.pickupEnd,
    }));
  }

  @Get('photos/:id')
  @Header('X-Content-Type-Options', 'nosniff')
  @ApiOperation({ summary: 'Foto penawaran yang diunggah penjual' })
  async getPhoto(@Param('id', ParseUUIDPipe) id: string) {
    const photo = await this.getMobileOffers.getPhoto(id);
    if (!photo) throw new NotFoundException('Foto penawaran tidak ditemukan');
    return new StreamableFile(photo.bytes, {
      type: photo.contentType,
      length: photo.bytes.byteLength,
    });
  }
}
