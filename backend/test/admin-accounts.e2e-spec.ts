import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/persistence/prisma/prisma.service';

describe('Admin provisions staff accounts (PostgreSQL + HTTP)', () => {
  const suffix = `-${randomUUID()}@example.test`;
  const credentials = { password: 'PorsiSurplus-2026!' };
  const tokens: Record<string, string> = {};
  let app: INestApplication;
  let db: PrismaService;

  const http = () => request(app.getHttpServer());
  const accountsPath = '/api/admin/accounts';
  const create = (token = tokens.ADMIN) =>
    http().post(accountsPath).auth(token, { type: 'bearer' });
  const login = (email: string) =>
    http()
      .post('/api/auth/login')
      .send({ email, ...credentials });

  beforeAll(async () => {
    const database = process.env.TEST_DATABASE_URL;
    if (!database || !new URL(database).pathname.includes('_test_')) {
      throw new Error('Set TEST_DATABASE_URL ke database pengujian khusus.');
    }
    process.env.DATABASE_URL = database;
    process.env.JWT_SECRET = 'admin-accounts-integration-test-secret';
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
    for (const role of ['ADMIN', 'SELLER', 'STUDENT'] as const) {
      const account = await db.user.create({
        data: {
          email: `${role}${suffix}`,
          role,
          passwordHash: 'not-a-login-hash',
        },
      });
      tokens[role] = jwt.sign({ sub: account.id, email: account.email, role });
    }
  }, 30_000);

  it('protects both endpoints even when another role submits valid account data', async () => {
    const body = { email: `forbidden${suffix}`, role: 'ADMIN', ...credentials };
    await http().get(accountsPath).expect(401);
    await http().post(accountsPath).send(body).expect(401);
    for (const role of ['SELLER', 'STUDENT']) {
      await http()
        .get(accountsPath)
        .auth(tokens[role], { type: 'bearer' })
        .expect(403);
      await create(tokens[role]).send(body).expect(403);
    }
    expect(await db.user.count({ where: { email: body.email } })).toBe(0);
  });

  it('creates an account and its active kantin together, hashes the password, and enables seller sign-in', async () => {
    const email = `penjual-baru${suffix}`;
    const res = await create()
      .send({
        role: 'SELLER',
        email: `  ${email.toUpperCase()}  `,
        merchantName: '  Kantin Akun Baru ',
        locationName: ' Gedung C, lantai dua ',
        ...credentials,
      })
      .expect(201);
    expect(res.body).toEqual({
      id: expect.any(String),
      email,
      role: 'SELLER',
      createdAt: expect.any(String),
      merchant: {
        id: expect.any(String),
        name: 'Kantin Akun Baru',
        locationName: 'Gedung C, lantai dua',
        status: 'ACTIVE',
      },
    });
    const saved = await db.user.findUniqueOrThrow({
      where: { email },
      include: { merchant: true },
    });
    expect(saved.merchant?.ownerId).toBe(saved.id);
    expect(saved.passwordHash).not.toBe(credentials.password);
    expect(await bcrypt.compare(credentials.password, saved.passwordHash)).toBe(
      true,
    );
    const session = await login(` ${email.toUpperCase()} `).expect(201);
    const seller = await http()
      .get('/api/seller/dashboard')
      .auth(session.body.accessToken, { type: 'bearer' })
      .expect(200);
    expect(seller.body.merchant.id).toBe(res.body.merchant.id);
    await http()
      .get(accountsPath)
      .auth(session.body.accessToken, { type: 'bearer' })
      .expect(403);
  }, 15_000);

  it('creates a second admin without a merchant and lists only staff accounts with safe fields', async () => {
    const email = `admin-baru${suffix}`;
    const created = await create()
      .send({ email, role: 'ADMIN', ...credentials })
      .expect(201);
    expect(created.body).toEqual({
      id: expect.any(String),
      email,
      role: 'ADMIN',
      createdAt: expect.any(String),
      merchant: null,
    });
    const session = await login(email).expect(201);
    const listed = await http()
      .get(accountsPath)
      .auth(session.body.accessToken, { type: 'bearer' })
      .expect(200);
    expect(listed.body).toContainEqual(created.body);
    expect(
      listed.body.map((account: { role: string }) => account.role),
    ).not.toContain('STUDENT');
    expect(JSON.stringify(listed.body)).not.toMatch(/"password(?:Hash)?"/);
  }, 15_000);

  it('rejects invalid roles, missing seller details, email, and bcrypt-truncated passwords', async () => {
    const email = `invalid${suffix}`;
    for (const invalid of [
      { role: 'STUDENT' },
      { role: 'SELLER', merchantName: 'Test kantin' },
      { role: 'ADMIN', email: 'bukan-email' },
      { role: 'ADMIN', password: 'pendek' },
      { role: 'ADMIN', password: '🍱'.repeat(19) },
    ]) {
      await create()
        .send({ email, ...credentials, ...invalid })
        .expect(400);
    }
    expect(await db.user.count({ where: { email } })).toBe(0);
  });

  it('rejects an existing email with another case, including existing student emails', async () => {
    await create()
      .send({ email: `student${suffix}`, role: 'ADMIN', ...credentials })
      .expect(409);
  });

  it('commits at most one of two concurrent requests for the same normalized email', async () => {
    const email = `serentak${suffix}`;
    const results = await Promise.all([
      create().send({ email, role: 'ADMIN', ...credentials }),
      create().send({
        email: email.toUpperCase(),
        role: 'SELLER',
        merchantName: 'Kantin serentak',
        locationName: 'Lokasi serentak',
        ...credentials,
      }),
    ]);
    expect(results.map((result) => result.status).sort()).toEqual([201, 409]);
    const saved = await db.user.findMany({
      where: { email },
      include: { merchant: true },
    });
    expect(saved).toHaveLength(1);
    expect(Boolean(saved[0].merchant)).toBe(saved[0].role === 'SELLER');
  }, 20_000);

  afterAll(async () => {
    try {
      if (db) {
        const matches = { email: { endsWith: suffix } };
        await db.merchant.deleteMany({ where: { owner: matches } });
        await db.user.deleteMany({ where: matches });
      }
    } finally {
      if (app) await app.close();
      if (db) await db.$disconnect();
    }
  });
});
