import {
  Body,
  Controller,
  Delete,
  FileTypeValidator,
  Param,
  ParseFilePipe,
  ParseUUIDPipe,
  Patch,
  PayloadTooLargeException,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  CreateOfferDto,
  UpdateOfferDto,
} from '../../../application/dtos/create-offer.dto';
import { CreateOfferUseCase } from '../../../application/use-cases/create-offer.usecase';
import { ManageSellerOffersUseCase } from '../../../application/use-cases/manage-seller-offers.usecase';
import { Roles } from '../decorators/roles.decorator';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import type { AuthenticatedRequest } from '../types';

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const offerPhotoUpload = FileInterceptor('photo', {
  limits: {
    files: 1,
    fileSize: MAX_PHOTO_BYTES + 1,
    fields: 10,
    fieldSize: 8_192,
  },
});
const offerPhotoValidation = new ParseFilePipe({
  fileIsRequired: false,
  validators: [
    new FileTypeValidator({
      fileType: /^image\/(jpeg|png|webp)$/,
      overrideMimeType: true,
      errorMessage: 'Pilih gambar JPG, PNG, atau WebP yang valid.',
    }),
  ],
});

type OfferPhotoFile = { buffer: Buffer<ArrayBuffer>; mimetype: string };

function uploadPhoto(file?: OfferPhotoFile) {
  if (!file) return undefined;
  if (file.buffer.byteLength > MAX_PHOTO_BYTES) {
    throw new PayloadTooLargeException('Ukuran foto maksimal 5 MB.');
  }
  return { contentType: file.mimetype, bytes: file.buffer };
}

@ApiTags('Seller BFF')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('SELLER')
@Controller('seller/offers')
export class SellerOffersController {
  constructor(
    private readonly createOffer: CreateOfferUseCase,
    private readonly manageOffers: ManageSellerOffersUseCase,
  ) {}

  @Post()
  @UseInterceptors(offerPhotoUpload)
  @ApiConsumes('application/json', 'multipart/form-data')
  @ApiOperation({ summary: 'Penjual menambahkan penawaran makanan surplus' })
  create(
    @Req() req: AuthenticatedRequest,
    @Body() dto: CreateOfferDto,
    @UploadedFile(offerPhotoValidation) file?: OfferPhotoFile,
  ) {
    return this.createOffer.execute(req.user.sub, dto, uploadPhoto(file));
  }

  @Patch(':id')
  @UseInterceptors(offerPhotoUpload)
  @ApiConsumes('application/json', 'multipart/form-data')
  @ApiOperation({ summary: 'Penjual memperbarui penawaran miliknya' })
  update(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateOfferDto,
    @UploadedFile(offerPhotoValidation) file?: OfferPhotoFile,
  ) {
    return this.manageOffers.update(req.user.sub, id, dto, uploadPhoto(file));
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Hapus penawaran dari katalog dan pertahankan riwayat pesanan',
  })
  delete(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.manageOffers.archive(req.user.sub, id);
  }
}
