import { Injectable, Logger } from '@nestjs/common';
import nodemailer from 'nodemailer';
import { Resend } from 'resend';
import { sanitizeLogValue } from '../../common/security/log-redactor.util';

export interface SendEmailPayload {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

/**
 * Transactional email service preferring Resend in production and Nodemailer SMTP (e.g. Mailpit)
 * in local/self-hosted environments. Never logs secret tokens in production.
 */
@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly resend: Resend | null;

  constructor() {
    const resendKey = process.env.RESEND_API_KEY?.trim();
    this.resend = resendKey && !resendKey.includes('CHANGE_ME') ? new Resend(resendKey) : null;
  }

  async sendEmail(payload: SendEmailPayload): Promise<void> {
    const from = process.env.EMAIL_FROM ?? 'Sunbun Glow <hello@sunbun.example>';
    const nodeEnv = process.env.NODE_ENV ?? 'development';

    if (this.resend) {
      const result = await this.resend.emails.send({
        from,
        to: payload.to,
        subject: payload.subject,
        html: payload.html,
        text: payload.text,
      });
      if (result.error) {
        throw new Error(`Resend delivery error: ${result.error.message}`);
      }
      return;
    }

    const smtpHost = process.env.SMTP_HOST?.trim();
    const smtpPort = Number(process.env.SMTP_PORT ?? 1025);

    if (smtpHost) {
      try {
        const transporter = nodemailer.createTransport({
          host: smtpHost,
          port: smtpPort,
          secure: smtpPort === 465,
          auth:
            process.env.SMTP_USER && process.env.SMTP_PASS
              ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
              : undefined,
        });
        await transporter.sendMail({
          from,
          to: payload.to,
          subject: payload.subject,
          html: payload.html,
          text: payload.text,
        });
        return;
      } catch (error) {
        if (nodeEnv === 'production' || nodeEnv === 'staging') {
          throw error;
        }
        this.logger.warn(
          `SMTP server unreachable in ${nodeEnv} (${smtpHost}:${smtpPort}); email simulated: "${sanitizeLogValue(payload.subject, 80)}" -> ${sanitizeLogValue(payload.to, 80)}`,
        );
        return;
      }
    }

    if (nodeEnv === 'production' || nodeEnv === 'staging') {
      if (process.env.ALLOW_EMAIL_SIMULATION_FALLBACK === 'true') {
        this.logger.warn(
          `[Production Email Fallback] "${sanitizeLogValue(payload.subject, 80)}" -> ${sanitizeLogValue(payload.to, 80)}`,
        );
        return;
      }
      throw new Error('No email transport configured (RESEND_API_KEY or SMTP_HOST required)');
    }

    this.logger.log(
      `[Dev Email Simulated] "${sanitizeLogValue(payload.subject, 80)}" -> ${sanitizeLogValue(payload.to, 80)}`,
    );
  }

  async sendVerificationEmail(to: string, fullName: string, verifyUrl: string): Promise<void> {
    await this.sendEmail({
      to,
      subject: 'Verify your Sunbun account email',
      html: `
        <div style="font-family:Poppins,Arial,sans-serif;background:#FFF9FB;padding:24px;color:#1E293B;border-radius:16px;">
          <h2 style="margin:0 0 12px;color:#1E293B;">Welcome to Sunbun, ${escapeHtml(fullName)}!</h2>
          <p style="margin:0 0 16px;color:#475569;">Confirm your email address to protect your account and complete your Sunbun setup.</p>
          <a href="${verifyUrl}" style="display:inline-block;padding:12px 24px;border-radius:999px;background:linear-gradient(135deg,#FFD1DC,#93D5FF);color:#1E293B;font-weight:600;text-decoration:none;">Verify Email</a>
          <p style="margin:18px 0 0;font-size:12px;color:#64748B;">This link expires in 24 hours. If you did not register, ignore this message.</p>
        </div>
      `,
      text: `Welcome to Sunbun, ${fullName}! Verify your email: ${verifyUrl}`,
    });
  }

  async sendPasswordResetEmail(to: string, fullName: string, resetUrl: string): Promise<void> {
    await this.sendEmail({
      to,
      subject: 'Reset your Sunbun password',
      html: `
        <div style="font-family:Poppins,Arial,sans-serif;background:#FFF9FB;padding:24px;color:#1E293B;border-radius:16px;">
          <h2 style="margin:0 0 12px;color:#1E293B;">Password reset request</h2>
          <p style="margin:0 0 16px;color:#475569;">Hi ${escapeHtml(fullName)}, click below to choose a new password for your Sunbun account.</p>
          <a href="${resetUrl}" style="display:inline-block;padding:12px 24px;border-radius:999px;background:linear-gradient(135deg,#FFD1DC,#93D5FF);color:#1E293B;font-weight:600;text-decoration:none;">Reset Password</a>
          <p style="margin:18px 0 0;font-size:12px;color:#64748B;">This link expires in 30 minutes. If you did not request a reset, your password remains unchanged.</p>
        </div>
      `,
      text: `Reset your Sunbun password: ${resetUrl}`,
    });
  }

  async sendOrderConfirmationEmail(params: {
    to: string;
    fullName: string;
    orderNumber: string;
    totalCents: number;
    currency: string;
  }): Promise<void> {
    const formattedTotal = `${params.currency.toUpperCase()} ${(params.totalCents / 100).toFixed(2)}`;
    await this.sendEmail({
      to: params.to,
      subject: `Sunbun Order Confirmed — ${params.orderNumber}`,
      html: `
        <div style="font-family:Poppins,Arial,sans-serif;background:#FFF9FB;padding:24px;color:#1E293B;border-radius:16px;">
          <h2 style="margin:0 0 12px;color:#1E293B;">Thank you for your Sunbun order, ${escapeHtml(params.fullName)}!</h2>
          <p style="margin:0 0 12px;color:#475569;">Order <strong>${escapeHtml(params.orderNumber)}</strong> has been confirmed.</p>
          <p style="margin:0 0 16px;color:#1E293B;font-size:18px;font-weight:600;">Total Paid: ${escapeHtml(formattedTotal)}</p>
          <p style="margin:0;font-size:12px;color:#64748B;">Protect your glow every day — Sunbun by Nisha.</p>
        </div>
      `,
      text: `Thank you ${params.fullName}! Your Sunbun order ${params.orderNumber} is confirmed. Total paid: ${formattedTotal}.`,
    });
  }

  async sendOrderCancellationEmail(params: {
    to: string;
    fullName: string;
    orderNumber: string;
    refunded: boolean;
  }): Promise<void> {
    await this.sendEmail({
      to: params.to,
      subject: `Sunbun Order ${params.refunded ? 'Refunded' : 'Cancelled'} — ${params.orderNumber}`,
      html: `
        <div style="font-family:Poppins,Arial,sans-serif;background:#FFF9FB;padding:24px;color:#1E293B;border-radius:16px;">
          <h2 style="margin:0 0 12px;color:#1E293B;">Order ${params.refunded ? 'Refund Initiated' : 'Cancelled'}</h2>
          <p style="margin:0 0 12px;color:#475569;">Hi ${escapeHtml(params.fullName)}, order <strong>${escapeHtml(params.orderNumber)}</strong> has been ${params.refunded ? 'cancelled and refunded back to your original payment method' : 'cancelled'}.</p>
        </div>
      `,
      text: `Hi ${params.fullName}, Sunbun order ${params.orderNumber} has been ${params.refunded ? 'cancelled and refunded' : 'cancelled'}.`,
    });
  }
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
