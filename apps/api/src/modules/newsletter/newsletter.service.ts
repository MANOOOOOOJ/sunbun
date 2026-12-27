import { BadRequestException, Injectable, Optional } from '@nestjs/common';
import { NewsletterSubscribeDto } from '@sunbun/shared';
import { generateOpaqueToken, sha256Hex } from '../../common/crypto/encryption.util';
import { PrismaService } from '../../prisma/prisma.service';
import { ConnectivityService } from '../connectivity/connectivity.service';
import { EmailService } from '../email/email.service';

@Injectable()
export class NewsletterService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly emailService: EmailService,
    @Optional() private readonly connectivity?: ConnectivityService,
  ) {}

  async subscribe(dto: NewsletterSubscribeDto): Promise<{ subscribed: true; message: string }> {
    const rawUnsubscribeToken = generateOpaqueToken(24);
    const tokenHash = sha256Hex(rawUnsubscribeToken);

    await this.prisma.newsletter.upsert({
      where: { email: dto.email },
      update: {
        status: 'SUBSCRIBED',
        consentSource: dto.consentSource,
        unsubscribeTokenHash: tokenHash,
        subscribedAt: new Date(),
        unsubscribedAt: null,
      },
      create: {
        email: dto.email,
        status: 'SUBSCRIBED',
        consentSource: dto.consentSource,
        unsubscribeTokenHash: tokenHash,
      },
    });

    const appUrl = process.env.APP_URL ?? 'http://localhost:3100';
    const unsubscribeUrl = `${appUrl}/newsletter/unsubscribe?token=${encodeURIComponent(rawUnsubscribeToken)}`;

    await this.emailService.sendEmail({
      to: dto.email,
      subject: 'Welcome to Sunbun Glow Notes',
      html: `
        <div style="font-family:Poppins,Arial,sans-serif;background:#FFF9FB;padding:24px;color:#1E293B;border-radius:16px;">
          <h2 style="margin:0 0 10px;">You are on the Sunbun list!</h2>
          <p style="margin:0 0 14px;color:#475569;">Thank you for joining Sunbun for SPF tips, new formula drops, and glow notes.</p>
          <p style="margin:0;font-size:12px;color:#64748B;">Unsubscribe anytime: <a href="${unsubscribeUrl}">${unsubscribeUrl}</a></p>
        </div>
      `,
      text: `Welcome to Sunbun Glow Notes! Unsubscribe anytime: ${unsubscribeUrl}`,
    });

    void this.connectivity
      ?.notifyNewsletterSubscribed(dto.email, dto.consentSource)
      .catch(() => undefined);

    return {
      subscribed: true,
      message: 'Thanks for subscribing to Sunbun Glow Notes!',
    };
  }

  async unsubscribe(rawToken: string): Promise<{ unsubscribed: true; message: string }> {
    const tokenHash = sha256Hex(rawToken);
    const record = await this.prisma.newsletter.findUnique({
      where: { unsubscribeTokenHash: tokenHash },
      select: { id: true },
    });

    if (!record) {
      throw new BadRequestException({
        code: 'INVALID_UNSUBSCRIBE_TOKEN',
        message: 'Unsubscribe link is invalid or expired.',
      });
    }

    await this.prisma.newsletter.update({
      where: { id: record.id },
      data: {
        status: 'UNSUBSCRIBED',
        unsubscribedAt: new Date(),
      },
    });

    return {
      unsubscribed: true,
      message: 'You have been unsubscribed from Sunbun emails.',
    };
  }
}
