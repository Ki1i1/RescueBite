import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type {
  AdminAccount,
  AdminRepository,
  CreateAdminAccount,
} from '../../../application/ports/admin.repository';
import { PrismaService } from '../prisma/prisma.service';

const accountFields = {
  id: true,
  email: true,
  role: true,
  createdAt: true,
  merchant: {
    select: { id: true, name: true, locationName: true, status: true },
  },
} as const satisfies Prisma.UserSelect;

type AccountRow = Prisma.UserGetPayload<{ select: typeof accountFields }>;

function toAdminAccount(account: AccountRow): AdminAccount {
  const { role } = account;
  if (role === 'STUDENT')
    throw new Error('Student account in managed account result');
  return { ...account, role };
}

const duplicateEmail = () =>
  new ConflictException('Email ini sudah digunakan.');
@Injectable()
export class PrismaAdminRepository implements AdminRepository {
  constructor(private readonly prisma: PrismaService) {}
  async listAccounts(): Promise<AdminAccount[]> {
    const accounts = await this.prisma.user.findMany({
      where: { role: { in: ['ADMIN', 'SELLER'] } },
      select: accountFields,
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    });
    return accounts.map(toAdminAccount);
  }

  async createAccount(account: CreateAdminAccount): Promise<AdminAccount> {
    const { email, passwordHash, role } = account;
    const existing = await this.prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
      select: { id: true },
    });
    if (existing) throw duplicateEmail();

    try {
      const created = await this.prisma.user.create({
        data: {
          email,
          role,
          passwordHash,
          ...(account.role === 'SELLER'
            ? {
                merchant: {
                  create: {
                    name: account.merchantName,
                    locationName: account.locationName,
                    status: 'ACTIVE',
                  },
                },
              }
            : {}),
        },
        select: accountFields,
      });
      return toAdminAccount(created);
    } catch (error) {
      // Normalized writes share the database's email constraint even if the requests race.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002' &&
        Array.isArray(error.meta?.target) &&
        error.meta.target.includes('email')
      ) {
        throw duplicateEmail();
      }
      throw error;
    }
  }

  async getDashboard() {
    const [
      activeMerchants,
      studentCount,
      pendingOrders,
      completed,
      merchants,
      orders,
    ] = await this.prisma.$transaction([
      this.prisma.merchant.count({ where: { status: 'ACTIVE' } }),
      this.prisma.user.count({ where: { role: 'STUDENT' } }),
      this.prisma.order.count({ where: { status: 'PENDING_PAYMENT' } }),
      this.prisma.order.aggregate({
        where: { status: 'COMPLETED' },
        _sum: { quantity: true, totalPrice: true },
      }),
      this.prisma.merchant.findMany({
        include: {
          owner: { select: { email: true } },
          _count: { select: { offers: true, orders: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      this.prisma.order.findMany({
        include: {
          student: { select: { email: true } },
          foodOffer: { select: { name: true } },
          merchant: { select: { name: true, locationName: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    ]);
    return {
      summary: {
        activeMerchants,
        studentCount,
        pendingOrders,
        mealsRescued: completed._sum.quantity ?? 0,
        completedValue: completed._sum.totalPrice ?? 0,
      },
      merchants: merchants.map((row) => ({
        id: row.id,
        name: row.name,
        locationName: row.locationName,
        status: row.status,
        ownerEmail: row.owner.email,
        offerCount: row._count.offers,
        orderCount: row._count.orders,
      })),
      orders: orders.map((row) => ({
        id: row.id,
        studentEmail: row.student.email,
        productName: row.productName ?? row.foodOffer.name,
        merchantName: row.merchant.name,
        quantity: row.quantity,
        totalPrice: row.totalPrice,
        status: row.status,
        pickupStart: row.pickupStart,
        pickupEnd: row.pickupEnd,
        locationName: row.merchant.locationName,
        createdAt: row.createdAt,
      })),
    };
  }
  async setMerchantStatus(id: string, status: 'ACTIVE' | 'INACTIVE') {
    const changed = await this.prisma.merchant.updateMany({
      where: { id },
      data: { status },
    });
    if (!changed.count) throw new NotFoundException('Kantin tidak ditemukan');
    return this.prisma.merchant.findUniqueOrThrow({
      where: { id },
      select: { id: true, name: true, status: true },
    });
  }
}
