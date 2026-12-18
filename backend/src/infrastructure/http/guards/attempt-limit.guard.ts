import {
  CanActivate,
  ExecutionContext,
  HttpException,
  Injectable,
} from '@nestjs/common';
@Injectable()
export class AttemptLimitGuard implements CanActivate {
  private readonly attempts = new Map<
    string,
    { count: number; until: number }
  >();
  canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest();
    const now = Date.now();
    for (const [key, item] of this.attempts)
      if (item.until <= now) this.attempts.delete(key);
    const key = `${req.ip}:${req.user?.sub ?? 'guest'}:${req.path}`;
    const entry = this.attempts.get(key) ?? { count: 0, until: now + 60000 };
    if (
      entry.count >= 20 ||
      (!this.attempts.has(key) && this.attempts.size >= 10000)
    ) {
      throw new HttpException(
        'Terlalu banyak percobaan. Tunggu satu menit lalu coba lagi.',
        429,
      );
    }
    entry.count++;
    this.attempts.set(key, entry);
    return true;
  }
}
