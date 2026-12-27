import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { CheckoutSessionDto } from '@sunbun/shared';
import { OrderStatus, PaymentProvider, PaymentStatus, Prisma } from '@prisma/client';
import Stripe from 'stripe';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../../redis/redis.service';
import { AuditService } from '../audit/audit.service';
import { EmailService } from '../email/email.service';
import { TelegramService } from '../telegram/telegram.service';

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);
  private stripeClient: Stripe | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly emailService: EmailService,
    private readonly audit: AuditService,
    @Optional() private readonly telegram?: TelegramService,
  ) {}

  private getStripeClient(): Stripe {
    const key = process.env.STRIPE_SECRET_KEY?.trim();
    if (!key || key.includes('CHANGE_ME')) {
      throw new ServiceUnavailableException({
        code: 'STRIPE_NOT_CONFIGURED',
        message: 'Stripe payment gateway is not configured in this environment.',
      });
    }
    if (!this.stripeClient) {
      this.stripeClient = new Stripe(key);
    }
    return this.stripeClient;
  }

  async createCheckoutSessionForOrder(params: {
    orderId: string;
    userId: string;
    ipAddress: string;
    userAgent: string;
  }): Promise<CheckoutSessionDto> {
    const stripe = this.getStripeClient();

    const order = await this.prisma.order.findFirst({
      where: {
        id: params.orderId,
        userId: params.userId,
        deletedAt: null,
      },
      include: {
        items: true,
        user: { select: { email: true, fullName: true } },
      },
    });

    if (!order) {
      throw new NotFoundException('Order not found for checkout');
    }

    if (order.status !== OrderStatus.PENDING) {
      throw new BadRequestException(
        `Order ${order.orderNumber} is already ${order.status.toLowerCase()}`,
      );
    }

    const appUrl = process.env.APP_URL ?? 'http://localhost:3100';
    const currency = order.currency.toLowerCase();

    const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = order.items.map((item) => ({
      price_data: {
        currency,
        unit_amount: item.unitPriceCents,
        product_data: {
          name: `${item.productNameSnapshot} (${item.variantLabelSnapshot})`,
          metadata: {
            sku: item.skuSnapshot,
            productId: item.productId,
            variantId: item.variantId,
          },
        },
      },
      quantity: item.quantity,
    }));

    if (order.shippingCents > 0) {
      lineItems.push({
        price_data: {
          currency,
          unit_amount: order.shippingCents,
          product_data: { name: 'Standard Shipping' },
        },
        quantity: 1,
      });
    }

    if (order.taxCents > 0) {
      lineItems.push({
        price_data: {
          currency,
          unit_amount: order.taxCents,
          product_data: { name: 'Estimated Tax' },
        },
        quantity: 1,
      });
    }

    let discounts: Stripe.Checkout.SessionCreateParams.Discount[] | undefined;
    if (order.discountCents > 0) {
      const stripeCoupon = await stripe.coupons.create({
        amount_off: order.discountCents,
        currency,
        duration: 'once',
        name: order.couponCode ? `Coupon ${order.couponCode}` : 'Sunbun Discount',
      });
      discounts = [{ coupon: stripeCoupon.id }];
    }

    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      customer_email: order.user.email,
      client_reference_id: order.id,
      line_items: lineItems,
      ...(discounts ? { discounts } : {}),
      metadata: {
        orderId: order.id,
        orderNumber: order.orderNumber,
        userId: order.userId,
      },
      payment_intent_data: {
        metadata: {
          orderId: order.id,
          orderNumber: order.orderNumber,
          userId: order.userId,
        },
      },
      success_url: `${appUrl}/checkout/success?session_id={CHECKOUT_SESSION_ID}&order=${order.id}`,
      cancel_url: `${appUrl}/checkout/cancel?order=${order.id}`,
    });

    if (!session.url) {
      throw new ServiceUnavailableException('Stripe did not return a hosted checkout URL');
    }

    await this.prisma.payment.create({
      data: {
        orderId: order.id,
        provider: PaymentProvider.STRIPE,
        providerSessionId: session.id,
        status: PaymentStatus.INITIATED,
        amountCents: order.totalCents,
        currency,
      },
    });

    await this.audit.log({
      actorUserId: order.userId,
      actorEmail: order.user.email,
      action: 'PAYMENT_CHECKOUT_SESSION_CREATED',
      entityType: 'Order',
      entityId: order.id,
      ipAddress: params.ipAddress,
      userAgent: params.userAgent,
      afterState: { sessionId: session.id, amountCents: order.totalCents },
    });

    return {
      orderId: order.id,
      orderNumber: order.orderNumber,
      sessionId: session.id,
      checkoutUrl: session.url,
    };
  }

  async refundPaymentIntent(paymentIntentId: string, amountCents?: number): Promise<string> {
    const stripe = this.getStripeClient();
    const refund = await stripe.refunds.create({
      payment_intent: paymentIntentId,
      ...(amountCents ? { amount: amountCents } : {}),
    });
    return refund.id;
  }

  async handleStripeWebhook(
    rawBody: Buffer | undefined,
    signature: string | undefined,
  ): Promise<{ received: true; duplicate?: boolean }> {
    const stripe = this.getStripeClient();
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();

    if (!webhookSecret || webhookSecret.includes('CHANGE_ME')) {
      throw new ServiceUnavailableException('Stripe webhook secret is not configured');
    }
    if (!rawBody || !signature) {
      throw new Error('Missing webhook raw body or stripe-signature header');
    }

    const event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);

    // Idempotency guard against duplicate webhook deliveries
    const existingByEvent = await this.prisma.payment.findUnique({
      where: { webhookEventId: event.id },
      select: { id: true },
    });
    if (existingByEvent) {
      return { received: true, duplicate: true };
    }

    const redisLockKey = `stripe:webhook:${event.id}`;
    const alreadyProcessing = await this.redis.get(redisLockKey);
    if (alreadyProcessing) {
      return { received: true, duplicate: true };
    }
    await this.redis.set(redisLockKey, '1', 3600);

    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session;
        await this.markCheckoutCompleted(session, event.id);
        break;
      }
      case 'checkout.session.expired': {
        const session = event.data.object as Stripe.Checkout.Session;
        await this.markCheckoutFailedOrExpired(session.id, session.metadata?.orderId, event.id);
        break;
      }
      case 'payment_intent.payment_failed': {
        const pi = event.data.object as Stripe.PaymentIntent;
        await this.markCheckoutFailedOrExpired(undefined, pi.metadata?.orderId, event.id, pi.id);
        break;
      }
      case 'charge.refunded': {
        const charge = event.data.object as Stripe.Charge;
        const paymentIntentId =
          typeof charge.payment_intent === 'string'
            ? charge.payment_intent
            : charge.payment_intent?.id;
        if (paymentIntentId) {
          await this.markChargeRefunded(paymentIntentId, event.id);
        }
        break;
      }
      default:
        this.logger.debug(`Unhandled Stripe webhook event type: ${event.type}`);
    }

    return { received: true };
  }

  private async markCheckoutCompleted(
    session: Stripe.Checkout.Session,
    eventId: string,
  ): Promise<void> {
    const orderId = session.metadata?.orderId || session.client_reference_id || undefined;
    const paymentIntentId =
      typeof session.payment_intent === 'string'
        ? session.payment_intent
        : session.payment_intent?.id ?? null;

    const payment = await this.prisma.payment.findFirst({
      where: {
        OR: [
          { providerSessionId: session.id },
          ...(orderId ? [{ orderId }] : []),
        ],
      },
      include: {
        order: {
          include: {
            user: { select: { id: true, email: true, fullName: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!payment) {
      this.logger.warn(`Webhook checkout.session.completed missing payment for ${session.id}`);
      return;
    }

    if (payment.status === PaymentStatus.SUCCEEDED) {
      return;
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: PaymentStatus.SUCCEEDED,
          providerPaymentIntentId: paymentIntentId,
          webhookEventId: eventId,
          paidAt: new Date(),
          metadata: { sessionStatus: session.payment_status } as Prisma.InputJsonValue,
        },
      });

      await tx.order.updateMany({
        where: { id: payment.orderId, status: OrderStatus.PENDING },
        data: { status: OrderStatus.PAID },
      });
    });

    await this.audit.log({
      actorUserId: payment.order.userId,
      actorEmail: payment.order.user.email,
      action: 'PAYMENT_SUCCEEDED',
      entityType: 'Order',
      entityId: payment.orderId,
      afterState: { eventId, paymentIntentId, amountCents: payment.amountCents },
    });

    await this.emailService
      .sendOrderConfirmationEmail({
        to: payment.order.user.email,
        fullName: payment.order.user.fullName,
        orderNumber: payment.order.orderNumber,
        totalCents: payment.order.totalCents,
        currency: payment.order.currency,
      })
      .catch((err) => {
        this.logger.error(
          `Order confirmation email failed (${payment.order.orderNumber}): ${
            err instanceof Error ? err.message : 'unknown'
          }`,
        );
      });

    void this.telegram
      ?.notifyPaymentSucceeded(payment.order.orderNumber, payment.order.totalCents)
      .catch(() => undefined);
  }

  private async markCheckoutFailedOrExpired(
    sessionId: string | undefined,
    orderId: string | undefined,
    eventId: string,
    paymentIntentId?: string,
  ): Promise<void> {
    const payment = await this.prisma.payment.findFirst({
      where: {
        OR: [
          ...(sessionId ? [{ providerSessionId: sessionId }] : []),
          ...(paymentIntentId ? [{ providerPaymentIntentId: paymentIntentId }] : []),
          ...(orderId ? [{ orderId }] : []),
        ],
      },
      include: {
        order: { include: { items: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!payment || payment.status === PaymentStatus.SUCCEEDED) {
      return;
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: PaymentStatus.FAILED,
          webhookEventId: eventId,
        },
      });

      const updated = await tx.order.updateMany({
        where: { id: payment.orderId, status: OrderStatus.PENDING },
        data: {
          status: OrderStatus.CANCELLED,
          cancelledAt: new Date(),
          cancelReason: 'Payment session expired or failed',
        },
      });

      if (updated.count === 1) {
        for (const item of payment.order.items) {
          await tx.variant.update({
            where: { id: item.variantId },
            data: { stock: { increment: item.quantity } },
          });
        }

        if (payment.order.couponId) {
          await tx.coupon.updateMany({
            where: { id: payment.order.couponId, usedCount: { gt: 0 } },
            data: { usedCount: { decrement: 1 } },
          });
        }
      }
    });
  }

  private async markChargeRefunded(paymentIntentId: string, eventId: string): Promise<void> {
    const payment = await this.prisma.payment.findUnique({
      where: { providerPaymentIntentId: paymentIntentId },
      select: { id: true, orderId: true, status: true },
    });

    if (!payment || payment.status === PaymentStatus.REFUNDED) {
      return;
    }

    await this.prisma.$transaction([
      this.prisma.payment.update({
        where: { id: payment.id },
        data: {
          status: PaymentStatus.REFUNDED,
          refundedAt: new Date(),
          webhookEventId: eventId,
        },
      }),
      this.prisma.order.update({
        where: { id: payment.orderId },
        data: { status: OrderStatus.REFUNDED },
      }),
    ]);
  }
}
