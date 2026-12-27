import { Injectable, Optional } from '@nestjs/common';
import { ContactMessageDto } from '@sunbun/shared';
import { sanitizePlainText } from '../../common/security/sanitize.util';
import { TurnstileService } from '../../common/security/turnstile.service';
import { PrismaService } from '../../prisma/prisma.service';
import { ConnectivityService } from '../connectivity/connectivity.service';
import { EmailService } from '../email/email.service';
import { TelegramService } from '../telegram/telegram.service';

@Injectable()
export class ContactService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly turnstile: TurnstileService,
    private readonly emailService: EmailService,
    @Optional() private readonly telegram?: TelegramService,
    @Optional() private readonly connectivity?: ConnectivityService,
  ) {}

  async submitContactMessage(
    dto: ContactMessageDto,
    ipAddress: string,
  ): Promise<{ id: string; message: string }> {
    await this.turnstile.verifyToken(dto.turnstileToken, ipAddress);

    const cleanName = sanitizePlainText(dto.name);
    const cleanSubject = sanitizePlainText(dto.subject);
    const cleanMessage = sanitizePlainText(dto.message);

    const created = await this.prisma.contactMessage.create({
      data: {
        name: cleanName,
        email: dto.email,
        subject: cleanSubject,
        messageSanitized: cleanMessage,
        ipAddress,
      },
      select: { id: true },
    });

    await this.emailService.sendEmail({
      to: dto.email,
      subject: `We received your message: ${cleanSubject}`,
      html: `
        <div style="font-family:Poppins,Arial,sans-serif;background:#FFF9FB;padding:24px;color:#1E293B;border-radius:16px;">
          <h2 style="margin:0 0 10px;">Hi ${cleanName}, thank you for reaching out to Sunbun</h2>
          <p style="margin:0 0 14px;color:#475569;">We have logged your message (reference <code>${created.id}</code>) and Nisha's support team will reply within 1 business day.</p>
        </div>
      `,
      text: `Hi ${cleanName}, we received your message (Ref: ${created.id}). Our team will reply soon.`,
    });

    void this.telegram
      ?.notifyContactInquiry(cleanName, cleanSubject)
      .catch(() => undefined);
    void this.connectivity
      ?.notifyContactInquiry(cleanName, cleanSubject)
      .catch(() => undefined);

    return {
      id: created.id,
      message: 'Message received! Our Sunbun care team will respond shortly.',
    };
  }
}
