import { createHash } from 'node:crypto';
import { PrismaService } from '../../persistence/prisma/prisma.service';
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { TokenPayload } from '../../../application/ports/token.service';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly db: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const header: string | undefined = request.headers.authorization;

    if (!header || !header.startsWith('Bearer ')) {
      throw new UnauthorizedException('Token tidak ditemukan');
    }

    try {
      const payload = await this.jwtService.verifyAsync<TokenPayload>(
        header.slice(7),
      );
      const [revoked, user] = await Promise.all([
        this.db.revokedToken.findUnique({
          where: {
            digest: createHash('sha256').update(header.slice(7)).digest('hex'),
          },
        }),
        this.db.user.findUnique({
          where: { id: payload.sub },
          select: { role: true, credentialVersion: true },
        }),
      ]);
      if (
        revoked ||
        !user ||
        user.role !== payload.role ||
        user.credentialVersion !== (payload.credentialVersion ?? 0)
      )
        throw new UnauthorizedException();
      request.user = payload;
      return true;
    } catch {
      throw new UnauthorizedException('Token tidak valid atau kedaluwarsa');
    }
  }
}
