import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import {
  OfferRepository,
  SellerDashboardData,
} from '../../../application/ports/offer.repository';
import { OfferModel } from '../../../domain/models/offer.model';
import { OrderModel } from '../../../domain/models/order.model';
import { PrismaService } from '../prisma/prisma.service';
import type {
  CreateOfferInput,
  UpdateOfferInput,
} from '../../../application/ports/offer.repository';
import {
  validateOfferPrices,
  validatePickupWindow,
} from '../../../application/use-cases/offer-terms';

type OfferRow = {
  id: string;
  name: string;
  description: string | null;
  photoUrl: string | null;
  normalPrice: number;
  discountPrice: number;
  totalStock: number;
  availableStock: number;
  pickupStart: Date;
  pickupEnd: Date;
  status: OfferModel['status'];
  merchant: {
    id: string;
    name: string;
    locationName: string;
    status: 'ACTIVE' | 'INACTIVE';
  };
};

@Injectable()
export class PrismaOfferRepository implements OfferRepository {
  constructor(private readonly prisma: PrismaService) {}

  private async lockSellerMerchant(
    tx: Prisma.TransactionClient,
    sellerId: string,
  ) {
    // Keep offer edits and order reservations serialized for the same merchant.
    await tx.$queryRaw`SELECT id FROM "Merchant" WHERE "ownerId" = ${sellerId} FOR UPDATE`;
    const merchant = await tx.merchant.findUnique({
      where: { ownerId: sellerId },
    });
    if (!merchant)
      throw new NotFoundException('Kantin penjual belum terdaftar');
    return merchant;
  }

  private async lockSellerOffer(
    tx: Prisma.TransactionClient,
    sellerId: string,
    id: string,
  ) {
    const merchant = await this.lockSellerMerchant(tx, sellerId);
    // An order that is cancelled or expires may release stock without a merchant lock.
    const rows = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "FoodOffer" WHERE id = ${id} AND "merchantId" = ${merchant.id} FOR UPDATE`;
    if (!rows.length)
      throw new NotFoundException('Penawaran tidak ditemukan di kantin Anda.');
    return tx.foodOffer.findUniqueOrThrow({
      where: { id },
      include: { merchant: true },
    });
  }

  async createOfferForSeller(
    sellerId: string,
    input: CreateOfferInput,
  ): Promise<OfferModel> {
    return this.prisma.$transaction(async (tx) => {
      const merchant = await this.lockSellerMerchant(tx, sellerId);
      if (merchant.status !== 'ACTIVE')
        throw new ForbiddenException('Kantin sedang dinonaktifkan');
      const { photo, ...fields } = input;
      const id = randomUUID();
      const offer = await tx.foodOffer.create({
        data: {
          ...fields,
          id,
          ...(photo && {
            photoUrl: `/api/mobile/photos/${id}`,
            photo: { create: photo },
          }),
          foodSafeConfirmedAt: new Date(),
          merchantId: merchant.id,
          availableStock: input.totalStock,
          status: 'ACTIVE',
        },
        include: { merchant: true },
      });
      return this.mapOffer(offer);
    });
  }

  async updateOfferForSeller(
    sellerId: string,
    id: string,
    changes: UpdateOfferInput,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const offer = await this.lockSellerOffer(tx, sellerId, id);
      if (offer.status === 'ARCHIVED')
        throw new NotFoundException('Penawaran sudah dihapus.');
      if (offer.merchant.status !== 'ACTIVE')
        throw new ForbiddenException('Kantin sedang dinonaktifkan');

      const { photo, removePhoto, foodSafe, totalStock, ...fields } = changes;
      if (
        fields.normalPrice !== undefined ||
        fields.discountPrice !== undefined
      ) {
        validateOfferPrices(
          fields.normalPrice ?? offer.normalPrice,
          fields.discountPrice ?? offer.discountPrice,
        );
      }
      if (fields.pickupStart || fields.pickupEnd) {
        validatePickupWindow(
          fields.pickupStart ?? offer.pickupStart,
          fields.pickupEnd ?? offer.pickupEnd,
        );
      }

      const reservedStock = Math.max(
        0,
        offer.totalStock - offer.availableStock,
      );
      const availableStock =
        totalStock === undefined ? undefined : totalStock - reservedStock;
      if (availableStock !== undefined && availableStock < 0) {
        throw new ConflictException(
          `Stok total minimal ${reservedStock} porsi karena sudah dipesan atau terjual.`,
        );
      }

      const hasStock = (availableStock ?? offer.availableStock) > 0;
      const pickupStillOpen =
        (fields.pickupEnd ?? offer.pickupEnd) > new Date();
      const republished =
        pickupStillOpen &&
        ((offer.status === 'EXPIRED' && fields.pickupEnd !== undefined) ||
          (offer.status === 'SOLD_OUT' && hasStock));
      if (removePhoto)
        await tx.foodOfferPhoto.deleteMany({ where: { foodOfferId: id } });
      const updated = await tx.foodOffer.update({
        where: { id },
        data: {
          ...fields,
          totalStock,
          availableStock,
          status: republished ? 'ACTIVE' : undefined,
          foodSafeConfirmedAt: foodSafe ? new Date() : undefined,
          photoUrl: photo
            ? `/api/mobile/photos/${id}`
            : removePhoto
              ? null
              : undefined,
          ...(photo && { photo: { upsert: { create: photo, update: photo } } }),
        },
        include: { merchant: true },
      });
      return this.mapOffer(updated);
    });
  }

  async archiveOfferForSeller(sellerId: string, id: string) {
    return this.prisma.$transaction(async (tx) => {
      const offer = await this.lockSellerOffer(tx, sellerId, id);
      if (offer.status !== 'ARCHIVED') {
        await tx.foodOffer.update({
          where: { id },
          data: { status: 'ARCHIVED' },
        });
      }
      return { id, status: 'ARCHIVED' as const };
    });
  }

  getOfferPhoto(id: string) {
    return this.prisma.foodOfferPhoto.findUnique({
      where: {
        foodOfferId: id,
        foodOffer: { status: 'ACTIVE', merchant: { status: 'ACTIVE' } },
      },
      select: { contentType: true, bytes: true },
    });
  }

  private mapOffer(row: OfferRow): OfferModel {
    return {
      id: row.id,
      name: row.name,
      description: row.description,
      photoUrl: row.photoUrl,
      normalPrice: row.normalPrice,
      discountPrice: row.discountPrice,
      totalStock: row.totalStock,
      availableStock: row.availableStock,
      pickupStart: row.pickupStart,
      pickupEnd: row.pickupEnd,
      status: row.status,
      merchant: {
        id: row.merchant.id,
        name: row.merchant.name,
        locationName: row.merchant.locationName,
        status: row.merchant.status,
      },
    };
  }

  async getActiveOffers(): Promise<OfferModel[]> {
    const rows = await this.prisma.foodOffer.findMany({
      where: {
        status: 'ACTIVE',
        availableStock: { gt: 0 },
        pickupEnd: { gt: new Date() },
        merchant: { status: 'ACTIVE' },
      },
      include: { merchant: true },
      orderBy: { pickupEnd: 'asc' },
    });

    return rows.map((row) => this.mapOffer(row));
  }

  async getOfferById(id: string): Promise<OfferModel | null> {
    const row = await this.prisma.foodOffer.findUnique({
      where: { id },
      include: { merchant: true },
    });

    if (!row) return null;

    return this.mapOffer(row);
  }

  async getSellerDashboard(sellerId: string): Promise<SellerDashboardData> {
    const merchant = await this.prisma.merchant.findFirst({
      where: { ownerId: sellerId },
    });

    if (!merchant) {
      throw new NotFoundException('Merchant tidak ditemukan');
    }

    // WIB has a fixed UTC+7 offset, independent of the server timezone.
    const offset = 7 * 60 * 60 * 1000;
    const startOfDay = new Date(
      Math.floor((Date.now() + offset) / 86400000) * 86400000 - offset,
    );

    const activeProducts = await this.prisma.foodOffer.count({
      where: {
        merchantId: merchant.id,
        status: 'ACTIVE',
        availableStock: { gt: 0 },
        pickupEnd: { gt: new Date() },
      },
    });

    const incomingOrders = await this.prisma.order.count({
      where: { merchantId: merchant.id, status: 'PAID' },
    });

    const completedToday = await this.prisma.order.findMany({
      where: {
        merchantId: merchant.id,
        status: 'COMPLETED',
        redemption: { redeemedAt: { gte: startOfDay } },
      },
    });

    const soldToday = completedToday.reduce(
      (total, order) => total + order.quantity,
      0,
    );

    const revenueToday = completedToday.reduce(
      (total, order) => total + order.totalPrice,
      0,
    );

    const products = await this.prisma.foodOffer.findMany({
      where: { merchantId: merchant.id, status: { not: 'ARCHIVED' } },
      include: { merchant: true },
      orderBy: { createdAt: 'desc' },
    });

    const orders = await this.prisma.order.findMany({
      where: { merchantId: merchant.id },
      include: {
        student: { select: { email: true } },
        foodOffer: { select: { name: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });

    return {
      merchant: {
        id: merchant.id,
        name: merchant.name,
        locationName: merchant.locationName,
        status: merchant.status,
      },
      summary: {
        activeProducts,
        incomingOrders,
        soldToday,
        revenueToday,
        foodRescuedToday: soldToday,
      },
      products: products.map((row) => this.mapOffer(row)),
      orders: orders.map<OrderModel>((order) => ({
        id: order.id,
        studentEmail: order.student.email,
        productName: order.productName ?? order.foodOffer.name,
        quantity: order.quantity,
        totalPrice: order.totalPrice,
        status: order.status,
        pickupStart: order.pickupStart,
        pickupEnd: order.pickupEnd,
        createdAt: order.createdAt,
      })),
    };
  }
}
