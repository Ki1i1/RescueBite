import {
  BadGatewayException,
  ConflictException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  MIDTRANS_CHECKOUT_WINDOW_MS,
  MIDTRANS_MIN_CHECKOUT_MS,
  type MidtransSandboxGateway,
  type SandboxPaymentLink,
  type SandboxPaymentRequest,
  type VerifiedSandboxPayment,
} from '../../application/ports/midtrans-sandbox.port';

const SNAP_URL = 'https://app.sandbox.midtrans.com/snap/v1/transactions';
const STATUS_BASE = 'https://api.sandbox.midtrans.com/v2';
const HTTPS_TIMEOUT_MS = 6000;
const LOOPBACK_HOSTS = ['localhost', '127.0.0.1'];

function matchesAmount(value: unknown, amount: number) {
  if (typeof value === 'number')
    return Number.isSafeInteger(value) && value === amount;
  return (
    typeof value === 'string' &&
    /^\d+(?:\.0{1,2})?$/.test(value) &&
    Number(value) === amount
  );
}

function hostedSandboxUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    return (
      url.origin === 'https://app.sandbox.midtrans.com' &&
      !url.username &&
      !url.password &&
      /^\/snap\/v[234]\//.test(url.pathname)
    );
  } catch {
    return false;
  }
}

function asObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new BadGatewayException('Respons Midtrans Sandbox tidak valid.');
  }
  return value as Record<string, unknown>;
}

@Injectable()
export class MidtransSnapSandboxGateway implements MidtransSandboxGateway {
  constructor(private readonly config: ConfigService) {}

  assertConfigured() {
    this.serverKey();
  }

  private serverKey(): string {
    const key = this.config.get<string>('MIDTRANS_SANDBOX_SERVER_KEY')?.trim();
    if (!key || !/^SB-Mid-server-[A-Za-z0-9_~-]+$/.test(key)) {
      throw new ServiceUnavailableException(
        'Server Key Midtrans Sandbox belum dikonfigurasi.',
      );
    }
    return key;
  }

  private async request(url: string, init: RequestInit) {
    const authorization = `Basic ${Buffer.from(`${this.serverKey()}:`).toString('base64')}`;
    try {
      const response = await fetch(url, {
        ...init,
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: authorization,
        },
        redirect: 'error',
        signal: AbortSignal.timeout(HTTPS_TIMEOUT_MS),
      });
      const body: unknown = await response.json();
      return { status: response.status, ok: response.ok, body: asObject(body) };
    } catch {
      throw new BadGatewayException(
        'Midtrans Sandbox belum dapat dihubungi. Coba lagi.',
      );
    }
  }

  async createLink(order: SandboxPaymentRequest): Promise<SandboxPaymentLink> {
    const now = new Date();
    const duration = Math.min(
      MIDTRANS_CHECKOUT_WINDOW_MS / 60_000,
      Math.floor((order.pickupEnd.getTime() - now.getTime()) / 60_000),
    );
    if (duration * 60_000 < MIDTRANS_MIN_CHECKOUT_MS) {
      throw new ConflictException(
        'Waktu pengambilan terlalu dekat untuk membuka pembayaran Midtrans.',
      );
    }
    const startTimeMs = Math.floor(now.getTime() / 1000) * 1000;
    const wib = new Date(startTimeMs + 7 * 60 * 60_000)
      .toISOString()
      .slice(0, 19)
      .replace('T', ' ');
    const finish = new URL(
      this.config.get<string>('STUDENT_WEB_URL') || 'http://localhost:5174',
    );
    if (order.returnOrigin && LOOPBACK_HOSTS.includes(finish.hostname)) {
      // Cookies and browser storage are specific to the origin used to sign in.
      for (const host of LOOPBACK_HOSTS) {
        const local = new URL(finish);
        local.hostname = host;
        if (local.origin === order.returnOrigin) {
          finish.hostname = host;
          break;
        }
      }
    }
    finish.searchParams.set('order', order.localOrderId);
    const response = await this.request(SNAP_URL, {
      method: 'POST',
      body: JSON.stringify({
        transaction_details: {
          order_id: order.gatewayOrderId,
          gross_amount: order.totalPrice,
        },
        item_details: [
          {
            id: order.localOrderId,
            price: order.totalPrice / order.quantity,
            quantity: order.quantity,
            name: [...order.productName].slice(0, 50).join(''),
          },
        ],
        enabled_payments: [
          'credit_card',
          'bca_va',
          'bni_va',
          'bri_va',
          'permata_va',
        ],
        credit_card: { secure: true },
        callbacks: { finish: finish.toString() },
        expiry: { start_time: `${wib} +0700`, duration, unit: 'minutes' },
      }),
    });
    if (
      !response.ok ||
      !hostedSandboxUrl(response.body.redirect_url) ||
      typeof response.body.token !== 'string' ||
      !response.body.token
    ) {
      throw new BadGatewayException(
        'Midtrans Sandbox tidak dapat membuka pembayaran.',
      );
    }
    return {
      paymentUrl: response.body.redirect_url,
      snapToken: response.body.token,
      expiresAt: new Date(startTimeMs + duration * 60_000),
    };
  }

  async getStatus(
    gatewayOrderId: string,
    totalPrice: number,
  ): Promise<VerifiedSandboxPayment | null> {
    const { status, ok, body } = await this.request(
      `${STATUS_BASE}/${encodeURIComponent(gatewayOrderId)}/status`,
      { method: 'GET' },
    );
    // Snap's page does not always have a Core API transaction until a payment channel is selected.
    if ((status === 404 || ok) && String(body.status_code) === '404')
      return null;
    if (
      !ok ||
      body.order_id !== gatewayOrderId ||
      // Older Core card status responses omit currency. Core gross_amount is IDR.
      (body.currency !== undefined && body.currency !== 'IDR') ||
      !matchesAmount(body.gross_amount, totalPrice) ||
      typeof body.transaction_status !== 'string'
    ) {
      throw new BadGatewayException(
        'Status Midtrans tidak cocok dengan data pesanan.',
      );
    }
    const transactionStatus = body.transaction_status.toLowerCase();
    const fraud =
      typeof body.fraud_status === 'string'
        ? body.fraud_status.toLowerCase()
        : undefined;
    let outcome: VerifiedSandboxPayment['outcome'] = 'pending';
    if (
      String(body.status_code) === '200' &&
      ((transactionStatus === 'settlement' && (!fraud || fraud === 'accept')) ||
        (transactionStatus === 'capture' && fraud === 'accept'))
    ) {
      outcome = 'paid';
    } else if (transactionStatus === 'expire') {
      outcome = 'expired';
    } else if (transactionStatus === 'cancel') {
      outcome = 'cancelled';
    }
    // Snap can retry the same order after a denied attempt, so denial alone does not release stock.
    return {
      outcome,
      transactionStatus,
      transactionId:
        typeof body.transaction_id === 'string'
          ? body.transaction_id
          : undefined,
      paymentType:
        typeof body.payment_type === 'string' ? body.payment_type : undefined,
    };
  }
}
