import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/persistence/prisma/prisma.service';

// This test creates only unique test records; never run against a production DB.
describe('RescueBite API (PostgreSQL + HTTP)', () => {
  let app: INestApplication;
  let db: PrismaService;
  let sellerToken: string,
    studentToken: string,
    inactiveToken: string,
    orphanToken: string;
  let sellerId: string, merchantId: string, otherMerchantId: string;
  const userIds: string[] = [];
  const merchantIds: string[] = [];
  const offerIds: string[] = [];
  const suffix = randomUUID();
  const payload = () => ({
    name: '  Nasi ayam uji  ',
    description: '  Surplus nasi dan ayam untuk pengujian  ',
    normalPrice: 15000,
    discountPrice: 8000,
    totalStock: 5,
    pickupStart: new Date(Date.now() - 60000).toISOString(),
    pickupEnd: new Date(Date.now() + 3600000).toISOString(),
    foodSafe: true,
  });
  const tinyPng = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGMwSpkGAAH4AS3k7SvZAAAAAElFTkSuQmCC',
    'base64',
  );
  const multipartOffer = (photo: Buffer) => {
    const submission = request(app.getHttpServer()).post('/api/seller/offers');
    for (const [name, value] of Object.entries(payload())) {
      submission.field(name, String(value));
    }
    return submission.attach('photo', photo, {
      filename: 'makanan.png',
      contentType: 'image/png',
    });
  };

  beforeAll(async () => {
    if (!process.env.TEST_DATABASE_URL)
      throw new Error(
        'Set TEST_DATABASE_URL ke database PostgreSQL khusus pengujian',
      );
    process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
    process.env.JWT_SECRET = 'step-one-test-secret-only';
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true }),
    );
    await app.init();
    db = app.get(PrismaService);
    const jwt = app.get(JwtService);
    const passwordHash = await bcrypt.hash('test-password', 4);
    for (const [name, role, status] of [
      ['seller', 'SELLER', 'ACTIVE'],
      ['other', 'SELLER', 'ACTIVE'],
      ['inactive', 'SELLER', 'INACTIVE'],
      ['orphan', 'SELLER', null],
      ['student', 'STUDENT', null],
    ] as const) {
      const user = await db.user.create({
        data: { email: `${name}-${suffix}@example.test`, passwordHash, role },
      });
      userIds.push(user.id);
      if (status) {
        const merchant = await db.merchant.create({
          data: {
            ownerId: user.id,
            name: `Kantin ${name}`,
            locationName: 'Kampus uji',
            status,
          },
        });
        merchantIds.push(merchant.id);
        if (name === 'seller') {
          merchantId = merchant.id;
          sellerId = user.id;
        }
        if (name === 'other') otherMerchantId = merchant.id;
      }
      const token = jwt.sign({ sub: user.id, email: user.email, role });
      if (name === 'seller') sellerToken = token;
      if (name === 'student') studentToken = token;
      if (name === 'inactive') inactiveToken = token;
      if (name === 'orphan') orphanToken = token;
    }
  }, 30000);

  it('logs in, publishes under the seller own merchant and appears in the student catalog', async () => {
    const user = await db.user.findUniqueOrThrow({ where: { id: sellerId } });
    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: user.email, password: 'test-password' })
      .expect(201);
    const res = await request(app.getHttpServer())
      .post('/api/seller/offers')
      .auth(login.body.accessToken, { type: 'bearer' })
      .send({ ...payload(), merchantId: otherMerchantId })
      .expect(201);
    offerIds.push(res.body.id);
    expect(res.body.merchant.id).toBe(merchantId);
    expect(res.body.availableStock).toBe(5);
    expect(res.body.status).toBe('ACTIVE');
    expect(res.body.name).toBe('Nasi ayam uji');
    const stored = await db.foodOffer.findUniqueOrThrow({
      where: { id: res.body.id },
    });
    expect(stored.merchantId).toBe(merchantId);
    const catalog = await request(app.getHttpServer())
      .get('/api/mobile/offers')
      .expect(200);
    expect(
      catalog.body.some((offer: { id: string }) => offer.id === stored.id),
    ).toBe(true);
    const dashboard = await request(app.getHttpServer())
      .get('/api/seller/dashboard')
      .auth(sellerToken, { type: 'bearer' })
      .expect(200);
    expect(
      dashboard.body.products.some(
        (offer: { id: string }) => offer.id === stored.id,
      ),
    ).toBe(true);
  });

  it('publishes a multipart offer and serves its uploaded photo to students', async () => {
    const { body: offer } = await multipartOffer(tinyPng)
      .auth(sellerToken, { type: 'bearer' })
      .expect(201);

    expect(offer).toMatchObject({
      name: 'Nasi ayam uji',
      normalPrice: 15000,
      discountPrice: 8000,
      availableStock: 5,
      photoUrl: `/api/mobile/photos/${offer.id}`,
    });
    const catalog = await request(app.getHttpServer())
      .get('/api/mobile/offers')
      .expect(200);
    expect(catalog.body).toContainEqual(
      expect.objectContaining({ id: offer.id, photoUrl: offer.photoUrl }),
    );

    const image = await request(app.getHttpServer())
      .get(offer.photoUrl)
      .expect('Content-Type', /^image\/png(?:;|$)/)
      .expect(200);
    expect(image.body).toEqual(tinyPng);
  });

  it('rejects non-image contents even when the filename and MIME type claim PNG', async () => {
    await multipartOffer(
      Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),
    )
      .auth(sellerToken, { type: 'bearer' })
      .expect(400);
  });

  it('rejects a photo larger than 5 MiB', async () => {
    const tooLarge = Buffer.alloc(5 * 1024 * 1024 + 1);
    tinyPng.copy(tooLarge);
    await multipartOffer(tooLarge)
      .auth(sellerToken, { type: 'bearer' })
      .expect(413);
  });

  it('rejects anonymous multipart uploads', () =>
    multipartOffer(tinyPng).expect(401));

  it('requires login', () =>
    request(app.getHttpServer())
      .post('/api/seller/offers')
      .send(payload())
      .expect(401));
  it('rejects a student account', () =>
    request(app.getHttpServer())
      .post('/api/seller/offers')
      .auth(studentToken, { type: 'bearer' })
      .send(payload())
      .expect(403));
  it('rejects an inactive merchant', () =>
    request(app.getHttpServer())
      .post('/api/seller/offers')
      .auth(inactiveToken, { type: 'bearer' })
      .send(payload())
      .expect(403));
  it('rejects a seller without a merchant', () =>
    request(app.getHttpServer())
      .post('/api/seller/offers')
      .auth(orphanToken, { type: 'bearer' })
      .send(payload())
      .expect(404));
  it.each([
    ['non-discounted price', { discountPrice: 15000 }],
    ['negative stock', { totalStock: -1 }],
    ['fractional stock', { totalStock: 1.5 }],
    ['blank name', { name: '   ' }],
    ['missing confirmation', { foodSafe: false }],
    ['insecure photo URL', { photoUrl: 'http://example.com/food.jpg' }],
    [
      'expired pickup',
      {
        pickupStart: '2020-01-01T00:00:00Z',
        pickupEnd: '2020-01-01T01:00:00Z',
      },
    ],
  ])('rejects %s', (_label, change) =>
    request(app.getHttpServer())
      .post('/api/seller/offers')
      .auth(sellerToken, { type: 'bearer' })
      .send({ ...payload(), ...change })
      .expect(400),
  );

  it('revokes a logged-out token while preserving a different session', async () => {
    const user = await db.user.findUniqueOrThrow({ where: { id: sellerId } });
    const one = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: user.email, password: 'test-password' })
      .expect(201);
    const two = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: user.email, password: 'test-password' })
      .expect(201);
    expect(one.body.accessToken).not.toBe(two.body.accessToken);
    await request(app.getHttpServer())
      .post('/api/auth/logout')
      .auth(one.body.accessToken, { type: 'bearer' })
      .expect(201);
    await request(app.getHttpServer())
      .get('/api/seller/dashboard')
      .auth(one.body.accessToken, { type: 'bearer' })
      .expect(401);
    await request(app.getHttpServer())
      .get('/api/seller/dashboard')
      .auth(two.body.accessToken, { type: 'bearer' })
      .expect(200);
  });

  describe('Student registration and profile', () => {
    const initialPassword = 'password-mahasiswa-awal';
    const newPassword = 'password-mahasiswa-baru';
    const register = async (email: string, fields = {}) => {
      const result = await request(app.getHttpServer())
        .post('/api/auth/register')
        .send({
          displayName: '  Mahasiswa Uji  ',
          email,
          password: initialPassword,
          ...fields,
        });
      if (result.status === 201 && typeof result.body.user?.id === 'string') {
        userIds.push(result.body.user.id);
      }
      return result;
    };
    const profile = (token: string) =>
      request(app.getHttpServer())
        .get('/api/mobile/profile')
        .auth(token, { type: 'bearer' });
    const update = (token: string) =>
      request(app.getHttpServer())
        .patch('/api/mobile/profile')
        .auth(token, { type: 'bearer' });
    const login = (email: string, password: string) =>
      request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email, password });

    it('registers a student with normalized fields and rejects a duplicate email', async () => {
      const email = `register-${suffix}@example.test`;
      const response = await register(` ${email.toUpperCase()} `, {
        role: 'ADMIN',
      });
      expect(response.status).toBe(201);
      const { accessToken, user } = response.body;
      expect(accessToken).toEqual(expect.any(String));
      expect(user).toEqual({
        id: expect.any(String),
        email,
        role: 'STUDENT',
        displayName: 'Mahasiswa Uji',
      });
      const account = await db.user.findUniqueOrThrow({
        where: { id: user.id },
      });
      expect(account.role).toBe('STUDENT');
      expect(account.passwordHash).not.toBe(initialPassword);
      expect(await bcrypt.compare(initialPassword, account.passwordHash)).toBe(
        true,
      );
      expect((await profile(accessToken).expect(200)).body).toEqual(user);
      expect((await register(email.toUpperCase())).status).toBe(409);
    });

    it('rejects short passwords during registration and restricts profiles to authenticated students', async () => {
      const response = await register(`weak-${suffix}@example.test`, {
        password: 'short',
      });
      expect(response.status).toBe(400);
      await request(app.getHttpServer()).get('/api/mobile/profile').expect(401);
      await profile(sellerToken).expect(403);
      await update(sellerToken).send({ displayName: 'Nama baru' }).expect(403);
    });

    it('saves a legacy student display name without requiring a password', async () => {
      const original = await profile(studentToken).expect(200);
      expect(original.body.displayName).toBeNull();
      const response = await update(studentToken)
        .send({ displayName: '  Nama Baru  ', role: 'ADMIN', id: sellerId })
        .expect(200);
      expect(response.body.user).toEqual({
        ...original.body,
        displayName: 'Nama Baru',
      });
      const saved = await profile(response.body.accessToken).expect(200);
      expect(saved.body).toEqual(response.body.user);
    });

    it('protects credential changes and keeps the refreshed student session active', async () => {
      const email = `before-${suffix}@example.test`;
      const nextEmail = `after-${suffix}@example.test`;
      const registration = await register(email);
      expect(registration.status).toBe(201);
      const { accessToken, user } = registration.body;
      const anotherSession = await login(email, initialPassword).expect(201);
      const changes = { email: ` ${nextEmail.toUpperCase()} `, newPassword };
      for (const body of [
        changes,
        { ...changes, currentPassword: 'kata-sandi-salah' },
      ]) {
        const rejected = await update(accessToken).send(body);
        expect([400, 403]).toContain(rejected.status);
      }
      await update(accessToken)
        .send({
          ...changes,
          email: `seller-${suffix}@example.test`,
          currentPassword: initialPassword,
        })
        .expect(409);
      expect((await profile(accessToken).expect(200)).body).toEqual(user);
      const updated = await update(accessToken)
        .send({ ...changes, currentPassword: initialPassword })
        .expect(200);
      const expected = { ...user, email: nextEmail };
      expect(updated.body.user).toEqual(expected);
      expect(
        (await profile(updated.body.accessToken).expect(200)).body,
      ).toEqual(expected);
      await profile(accessToken).expect(401);
      await profile(anotherSession.body.accessToken).expect(401);
      await login(email, initialPassword).expect(401);
      await login(nextEmail, initialPassword).expect(401);
      const freshLogin = await login(nextEmail, newPassword).expect(201);
      expect(
        (await profile(freshLogin.body.accessToken).expect(200)).body,
      ).toEqual(expected);
    });
  });

  describe('Account profiles', () => {
    const readProfile = (token: string) =>
      request(app.getHttpServer())
        .get('/api/auth/profile')
        .auth(token, { type: 'bearer' });
    const updateProfile = (token: string) =>
      request(app.getHttpServer())
        .patch('/api/auth/profile')
        .auth(token, { type: 'bearer' });

    it('requires authentication on both profile routes', async () => {
      await request(app.getHttpServer()).get('/api/auth/profile').expect(401);
      await request(app.getHttpServer())
        .patch('/api/auth/profile')
        .send({ displayName: 'Tanpa sesi' })
        .expect(401);
    });

    it.each(['SELLER', 'ADMIN', 'STUDENT'] as const)(
      'lets %s update only their own profile and renew their session',
      async (role) => {
        const password = 'password-profil-awal';
        const email = `profile-${role.toLowerCase()}-${suffix}@example.test`;
        const account = await db.user.create({
          data: { email, role, passwordHash: await bcrypt.hash(password, 4) },
        });
        userIds.push(account.id);

        const token = app.get(JwtService).sign({
          sub: account.id,
          email,
          role,
        });
        const before = { id: account.id, email, role, displayName: null };
        expect((await readProfile(token).expect(200)).body).toEqual(before);

        const named = await updateProfile(token)
          .send({
            displayName: '  Pemilik Akun  ',
            id: sellerId,
            role: 'ADMIN',
          })
          .expect(200);
        const expected = { ...before, displayName: 'Pemilik Akun' };
        expect(named.body.user).toEqual(expected);
        expect((await readProfile(token).expect(200)).body).toEqual(expected);

        const nextEmail = `updated-${email}`;
        const nextPassword = 'password-profil-baru';
        const credentials = { email: nextEmail, newPassword: nextPassword };
        await updateProfile(token).send(credentials).expect(400);
        await updateProfile(token)
          .send({ ...credentials, currentPassword: 'password-salah' })
          .expect(403);
        if (role !== 'STUDENT') {
          await updateProfile(token)
            .send({ newPassword: 'terlalu9', currentPassword: password })
            .expect(400);
        }
        const updated = await updateProfile(token)
          .send({ ...credentials, currentPassword: password })
          .expect(200);
        const profile = { ...expected, email: nextEmail };
        expect(updated.body.user).toEqual(profile);
        expect(
          (await readProfile(updated.body.accessToken).expect(200)).body,
        ).toEqual(profile);
        await readProfile(token).expect(401);
        await readProfile(named.body.accessToken).expect(401);

        const fresh = await request(app.getHttpServer())
          .post('/api/auth/login')
          .send({ email: nextEmail, password: nextPassword })
          .expect(201);
        expect(fresh.body.user).toEqual(profile);
      },
    );
  });

  afterAll(async () => {
    if (db) {
      await db.foodOffer.deleteMany({
        where: { merchantId: { in: merchantIds } },
      });
      await db.merchant.deleteMany({ where: { id: { in: merchantIds } } });
      await db.user.deleteMany({ where: { id: { in: userIds } } });
      await db.$disconnect();
    }
    if (app) await app.close();
  });
});
