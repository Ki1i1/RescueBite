import { ExecutionContext, HttpException } from '@nestjs/common';
import { AttemptLimitGuard } from './attempt-limit.guard';
describe('Attempt limit', () => {
  const context = (ip: string) =>
    ({
      switchToHttp: () => ({
        getRequest: () => ({ ip, path: '/api/auth/login' }),
      }),
    }) as ExecutionContext;
  it('rejects attempt 21, separates clients, and allows a new window', () => {
    const time = jest.spyOn(Date, 'now').mockReturnValue(1000);
    try {
      const guard = new AttemptLimitGuard();
      for (let i = 0; i < 20; i++)
        expect(guard.canActivate(context('a'))).toBe(true);
      expect(() => guard.canActivate(context('a'))).toThrow(HttpException);
      expect(guard.canActivate(context('b'))).toBe(true);
      time.mockReturnValue(61000);
      expect(guard.canActivate(context('a'))).toBe(true);
    } finally {
      time.mockRestore();
    }
  });
});
