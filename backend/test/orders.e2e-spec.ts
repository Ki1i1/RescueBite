import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { AppModule } from '../src/app.module';
import { MidtransExpiryService } from '../src/infrastructure/external/midtrans-expiry.service';
import { PrismaService } from '../src/infrastructure/persistence/prisma/prisma.service';

describe('Orders and admin integration (PostgreSQL + HTTP)', () => {
  let app: INestApplication, db: PrismaService, config: ConfigService;
  const users: string[] = [],
    merchants: string[] = [];
  const tokens: Record<string, string> = {};
  let merchantId: string;
  const http = () => request(app.getHttpServer());
  const bearer = (who: string) => ({ Authorization: `Bearer ${tokens[who]}` });
  const publish = async (changes = {}) => {
    const response = await http()
      .post('/api/seller/offers')
      .set(bearer('seller'))
      .send({
        name: 'Porsi integrasi',
        description: 'Data pengujian',
        normalPrice: 15000,
        discountPrice: 8000,
        totalStock: 5,
        foodSafe: true,
        pickupStart: new Date(Date.now() - 60000).toISOString(),
        pickupEnd: new Date(Date.now() + 3600000).toISOString(),
        ...changes,
      })
      .expect(201);
    return response.body.id as string;
  };
  const create = (
    offerId: string,
    quantity = 1,
    who = 'student',
    requestKey?: string,
  ) =>
    http()
      .post('/api/mobile/orders')
      .set(bearer(who))
      .send({ offerId, quantity, requestKey });
  const action = (id: string, name: string, who = 'student') =>
    http().post(`/api/mobile/orders/${id}/${name}`).set(bearer(who));

  beforeAll(async () => {
    if (!process.env.TEST_DATABASE_URL)
      throw new Error('Set TEST_DATABASE_URL ke database khusus pengujian');
    process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
    process.env.JWT_SECRET = 'integration-test-secret-only';
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    jest
      .spyOn(module.get(MidtransExpiryService), 'onApplicationBootstrap')
      .mockImplementation(() => {});
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true }),
    );
    await app.init();
    db = app.get(PrismaService);
    config = app.get(ConfigService);
    config.set('PAYMENT_PROVIDER', 'mock');
    config.set('MOCK_PAYMENTS_ENABLED', 'true');
    const jwt = app.get(JwtService);
    for (const [name, role] of [
      ['seller', 'SELLER'],
      ['otherSeller', 'SELLER'],
      ['student', 'STUDENT'],
      ['otherStudent', 'STUDENT'],
      ['admin', 'ADMIN'],
    ] as const) {
      const user = await db.user.create({
        data: {
          email: `${name}-${randomUUID()}@example.test`,
          passwordHash: 'not-a-login-hash',
          role,
        },
      });
      users.push(user.id);
      tokens[name] = jwt.sign({ sub: user.id, email: user.email, role });
      if (role === 'SELLER') {
        const merchant = await db.merchant.create({
          data: {
            ownerId: user.id,
            name: name,
            locationName: 'Kampus pengujian',
          },
        });
        merchants.push(merchant.id);
        if (name === 'seller') merchantId = merchant.id;
      }
    }
  }, 30000);

  it('reserves stock, hides pending code, pays, verifies once, and updates dashboards', async () => {
    const offerId = await publish();
    const created = await create(offerId, 2).expect(201);
    const id = created.body.orderId;
    expect(created.body.totalPrice).toBe(16000);
    expect(created.body.paymentUrl).toContain(`?order=${id}`);
    expect(
      (await db.foodOffer.findUniqueOrThrow({ where: { id: offerId } }))
        .availableStock,
    ).toBe(3);
    const pending = await http()
      .get('/api/mobile/orders')
      .set(bearer('student'))
      .expect(200);
    expect(
      pending.body.orders.find((o: { id: string }) => o.id === id).pickupCode,
    ).toBeNull();
    const paid = await action(id, 'mock-pay').expect(201);
    expect(paid.body.status).toBe('PAID');
    expect(paid.body.pickupCode).toMatch(/^RB-[A-F0-9]{12}$/);
    await action(id, 'mock-pay').expect(201);
    await action(id, 'cancel').expect(409);
    const redeem = () =>
      http().post(`/api/seller/orders/${id}/redeem`).set(bearer('seller'));
    await redeem()
      .send({
        pickupCode:
          'RB-000000' === paid.body.pickupCode ? 'RB-FFFFFF' : 'RB-000000',
      })
      .expect(400);
    await redeem().send({ pickupCode: paid.body.pickupCode }).expect(201);
    await redeem().send({ pickupCode: paid.body.pickupCode }).expect(201);
    expect(await db.redemption.count({ where: { orderId: id } })).toBe(1);
    const seller = await http()
      .get('/api/seller/dashboard')
      .set(bearer('seller'))
      .expect(200);
    expect(seller.body.summary.soldToday).toBe(2);
    expect(seller.body.summary.revenueToday).toBe(16000);
    const admin = await http()
      .get('/api/admin/dashboard')
      .set(bearer('admin'))
      .expect(200);
    expect(
      admin.body.orders.find((o: { id: string }) => o.id === id).status,
    ).toBe('COMPLETED');
    expect(admin.body.summary.mealsRescued).toBeGreaterThanOrEqual(2);
    expect(JSON.stringify(admin.body)).not.toContain('passwordHash');
  });

  it('enforces ownership and role boundaries on lists and mutations', async () => {
    const offer = await publish();
    const result = await create(offer).expect(201);
    const id = result.body.orderId;
    const other = await http()
      .get('/api/mobile/orders')
      .set(bearer('otherStudent'))
      .expect(200);
    expect(other.body.orders.some((o: { id: string }) => o.id === id)).toBe(
      false,
    );
    await action(id, 'mock-pay', 'otherStudent').expect(404);
    await action(id, 'cancel', 'otherStudent').expect(404);
    await action(id, 'mock-pay', 'seller').expect(403);
    await http()
      .post(`/api/seller/orders/${id}/redeem`)
      .set(bearer('otherSeller'))
      .send({ pickupCode: 'RB-000000' })
      .expect(404);
    await http()
      .post(`/api/seller/orders/${id}/redeem`)
      .set(bearer('student'))
      .send({ pickupCode: 'RB-000000' })
      .expect(403);
    await http().get('/api/admin/dashboard').set(bearer('seller')).expect(403);
    await http()
      .patch(`/api/admin/merchants/${merchantId}/status`)
      .set(bearer('student'))
      .send({ status: 'INACTIVE' })
      .expect(403);
    await http().get('/api/mobile/orders').expect(401);
    await action('invalid-id', 'mock-pay').expect(400);
  });

  it('returns reserved stock exactly once and refuses cancelled payment', async () => {
    const offer = await publish();
    const result = await create(offer, 2).expect(201);
    const id = result.body.orderId;
    await action(id, 'cancel').expect(201);
    await action(id, 'cancel').expect(201);
    expect(
      (await db.foodOffer.findUniqueOrThrow({ where: { id: offer } }))
        .availableStock,
    ).toBe(5);
    await action(id, 'mock-pay').expect(409);
  });

  it('prevents overselling under concurrent requests for the last portion', async () => {
    const offer = await publish({ totalStock: 1 });
    const responses = await Promise.all([
      create(offer),
      create(offer, 1, 'otherStudent'),
    ]);
    expect(responses.map((r) => r.status).sort((a, b) => a - b)).toEqual([
      201, 409,
    ]);
    expect(
      (await db.foodOffer.findUniqueOrThrow({ where: { id: offer } }))
        .availableStock,
    ).toBe(0);
    expect(await db.order.count({ where: { foodOfferId: offer } })).toBe(1);
    expect(
      await db.payment.count({ where: { order: { foodOfferId: offer } } }),
    ).toBe(1);
  });

  it('blocks inactive merchants, removes their catalog entries, and permits cancellation', async () => {
    const offer = await publish();
    const result = await create(offer).expect(201);
    const id = result.body.orderId;
    const status = (value: string) =>
      http()
        .patch(`/api/admin/merchants/${merchantId}/status`)
        .set(bearer('admin'))
        .send({ status: value });
    await status('INVALID').expect(400);
    await status('INACTIVE').expect(200);
    try {
      const catalog = await http().get('/api/mobile/offers').expect(200);
      expect(catalog.body.some((o: { id: string }) => o.id === offer)).toBe(
        false,
      );
      await create(offer).expect(400);
      await action(id, 'mock-pay').expect(400);
      await action(id, 'cancel').expect(201);
    } finally {
      await status('ACTIVE').expect(200);
    }
    await http()
      .patch(`/api/admin/merchants/${randomUUID()}/status`)
      .set(bearer('admin'))
      .send({ status: 'ACTIVE' })
      .expect(404);
  });

  it('rejects pickup outside its window and expired payment', async () => {
    const offer = await publish({
      pickupStart: new Date(Date.now() + 1800000).toISOString(),
    });
    const result = await create(offer).expect(201);
    const id = result.body.orderId;
    const paid = await action(id, 'mock-pay').expect(201);
    await http()
      .post(`/api/seller/orders/${id}/redeem`)
      .set(bearer('seller'))
      .send({ pickupCode: paid.body.pickupCode })
      .expect(400);
    const expired = await publish();
    const pending = await create(expired).expect(201);
    await db.order.update({
      where: { id: pending.body.orderId },
      data: { pickupEnd: new Date(Date.now() - 60000) },
    });
    await action(pending.body.orderId, 'mock-pay').expect(400);
    await action(pending.body.orderId, 'cancel').expect(201);
  });

  it('requires the explicit mock flag and refuses a non-mock payment', async () => {
    const offer = await publish();
    const created = await create(offer).expect(201);
    const id = created.body.orderId;
    config.set('MOCK_PAYMENTS_ENABLED', 'false');
    try {
      await create(offer).expect(403);
      await action(id, 'mock-pay').expect(403);
    } finally {
      config.set('MOCK_PAYMENTS_ENABLED', 'true');
    }
    await db.payment.update({
      where: { orderId: id },
      data: { gateway: 'midtrans' },
    });
    await action(id, 'mock-pay').expect(400);
    await create(offer, 0).expect(400);
    await create(offer, 6).expect(400);
    await create(offer, 1.5).expect(400);
  });

  it('replays concurrent checkout retries without reserving twice, even after stock is exhausted', async () => {
    const offer = await publish({ totalStock: 2 });
    const requestKey = randomUUID();
    const retry = () =>
      http()
        .post('/api/mobile/orders')
        .set(bearer('student'))
        .send({ offerId: offer, quantity: 2, requestKey });
    const results = await Promise.all([retry(), retry(), retry()]);
    expect(results.map((r) => r.status)).toEqual([201, 201, 201]);
    expect(new Set(results.map((r) => r.body.orderId)).size).toBe(1);
    expect(await db.order.count({ where: { foodOfferId: offer } })).toBe(1);
    expect(
      (await db.foodOffer.findUniqueOrThrow({ where: { id: offer } }))
        .availableStock,
    ).toBe(0);
    await retry().expect(201);
    await http()
      .post('/api/mobile/orders')
      .set(bearer('student'))
      .send({ offerId: offer, quantity: 1, requestKey })
      .expect(409);
    const paid = await action(results[0].body.orderId, 'mock-pay').expect(201);
    expect(paid.body.pickupCode).toMatch(/^RB-[A-F0-9]{12}$/);
    expect((await retry()).body.status).toBe('PAID');
  });

  it('stores the food-safety statement and immutable order name/price snapshot', async () => {
    const offer = await publish();
    const stored = await db.foodOffer.findUniqueOrThrow({
      where: { id: offer },
    });
    expect(stored.foodSafeConfirmedAt).not.toBeNull();
    const created = await create(offer, 2).expect(201);
    await db.foodOffer.update({
      where: { id: offer },
      data: { name: 'Nama berubah', discountPrice: 7000 },
    });
    const orders = await http()
      .get('/api/mobile/orders')
      .set(bearer('student'))
      .expect(200);
    const order = orders.body.orders.find(
      (o: { id: string }) => o.id === created.body.orderId,
    );
    expect(order.productName).toBe('Porsi integrasi');
    expect(order.totalPrice).toBe(16000);
  });

  it('allows only one of concurrent cancellation and payment; stock agrees with final state', async () => {
    const offer = await publish({ totalStock: 2 });
    const made = await create(offer, 2).expect(201);
    const results = await Promise.all([
      action(made.body.orderId, 'cancel'),
      action(made.body.orderId, 'mock-pay'),
    ]);
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    const order = await db.order.findUniqueOrThrow({
      where: { id: made.body.orderId },
    });
    const stock = (
      await db.foodOffer.findUniqueOrThrow({ where: { id: offer } })
    ).availableStock;
    expect(stock).toBe(order.status === 'CANCELLED' ? 2 : 0);
  });

  describe('seller offer management', () => {
    const edit = (id: string, who = 'seller') =>
      http().patch(`/api/seller/offers/${id}`).set(bearer(who));
    const archive = (id: string, who = 'seller') =>
      http().delete(`/api/seller/offers/${id}`).set(bearer(who));

    it('keeps reservations and original order details while editing the offer', async () => {
      const offer = await publish();
      const prior = (await create(offer, 2).expect(201)).body;
      await edit(offer, 'otherSeller')
        .send({ name: 'Nama yang salah' })
        .expect(404);
      await edit(offer, 'student')
        .send({ name: 'Nama yang salah' })
        .expect(403);
      await edit(offer).send({ totalStock: 1 }).expect(409);
      await edit(offer).send({ discountPrice: 16000 }).expect(400);

      const updated = await edit(offer)
        .send({
          name: 'Porsi setelah edit',
          discountPrice: 9000,
          totalStock: 6,
        })
        .expect(200);
      expect(updated.body).toMatchObject({
        id: offer,
        totalStock: 6,
        availableStock: 4,
        discountPrice: 9000,
      });
      const catalog = await http().get('/api/mobile/offers').expect(200);
      expect(catalog.body).toContainEqual(
        expect.objectContaining({
          id: offer,
          name: 'Porsi setelah edit',
          availableStock: 4,
          discountPrice: 9000,
        }),
      );
      const orders = await http()
        .get('/api/mobile/orders')
        .set(bearer('student'))
        .expect(200);
      expect(orders.body.orders).toContainEqual(
        expect.objectContaining({
          id: prior.orderId,
          productName: 'Porsi integrasi',
          totalPrice: 16000,
          pickupEnd: prior.pickupEnd,
        }),
      );
      expect((await create(offer).expect(201)).body.totalPrice).toBe(9000);
    });

    it('archives only the seller’s offer and lets existing orders continue', async () => {
      const offer = await publish();
      const prior = (await create(offer).expect(201)).body;
      await archive(offer, 'otherSeller').expect(404);
      await archive(offer, 'student').expect(403);
      await archive(offer).expect(200, { id: offer, status: 'ARCHIVED' });
      await archive(offer).expect(200);
      await edit(offer).send({ name: 'Tidak tersedia' }).expect(404);
      const catalog = await http().get('/api/mobile/offers').expect(200);
      expect(catalog.body).not.toContainEqual(
        expect.objectContaining({ id: offer }),
      );
      const dashboard = await http()
        .get('/api/seller/dashboard')
        .set(bearer('seller'))
        .expect(200);
      expect(dashboard.body.products).not.toContainEqual(
        expect.objectContaining({ id: offer }),
      );
      await create(offer).expect(400);
      expect(
        (await action(prior.orderId, 'mock-pay').expect(201)).body.status,
      ).toBe('PAID');
    });

    it('adds and removes a photo while keeping the other offer details', async () => {
      const offer = await publish();
      const photo = Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jX5sAAAAASUVORK5CYII=',
        'base64',
      );
      const photoUrl = `/api/mobile/photos/${offer}`;
      await edit(offer)
        .attach('photo', photo, {
          filename: 'offer.png',
          contentType: 'image/png',
        })
        .expect(200)
        .expect(({ body }) =>
          expect(body).toMatchObject({ photoUrl, name: 'Porsi integrasi' }),
        );
      await http()
        .get(photoUrl)
        .expect('Content-Type', /^image\/png/)
        .expect(200);
      await edit(offer)
        .send({ removePhoto: true })
        .expect(200)
        .expect(({ body }) => expect(body.photoUrl).toBeNull());
      await http().get(photoUrl).expect(404);
    });
  });

  describe('Midtrans Sandbox', () => {
    const hostedUrl =
      'https://app.sandbox.midtrans.com/snap/v4/redirection/test-link';
    const stubLink = () =>
      jest
        .spyOn(globalThis, 'fetch')
        .mockRejectedValue(new Error('Unexpected external request in tests'))
        .mockResolvedValueOnce(
          Response.json(
            { token: 'internal-test-token', redirect_url: hostedUrl },
            { status: 201 },
          ),
        );
    const providerStatus = (
      orderId: string,
      overrides: Record<string, unknown> = {},
    ) =>
      Response.json({
        status_code: '200',
        order_id: orderId,
        transaction_id: 'remote-test-id',
        currency: 'IDR',
        gross_amount: '8000.00',
        transaction_status: 'settlement',
        fraud_status: 'accept',
        payment_type: 'bank_transfer',
        ...overrides,
      });

    beforeEach(() => {
      config.set('PAYMENT_PROVIDER', 'midtrans');
      config.set(
        'MIDTRANS_SANDBOX_SERVER_KEY',
        'SB-Mid-server-test~fixture-only',
      );
    });
    afterEach(() => {
      jest.restoreAllMocks();
      config.set('PAYMENT_PROVIDER', 'mock');
      config.set('MIDTRANS_SANDBOX_SERVER_KEY', '');
    });

    it('rejects a missing or non-sandbox key before reserving stock', async () => {
      const offer = await publish();
      config.set('MIDTRANS_SANDBOX_SERVER_KEY', '');
      await create(offer).expect(503);
      config.set('MIDTRANS_SANDBOX_SERVER_KEY', 'Mid-server-test-fixture-only');
      await create(offer).expect(503);
      const stored = await db.foodOffer.findUniqueOrThrow({
        where: { id: offer },
      });
      expect(stored.availableStock).toBe(5);
      expect(await db.order.count({ where: { foodOfferId: offer } })).toBe(0);
    });

    it('opens Snap once, denies cross-account requests, and accepts only matched verified settlement', async () => {
      const offer = await publish();
      const fetched = stubLink();
      const receipt = await create(offer).expect(201);
      const id = receipt.body.orderId as string;
      expect(receipt.body.paymentUrl).toBe('');
      expect(fetched).not.toHaveBeenCalled();
      await action(id, 'midtrans', 'otherStudent').expect(404);
      await action(id, 'payment-status', 'seller').expect(403);
      await action(id, 'mock-pay').expect(400);
      const links = await Promise.all([
        action(id, 'midtrans'),
        action(id, 'midtrans'),
      ]);
      for (const response of links) {
        expect(response.status).toBe(201);
        expect(response.body).toMatchObject({
          paymentGateway: 'midtrans',
          paymentUrl: hostedUrl,
          canCancel: false,
          pickupCode: null,
        });
        expect(JSON.stringify(response.body)).not.toContain(
          'internal-test-token',
        );
      }
      expect(fetched).toHaveBeenCalledTimes(1);
      const [url, init] = fetched.mock.calls[0];
      expect(url).toBe('https://app.sandbox.midtrans.com/snap/v1/transactions');
      expect(init?.redirect).toBe('error');
      expect(new Headers(init?.headers).get('Authorization')).toBe(
        `Basic ${Buffer.from('SB-Mid-server-test~fixture-only:').toString('base64')}`,
      );
      const payment = await db.payment.findUniqueOrThrow({
        where: { orderId: id },
      });
      expect(payment.midtransOrderId).toMatch(/^RB-/);
      expect(JSON.parse(init?.body as string)).toMatchObject({
        transaction_details: {
          order_id: payment.midtransOrderId,
          gross_amount: 8000,
        },
        enabled_payments: [
          'credit_card',
          'bca_va',
          'bni_va',
          'bri_va',
          'permata_va',
        ],
        expiry: { duration: 15, unit: 'minutes' },
      });
      await action(id, 'cancel').expect(409);

      const providerId = payment.midtransOrderId!;
      fetched.mockResolvedValueOnce(
        Response.json({ status_code: '404' }, { status: 404 }),
      );
      expect(
        (await action(id, 'payment-status').expect(201)).body.pickupCode,
      ).toBeNull();
      fetched.mockResolvedValueOnce(
        providerStatus(providerId, { gross_amount: '8000.01' }),
      );
      await action(id, 'payment-status').expect(502);
      fetched.mockResolvedValueOnce(
        providerStatus(providerId, { order_id: 'another-order' }),
      );
      await action(id, 'payment-status').expect(502);
      fetched.mockResolvedValueOnce(
        providerStatus(providerId, { currency: 'USD' }),
      );
      await action(id, 'payment-status').expect(502);
      fetched.mockResolvedValueOnce(
        providerStatus(providerId, {
          transaction_status: 'capture',
          fraud_status: 'challenge',
        }),
      );
      expect((await action(id, 'payment-status').expect(201)).body.status).toBe(
        'PENDING_PAYMENT',
      );
      fetched.mockResolvedValueOnce(
        providerStatus(providerId, {
          transaction_status: 'deny',
          status_code: '202',
        }),
      );
      expect((await action(id, 'payment-status').expect(201)).body.status).toBe(
        'PENDING_PAYMENT',
      );
      expect(
        (await db.foodOffer.findUniqueOrThrow({ where: { id: offer } }))
          .availableStock,
      ).toBe(4);
      fetched.mockResolvedValueOnce(
        providerStatus(providerId, { currency: undefined }),
      );
      const paid = await action(id, 'payment-status').expect(201);
      expect(paid.body.status).toBe('PAID');
      expect(paid.body.paymentUrl).toBeNull();
      expect(paid.body.pickupCode).toMatch(/^RB-[A-F0-9]{12}$/);
      expect(
        await db.payment.findUnique({ where: { orderId: id } }),
      ).toMatchObject({
        midtransTransactionId: 'remote-test-id',
        paymentType: 'bank_transfer',
        transactionStatus: 'settlement',
      });
      const calls = fetched.mock.calls.length;
      await action(id, 'payment-status').expect(201);
      expect(fetched).toHaveBeenCalledTimes(calls);
    });

    it('returns stock once after expiry and supports cancellation before a link exists', async () => {
      const offer = await publish();
      const untouched = (await create(offer).expect(201)).body
        .orderId as string;
      await action(untouched, 'cancel').expect(201);
      await action(untouched, 'midtrans').expect(409);
      const id = (await create(offer).expect(201)).body.orderId as string;
      const fetched = stubLink();
      await action(id, 'midtrans').expect(201);
      const payment = await db.payment.findUniqueOrThrow({
        where: { orderId: id },
      });
      fetched.mockResolvedValueOnce(
        providerStatus(payment.midtransOrderId!, {
          transaction_status: 'expire',
          status_code: '202',
        }),
      );
      const responses = await Promise.all([
        action(id, 'payment-status'),
        action(id, 'payment-status'),
      ]);
      for (const response of responses) {
        expect(response.status).toBe(201);
        expect(response.body).toMatchObject({
          status: 'EXPIRED',
          pickupCode: null,
        });
      }
      expect(fetched).toHaveBeenCalledTimes(2);
      expect(
        (await db.foodOffer.findUniqueOrThrow({ where: { id: offer } }))
          .availableStock,
      ).toBe(5);
    });

    it('keeps the checkout return on the student origin and settles payment in the background', async () => {
      config.set('STUDENT_WEB_URL', 'http://localhost:5174');
      const offer = await publish();
      const id = (await create(offer).expect(201)).body.orderId as string;
      const fetched = stubLink();
      await action(id, 'midtrans')
        .set('Origin', 'http://127.0.0.1:5174')
        .expect(201);
      expect(
        JSON.parse(fetched.mock.calls[0][1]?.body as string).callbacks.finish,
      ).toBe(`http://127.0.0.1:5174/?order=${id}`);
      const payment = await db.payment.findUniqueOrThrow({
        where: { orderId: id },
      });
      fetched.mockImplementation(async (url) =>
        String(url).endsWith(`/${payment.midtransOrderId}/status`)
          ? providerStatus(payment.midtransOrderId!)
          : Response.json({ status_code: '404' }),
      );

      // Simulate the scheduled backend check while the student is on Midtrans.
      await app.get(MidtransExpiryService).checkPendingPayments();
      const settled = await db.payment.findUniqueOrThrow({
        where: { orderId: id },
      });
      expect(settled.paidAt).toBeInstanceOf(Date);
      const list = await http()
        .get('/api/mobile/orders')
        .set(bearer('student'))
        .expect(200);
      expect(list.body.orders).toContainEqual(
        expect.objectContaining({
          id,
          status: 'PAID',
          pickupCode: expect.stringMatching(/^RB-[A-F0-9]{12}$/),
        }),
      );
      expect(
        (await db.foodOffer.findUniqueOrThrow({ where: { id: offer } }))
          .availableStock,
      ).toBe(4);
    });

    it('uses the configured callback instead of an untrusted origin', async () => {
      config.set('STUDENT_WEB_URL', 'http://localhost:5174');
      const offer = await publish();
      const id = (await create(offer).expect(201)).body.orderId as string;
      const fetched = stubLink();
      await action(id, 'midtrans')
        .set('Origin', 'https://other.example')
        .expect(201);
      expect(
        JSON.parse(fetched.mock.calls[0][1]?.body as string).callbacks.finish,
      ).toBe(`http://localhost:5174/?order=${id}`);
      fetched.mockResolvedValueOnce(
        providerStatus(
          (await db.payment.findUniqueOrThrow({ where: { orderId: id } }))
            .midtransOrderId!,
        ),
      );
      await action(id, 'payment-status').expect(201);
    });

    it('releases an abandoned Snap checkout after its deadline and lets the student repurchase', async () => {
      const offerId = await publish();
      const first = await create(offerId, 5, 'student', randomUUID()).expect(
        201,
      );
      const id = first.body.orderId as string;
      const fetched = stubLink();
      const opened = await action(id, 'midtrans').expect(201);
      expect(opened.body).toMatchObject({
        offerId,
        paymentExpiresAt: expect.any(String),
        canOpenPayment: true,
      });

      fetched.mockResolvedValueOnce(Response.json({ status_code: '404' }));
      const waiting = await action(id, 'payment-status').expect(201);
      expect(waiting.body.status).toBe('PENDING_PAYMENT');
      expect(
        (await db.foodOffer.findUniqueOrThrow({ where: { id: offerId } }))
          .availableStock,
      ).toBe(0);

      const pastDeadline = new Date(Date.now() - 120_000);
      await db.payment.update({
        where: { orderId: id },
        data: { checkoutExpiresAt: pastDeadline },
      });
      fetched.mockResolvedValueOnce(Response.json({ status_code: '404' }));
      const listOrders = () =>
        http().get('/api/mobile/orders').set(bearer('student')).expect(200);
      for (const { body } of await Promise.all([listOrders(), listOrders()])) {
        expect(body.orders).toContainEqual(
          expect.objectContaining({
            id,
            offerId,
            status: 'EXPIRED',
            canOpenPayment: false,
            paymentUrl: null,
          }),
        );
      }
      const retriesBeforeReopen = fetched.mock.calls.length;
      const expired = await action(id, 'midtrans').expect(201);
      expect(expired.body).toMatchObject({
        status: 'EXPIRED',
        paymentUrl: null,
      });
      expect(fetched).toHaveBeenCalledTimes(retriesBeforeReopen);
      expect(
        (await db.foodOffer.findUniqueOrThrow({ where: { id: offerId } }))
          .availableStock,
      ).toBe(5);

      const catalogue = await http().get('/api/mobile/offers').expect(200);
      expect(catalogue.body).toContainEqual(
        expect.objectContaining({ id: offerId, availableStock: 5 }),
      );

      const boughtAgain = await create(
        offerId,
        5,
        'student',
        randomUUID(),
      ).expect(201);
      expect(boughtAgain.body).toMatchObject({ status: 'PENDING_PAYMENT' });
      expect(boughtAgain.body.orderId).not.toBe(id);
      expect(
        (await db.foodOffer.findUniqueOrThrow({ where: { id: offerId } }))
          .availableStock,
      ).toBe(0);
    });

    it('keeps a real pending Midtrans transaction reserved after the Snap page deadline', async () => {
      const offerId = await publish({ totalStock: 1 });
      const { body } = await create(offerId).expect(201);
      const id = body.orderId as string;
      const fetched = stubLink();
      await action(id, 'midtrans').expect(201);
      const payment = await db.payment.update({
        where: { orderId: id },
        data: { checkoutExpiresAt: new Date(Date.now() - 120_000) },
      });
      fetched.mockResolvedValueOnce(
        providerStatus(payment.midtransOrderId!, {
          transaction_status: 'pending',
          status_code: '201',
        }),
      );
      const stillPending = await action(id, 'payment-status').expect(201);
      expect(stillPending.body).toMatchObject({
        status: 'PENDING_PAYMENT',
        pickupCode: null,
      });
      expect(
        (await db.foodOffer.findUniqueOrThrow({ where: { id: offerId } }))
          .availableStock,
      ).toBe(0);
    });

    it('releases a reservation whose checkout was never opened', async () => {
      const offerId = await publish({ totalStock: 1 });
      const { body } = await create(offerId).expect(201);
      const id = body.orderId as string;
      await db.order.update({
        where: { id },
        data: { createdAt: new Date(Date.now() - 20 * 60_000) },
      });
      const fetched = jest
        .spyOn(globalThis, 'fetch')
        .mockRejectedValue(new Error('Unexpected external request in tests'));

      const expired = await action(id, 'midtrans').expect(201);
      expect(expired.body).toMatchObject({
        status: 'EXPIRED',
        canOpenPayment: false,
        paymentUrl: null,
      });
      expect(fetched).not.toHaveBeenCalled();
      expect(
        (await db.foodOffer.findUniqueOrThrow({ where: { id: offerId } }))
          .availableStock,
      ).toBe(1);
    });
  });

  afterAll(async () => {
    if (db) {
      const where = { merchantId: { in: merchants } };
      await db.redemption.deleteMany({ where });
      await db.payment.deleteMany({ where: { order: where } });
      await db.order.deleteMany({ where });
      await db.foodOffer.deleteMany({ where });
      await db.merchant.deleteMany({ where: { id: { in: merchants } } });
      await db.user.deleteMany({ where: { id: { in: users } } });
    }
    if (app) await app.close();
  });
});
