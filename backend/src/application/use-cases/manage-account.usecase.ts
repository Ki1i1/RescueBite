import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import bcrypt from 'bcryptjs';
import { publicUser, type UserRole } from '../../domain/models/user.model';
import type {
  RegisterStudentDto,
  UpdateProfileDto,
} from '../dtos/student-account.dto';
import {
  TOKEN_SERVICE,
  issueUserSession,
  type TokenService,
} from '../ports/token.service';
import { USER_REPOSITORY, type UserRepository } from '../ports/user.repository';

@Injectable()
export class ManageAccountUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
    @Inject(TOKEN_SERVICE) private readonly tokens: TokenService,
  ) {}

  private hashNewPassword(password: string) {
    if (bcrypt.truncates(password)) {
      throw new BadRequestException('Kata sandi maksimal 72 byte.');
    }
    return bcrypt.hash(password, 12);
  }

  async register(dto: RegisterStudentDto) {
    const user = await this.users.createStudent({
      email: dto.email,
      displayName: dto.displayName,
      passwordHash: await this.hashNewPassword(dto.password),
    });
    return issueUserSession(user, this.tokens);
  }

  private async findAccount(id: string, role: UserRole) {
    const user = await this.users.findAccount(id, role);
    if (!user) throw new NotFoundException('Profil akun tidak ditemukan.');
    return user;
  }

  async profile(id: string, role: UserRole) {
    return publicUser(await this.findAccount(id, role));
  }

  async updateProfile(
    id: string,
    role: UserRole,
    credentialVersion: number,
    dto: UpdateProfileDto,
  ) {
    const user = await this.findAccount(id, role);
    if (credentialVersion !== user.credentialVersion) {
      throw new ConflictException(
        'Profil sudah berubah. Muat ulang sebelum menyimpan.',
      );
    }

    const email =
      dto.email === user.email.toLowerCase() ? undefined : dto.email;
    if (email || dto.newPassword) {
      if (!dto.currentPassword) {
        throw new BadRequestException(
          'Masukkan kata sandi saat ini untuk mengubah email atau kata sandi.',
        );
      }
      if (!(await bcrypt.compare(dto.currentPassword, user.passwordHash))) {
        throw new ForbiddenException('Kata sandi saat ini salah.');
      }
    }
    if (
      dto.newPassword &&
      role !== 'STUDENT' &&
      Array.from(dto.newPassword).length < 12
    ) {
      throw new BadRequestException('Kata sandi baru minimal 12 karakter.');
    }

    const updated = await this.users.updateProfile(
      id,
      role,
      credentialVersion,
      {
        displayName: dto.displayName,
        email,
        passwordHash: dto.newPassword
          ? await this.hashNewPassword(dto.newPassword)
          : undefined,
      },
    );
    return issueUserSession(updated, this.tokens);
  }
}
