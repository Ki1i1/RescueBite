import { ConflictException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type {
  NewStudent,
  ProfileChanges,
  UserRepository,
} from '../../../application/ports/user.repository';
import type { UserModel, UserRole } from '../../../domain/models/user.model';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class PrismaUserRepository implements UserRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByEmail(email: string): Promise<UserModel | null> {
    const exact = await this.prisma.user.findUnique({ where: { email } });
    // Preserve access to legacy exact addresses and reject ambiguous case variants.
    const matches = exact
      ? [exact]
      : await this.prisma.user.findMany({
          where: { email: { equals: email, mode: 'insensitive' } },
          take: 2,
        });
    return matches.length === 1 ? matches[0] : null;
  }

  findAccount(id: string, role: UserRole): Promise<UserModel | null> {
    return this.prisma.user.findUnique({ where: { id, role } });
  }

  async createStudent(account: NewStudent): Promise<UserModel> {
    await this.ensureEmailAvailable(account.email);
    return this.prisma.user
      .create({ data: { ...account, role: 'STUDENT' } })
      .catch(this.handleWriteError);
  }

  async updateProfile(
    id: string,
    role: UserRole,
    version: number,
    changes: ProfileChanges,
  ): Promise<UserModel> {
    if (changes.email) await this.ensureEmailAvailable(changes.email, id);
    return this.prisma.user
      .update({
        where: { id, role, credentialVersion: version },
        data: {
          ...changes,
          credentialVersion:
            changes.email || changes.passwordHash
              ? { increment: 1 }
              : undefined,
        },
      })
      .catch(this.handleWriteError);
  }

  private async ensureEmailAvailable(email: string, exceptId?: string) {
    const duplicate = await this.prisma.user.findFirst({
      where: {
        email: { equals: email, mode: 'insensitive' },
        id: exceptId ? { not: exceptId } : undefined,
      },
      select: { id: true },
    });
    if (duplicate) throw new ConflictException('Email ini sudah digunakan.');
  }

  private handleWriteError(error: unknown): never {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002')
        throw new ConflictException('Email ini sudah digunakan.');
      if (error.code === 'P2025')
        throw new ConflictException(
          'Profil sudah berubah. Muat ulang sebelum menyimpan.',
        );
    }
    throw error;
  }
}
