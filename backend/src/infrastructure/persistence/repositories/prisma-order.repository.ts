import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import {
  MIDTRANS_CHECKOUT_WINDOW_MS,
  MIDTRANS_MIN_CHECKOUT_MS,
  type GetSandboxPaymentStatus,
  type SandboxPaymentLink,
  type SandboxPaymentRequest,
} from '../../../application/ports/midtrans-sandbox.port';
import type {
  CreateOrderInput,
  OrderRepository,
  OrderReceipt,
  PaymentAttachment,
  StudentOrder,
} from '../../../application/ports/order.repository';
import { PrismaService } from '../prisma/prisma.service';

const details = {
  foodOffer: { select: { name: true } },
  merchant: { select: { name: true, locationName: true, status: true } },
  payment: true,
} as const;
type OrderRow = Prisma.OrderGetPayload<{ include: typeof details }>;
const SNAP_STATUS_GRACE_MS = 60_000;
const PAYMENT_CHECK_BATCH_SIZE = 8;
const STATUS_CHECK_INTERVAL_MS = 8_000;

@Injectable()
export class PrismaOrderRepository implements OrderRepository {
  constructor(private readonly prisma: PrismaService) {}

  private checkoutDeadline(order: OrderRow): Date | null {
    const payment = order.payment;
    if (payment?.gateway !== 'midtrans' || !payment.snapUrl) return null;
    // Older rows recorded when the link was attached but not its exact deadline.
    return (
      payment.checkoutExpiresAt ??
      new Date(
        Math.min(
          payment.updatedAt.getTime() + MIDTRANS_CHECKOUT_WINDOW_MS,
          order.pickupEnd.getTime(),
        ),
      )
    );
  }

  private unopenedDeadline(order: OrderRow) {
    return Math.min(
      order.createdAt.getTime() + MIDTRANS_CHECKOUT_WINDOW_MS,
      order.pickupEnd.getTime() - MIDTRANS_MIN_CHECKOUT_MS,
    );
  }

  private view(order: OrderRow): StudentOrder {
    const paymentExpiresAt = this.checkoutDeadline(order);
    const canOpenPayment =
      order.payment?.gateway === 'midtrans' &&
      order.status === 'PENDING_PAYMENT' &&
      order.merchant.status === 'ACTIVE' &&
      (paymentExpiresAt?.getTime() ?? this.unopenedDeadline(order)) >
        Date.now();
    return {
      id: order.id,
      offerId: order.foodOfferId,
      productName: order.productName ?? order.foodOffer.name,
      merchantName: order.merchant.name,
      locationName: order.merchant.locationName,
      quantity: order.quantity,
      totalPrice: order.totalPrice,
      status: order.status,
      pickupStart: order.pickupStart,
      pickupEnd: order.pickupEnd,
      pickupCode: ['PAID', 'COMPLETED'].includes(order.status)
        ? order.pickupCode
        : null,
      paymentGateway: order.payment?.gateway ?? null,
      paymentUrl: canOpenPayment ? order.payment?.snapUrl || null : null,
      paymentExpiresAt,
      canOpenPayment,
      canCancel:
        order.status === 'PENDING_PAYMENT' &&
        !(order.payment?.gateway === 'midtrans' && order.payment.snapUrl),
      createdAt: order.createdAt,
    };
  }

  private receipt(order: {
    id: string;
    status: string;
    totalPrice: number;
    pickupEnd: Date;
    payment: { snapUrl: string | null } | null;
  }): OrderReceipt {
    return {
      orderId: order.id,
      status: order.status,
      totalPrice: order.totalPrice,
      pickupEnd: order.pickupEnd,
      paymentUrl:
        order.status === 'PENDING_PAYMENT'
          ? (order.payment?.snapUrl ?? '')
          : '',
    };
  }

  async findRequest(
    studentId: string,
    key: string,
    offerId: string,
    quantity: number,
  ): Promise<OrderReceipt | null> {
    const order = await this.prisma.order.findUnique({
      where: { studentId_requestKey: { studentId, requestKey: key } },
      include: { payment: true },
    });
    if (!order) return null;
    if (order.foodOfferId !== offerId || order.quantity !== quantity)
      throw new ConflictException(
        'Permintaan yang sama tidak boleh mengganti makanan atau jumlah.',
      );
    return this.receipt(order);
  }

  async createOrder(
    input: CreateOrderInput,
    payment: PaymentAttachment,
  ): Promise<OrderReceipt> {
    return this.prisma.$transaction(async (tx) => {
      if (input.requestKey) {
        // A retry shares a transaction lock, including concurrent retries.
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${input.studentId}), hashtext(${input.requestKey}))::text`;
        const old = await tx.order.findUnique({
          where: {
            studentId_requestKey: {
              studentId: input.studentId,
              requestKey: input.requestKey,
            },
          },
          include: { payment: true },
        });
        if (old) {
          if (
            old.foodOfferId !== input.offerId ||
            old.quantity !== input.quantity
          )
            throw new ConflictException(
              'Permintaan yang sama tidak boleh mengganti makanan atau jumlah.',
            );
          return this.receipt(old);
        }
      }
      await tx.$queryRaw`SELECT id FROM "Merchant" WHERE id = ${input.merchantId} FOR UPDATE`;
      const reserved = await tx.foodOffer.updateMany({
        where: {
          id: input.offerId,
          merchantId: input.merchantId,
          name: input.productName,
          discountPrice: input.unitPrice,
          status: 'ACTIVE',
          availableStock: { gte: input.quantity },
          pickupStart: input.pickupStart,
          pickupEnd: { equals: input.pickupEnd, gt: new Date() },
          merchant: { status: 'ACTIVE' },
        },
        data: { availableStock: { decrement: input.quantity } },
      });
      if (!reserved.count) {
        const offer = await tx.foodOffer.findUnique({
          where: { id: input.offerId },
          include: { merchant: true },
        });
        if (
          !offer ||
          offer.status !== 'ACTIVE' ||
          offer.merchant.status !== 'ACTIVE' ||
          offer.pickupEnd <= new Date()
        )
          throw new BadRequestException(
            'Penawaran tidak tersedia atau jadwal sudah berakhir',
          );
        if (offer.availableStock >= input.quantity) {
          throw new ConflictException(
            'Penawaran baru saja berubah. Perbarui katalog dan coba lagi.',
          );
        }
        throw new ConflictException('Stok tidak mencukupi. Perbarui katalog.');
      }
      const order = await tx.order.create({
        include: { payment: true },
        data: {
          requestKey: input.requestKey,
          productName: input.productName,
          unitPrice: input.unitPrice,
          id: input.id,
          studentId: input.studentId,
          foodOfferId: input.offerId,
          merchantId: input.merchantId,
          quantity: input.quantity,
          totalPrice: input.totalPrice,
          status: 'PENDING_PAYMENT',
          pickupCode: input.pickupCode,
          qrPayload: input.qrPayload,
          pickupStart: input.pickupStart,
          pickupEnd: input.pickupEnd,
          payment: {
            create: {
              gateway: payment.gateway,
              midtransOrderId: payment.gatewayOrderId || null,
              snapUrl: payment.paymentUrl || null,
              grossAmount: payment.grossAmount,
              transactionStatus: 'pending',
            },
          },
        },
      });
      return this.receipt(order);
    });
  }

  async getStudentOrders(studentId: string) {
    const rows = await this.prisma.order.findMany({
      where: { studentId },
      include: details,
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return rows.map((row) => this.view(row));
  }

  async reconcileMidtransPayments(
    getStatus: GetSandboxPaymentStatus,
    { studentId, after }: { studentId?: string; after?: string },
  ) {
    const now = new Date();
    const openedBefore = new Date(now.getTime() - MIDTRANS_CHECKOUT_WINDOW_MS);
    const latestPickup = new Date(now.getTime() + MIDTRANS_MIN_CHECKOUT_MS);
    const pollBefore = new Date(now.getTime() - STATUS_CHECK_INTERVAL_MS);
    const due = await this.prisma.order.findMany({
      select: { id: true, studentId: true },
      where: {
        id: after ? { gt: after } : undefined,
        studentId,
        status: 'PENDING_PAYMENT',
        payment: { gateway: 'midtrans' },
        OR: [
          {
            payment: {
              snapUrl: { not: null },
              midtransOrderId: { not: null },
              OR: [
                { lastStatusCheckAt: null },
                { lastStatusCheckAt: { lte: pollBefore } },
              ],
            },
          },
          {
            payment: { snapUrl: null, midtransOrderId: null },
            OR: [
              { createdAt: { lte: openedBefore } },
              { pickupEnd: { lte: latestPickup } },
            ],
          },
        ],
      },
      orderBy: { id: 'asc' },
      take: PAYMENT_CHECK_BATCH_SIZE,
    });
    // A provider outage must not hide the student's orders or release their stock.
    await Promise.allSettled(
      due.map((order) =>
        this.syncMidtransPayment(order.studentId, order.id, getStatus, true),
      ),
    );
    return due.length === PAYMENT_CHECK_BATCH_SIZE ? due.at(-1)?.id : undefined;
  }

  private async lockStudentOrder(
    tx: Prisma.TransactionClient,
    studentId: string,
    orderId: string,
  ) {
    const rows = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "Order" WHERE id = ${orderId} AND "studentId" = ${studentId} FOR UPDATE`;
    if (!rows.length) throw new NotFoundException('Pesanan tidak ditemukan');
    return tx.order.findUniqueOrThrow({
      where: { id: orderId },
      include: details,
    });
  }

  async openMidtransPayment(
    studentId: string,
    orderId: string,
    createLink: (request: SandboxPaymentRequest) => Promise<SandboxPaymentLink>,
    getStatus: GetSandboxPaymentStatus,
    returnOrigin?: string,
  ) {
    return this.prisma.$transaction(
      async (tx) => {
        const order = await this.lockStudentOrder(tx, studentId, orderId);
        if (order.payment?.gateway !== 'midtrans') {
          throw new BadRequestException(
            'Pesanan ini bukan pembayaran Midtrans.',
          );
        }
        if (order.status === 'EXPIRED') return this.view(order);
        if (order.status !== 'PENDING_PAYMENT') {
          throw new ConflictException('Pesanan ini tidak dapat dibayar.');
        }
        const deadline = this.checkoutDeadline(order)?.getTime();
        if ((deadline ?? this.unopenedDeadline(order)) <= Date.now()) {
          try {
            return await this.syncLockedMidtransPayment(tx, order, getStatus);
          } catch (error) {
            if (
              error instanceof BadGatewayException ||
              error instanceof ServiceUnavailableException
            )
              return this.view(order);
            throw error;
          }
        }
        if (order.merchant.status !== 'ACTIVE') {
          throw new ConflictException('Pesanan ini tidak dapat dibayar.');
        }
        if (order.payment.snapUrl) return this.view(order);

        // Only the successful, stored link is returned. A request that times out can
        // safely get a new provider ID because its uncommitted link was never exposed.
        const gatewayOrderId = `RB-${randomUUID()}`;
        const created = await createLink({
          localOrderId: order.id,
          gatewayOrderId,
          totalPrice: order.totalPrice,
          productName: order.productName ?? order.foodOffer.name,
          quantity: order.quantity,
          pickupEnd: order.pickupEnd,
          returnOrigin,
        });
        const payment = await tx.payment.update({
          where: { orderId },
          data: {
            midtransOrderId: gatewayOrderId,
            snapToken: created.snapToken,
            snapUrl: created.paymentUrl,
            checkoutExpiresAt: created.expiresAt,
          },
        });
        return this.view({ ...order, payment });
      },
      { timeout: 15_000 },
    );
  }

  async syncMidtransPayment(
    studentId: string,
    orderId: string,
    getStatus: GetSandboxPaymentStatus,
    automatic = false,
  ) {
    return this.prisma.$transaction(
      async (tx) => {
        const order = await this.lockStudentOrder(tx, studentId, orderId);
        if (order.payment?.gateway !== 'midtrans') {
          throw new BadRequestException(
            'Pesanan ini bukan pembayaran Midtrans.',
          );
        }
        if (
          automatic &&
          order.status === 'PENDING_PAYMENT' &&
          order.payment.midtransOrderId
        ) {
          const now = new Date();
          const lastCheck = order.payment.lastStatusCheckAt;
          if (
            lastCheck &&
            now.getTime() - lastCheck.getTime() < STATUS_CHECK_INTERVAL_MS
          ) {
            return this.view(order);
          }
          await tx.payment.update({
            where: { orderId },
            data: {
              lastStatusCheckAt: now,
              updatedAt: order.payment.updatedAt,
            },
          });
          try {
            return await this.syncLockedMidtransPayment(tx, order, getStatus);
          } catch (error) {
            if (
              error instanceof BadGatewayException ||
              error instanceof ServiceUnavailableException
            ) {
              return this.view(order);
            }
            throw error;
          }
        }
        return this.syncLockedMidtransPayment(tx, order, getStatus);
      },
      { timeout: 15_000 },
    );
  }

  private async syncLockedMidtransPayment(
    tx: Prisma.TransactionClient,
    order: OrderRow,
    getStatus: GetSandboxPaymentStatus,
  ) {
    if (order.status !== 'PENDING_PAYMENT') return this.view(order);

    const providerId = order.payment?.midtransOrderId;
    const deadline = this.checkoutDeadline(order);
    const verified = providerId
      ? await getStatus(providerId, order.totalPrice)
      : null;
    const now = new Date();
    const abandoned = providerId
      ? deadline &&
        now.getTime() >= deadline.getTime() + SNAP_STATUS_GRACE_MS &&
        (!verified || ['deny', 'failure'].includes(verified.transactionStatus))
      : !order.payment?.snapUrl &&
        now.getTime() >= this.unopenedDeadline(order);
    // A valid pending payment can still settle, for example while the issuer
    // handles a card challenge. An expired Snap page alone is not a final status.
    const outcome = abandoned ? 'expired' : verified?.outcome;
    if (!outcome || outcome === 'pending') return this.view(order);

    const status = {
      paid: 'PAID',
      expired: 'EXPIRED',
      cancelled: 'CANCELLED',
    } as const;
    const updated = await tx.order.update({
      where: { id: order.id },
      data: { status: status[outcome] },
      include: details,
    });
    const payment = await tx.payment.update({
      where: { orderId: order.id },
      data: {
        transactionStatus: abandoned ? 'expire' : verified?.transactionStatus,
        midtransTransactionId: verified?.transactionId,
        paymentType: verified?.paymentType,
        paidAt: outcome === 'paid' ? now : undefined,
        expiredAt: outcome === 'expired' ? now : undefined,
      },
    });
    if (outcome !== 'paid') {
      await tx.foodOffer.update({
        where: { id: order.foodOfferId },
        data: { availableStock: { increment: order.quantity } },
      });
    }
    return this.view({ ...updated, payment });
  }

  async payMock(studentId: string, orderId: string) {
    return this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { id: orderId, studentId },
        include: details,
      });
      if (!order) throw new NotFoundException('Pesanan tidak ditemukan');
      await tx.$queryRaw`SELECT id FROM "Merchant" WHERE id = ${order.merchantId} FOR UPDATE`;
      if (order.payment?.gateway !== 'mock')
        throw new BadRequestException('Pesanan ini bukan pembayaran simulasi');
      if (['PAID', 'COMPLETED'].includes(order.status)) return this.view(order);
      if (order.status !== 'PENDING_PAYMENT')
        throw new ConflictException('Pesanan tidak dapat dibayar');
      if (order.pickupEnd <= new Date() || order.merchant.status !== 'ACTIVE')
        throw new BadRequestException(
          'Waktu ambil berakhir atau kantin tidak aktif. Batalkan pesanan untuk mengembalikan stok.',
        );
      const paid = await tx.order.updateMany({
        where: {
          id: orderId,
          studentId,
          status: 'PENDING_PAYMENT',
          pickupEnd: { gt: new Date() },
          merchant: { status: 'ACTIVE' },
        },
        data: { status: 'PAID' },
      });
      if (!paid.count)
        throw new ConflictException(
          'Status pesanan berubah. Perbarui daftar pesanan.',
        );
      await tx.payment.update({
        where: { orderId },
        data: {
          transactionStatus: 'settlement',
          paymentType: 'mock',
          paidAt: new Date(),
        },
      });
      return this.view(
        await tx.order.findUniqueOrThrow({
          where: { id: orderId },
          include: details,
        }),
      );
    });
  }

  async cancel(studentId: string, orderId: string) {
    return this.prisma.$transaction(async (tx) => {
      const order = await this.lockStudentOrder(tx, studentId, orderId);
      if (order.status === 'CANCELLED') return this.view(order);
      if (order.status !== 'PENDING_PAYMENT')
        throw new ConflictException(
          'Hanya pesanan belum dibayar yang dapat dibatalkan',
        );
      if (order.payment?.gateway === 'midtrans' && order.payment.snapUrl) {
        throw new ConflictException(
          'Pembayaran Midtrans sudah dibuka. Periksa status pembayaran sebelum membatalkan.',
        );
      }
      const changed = await tx.order.updateMany({
        where: { id: orderId, studentId, status: 'PENDING_PAYMENT' },
        data: { status: 'CANCELLED' },
      });
      if (!changed.count)
        throw new ConflictException(
          'Status pesanan berubah. Perbarui daftar pesanan.',
        );
      await tx.foodOffer.update({
        where: { id: order.foodOfferId },
        data: { availableStock: { increment: order.quantity } },
      });
      await tx.payment.updateMany({
        where: { orderId },
        data: { transactionStatus: 'cancel' },
      });
      return this.view(
        await tx.order.findUniqueOrThrow({
          where: { id: orderId },
          include: details,
        }),
      );
    });
  }

  async redeem(sellerId: string, orderId: string, pickupCode: string) {
    return this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { id: orderId, merchant: { ownerId: sellerId } },
      });
      if (!order)
        throw new NotFoundException('Pesanan tidak ditemukan di kantin Anda');
      if (order.pickupCode !== pickupCode)
        throw new BadRequestException('Kode pengambilan tidak cocok');
      if (order.status === 'COMPLETED')
        return { id: order.id, status: order.status };
      if (order.status !== 'PAID')
        throw new ConflictException(
          'Pesanan belum dibayar atau tidak dapat diambil',
        );
      await tx.$queryRaw`SELECT id FROM "Merchant" WHERE id = ${order.merchantId} FOR UPDATE`;
      const time = new Date();
      if (order.pickupStart > time || order.pickupEnd <= time)
        throw new BadRequestException('Pesanan di luar jadwal pengambilan');
      const changed = await tx.order.updateMany({
        where: {
          id: orderId,
          status: 'PAID',
          merchant: { ownerId: sellerId, status: 'ACTIVE' },
          pickupStart: { lte: time },
          pickupEnd: { gt: time },
        },
        data: { status: 'COMPLETED' },
      });
      if (!changed.count)
        throw new ConflictException(
          'Status pesanan berubah atau kantin tidak aktif',
        );
      await tx.redemption.create({
        data: {
          orderId,
          merchantId: order.merchantId,
          redeemedBy: sellerId,
          method: 'MANUAL_CODE',
        },
      });
      return { id: order.id, status: 'COMPLETED' };
    });
  }
}
