import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import {
  AddressDto,
  ChangePasswordDto,
  DeleteAccountDto,
  UpdateAddressDto,
  UpdateProfileDto,
  UserAddressDto,
  UserProfileDto,
} from '@sunbun/shared';
import { Address } from '@prisma/client';
import argon2 from 'argon2';
import {
  decryptSensitiveField,
  encryptSensitiveField,
} from '../../common/crypto/encryption.util';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { TelegramService } from '../telegram/telegram.service';

const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 65536,
  timeCost: 3,
  parallelism: 1,
} as const;

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    @Optional() private readonly telegram?: TelegramService,
  ) {}

  private getDataEncryptionKey(): string {
    const key = process.env.DATA_ENCRYPTION_KEY?.trim();
    if (!key || !/^[0-9a-fA-F]{64}$/.test(key) || key.includes('CHANGE_ME')) {
      throw new InternalServerErrorException('Data encryption key is not configured');
    }
    return key;
  }

  private safeDecryptPhone(encrypted: string | null): string | null {
    if (!encrypted) {
      return null;
    }
    return decryptSensitiveField(encrypted, this.getDataEncryptionKey());
  }

  private toAddressDto(address: Address): UserAddressDto {
    return {
      id: address.id,
      label: address.label,
      recipientName: address.recipientName,
      line1: address.line1,
      line2: address.line2,
      city: address.city,
      state: address.state,
      postalCode: address.postalCode,
      countryCode: address.countryCode,
      phone: this.safeDecryptPhone(address.phoneEncrypted),
      isDefault: address.isDefault,
      createdAt: address.createdAt.toISOString(),
      updatedAt: address.updatedAt.toISOString(),
    };
  }

  async getProfile(userId: string): Promise<UserProfileDto> {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
    });

    if (!user) {
      throw new NotFoundException('User account not found');
    }

    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      emailVerified: Boolean(user.emailVerifiedAt),
      totpEnabled: user.totpEnabled,
      consentMarketing: user.consentMarketing,
      createdAt: user.createdAt.toISOString(),
      phone: this.safeDecryptPhone(user.phoneEncrypted),
      hasPassword: Boolean(user.passwordHash),
      googleLinked: Boolean(user.googleId),
      consentDpdpAcceptedAt: user.consentDpdpAcceptedAt?.toISOString() ?? null,
    };
  }

  async updateProfile(
    userId: string,
    dto: UpdateProfileDto,
    ipAddress: string,
    userAgent: string,
  ): Promise<UserProfileDto> {
    const phoneEncrypted =
      dto.phone === undefined
        ? undefined
        : dto.phone === null
          ? null
          : encryptSensitiveField(dto.phone, this.getDataEncryptionKey());

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(dto.fullName !== undefined ? { fullName: dto.fullName } : {}),
        ...(phoneEncrypted !== undefined ? { phoneEncrypted } : {}),
        ...(dto.consentMarketing !== undefined ? { consentMarketing: dto.consentMarketing } : {}),
      },
    });

    await this.audit.log({
      actorUserId: userId,
      action: 'USER_PROFILE_UPDATED',
      entityType: 'User',
      entityId: userId,
      ipAddress,
      userAgent,
    });

    return this.getProfile(userId);
  }

  async changePassword(
    userId: string,
    currentSessionId: string | undefined,
    dto: ChangePasswordDto,
    ipAddress: string,
    userAgent: string,
  ): Promise<{ message: string }> {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: { id: true, email: true, passwordHash: true },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (user.passwordHash) {
      const valid = await argon2.verify(user.passwordHash, dto.currentPassword);
      if (!valid) {
        throw new UnauthorizedException({
          code: 'INVALID_CURRENT_PASSWORD',
          message: 'Current password is incorrect.',
        });
      }
    }

    const nextHash = await argon2.hash(dto.newPassword, ARGON2_OPTIONS);

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: nextHash },
      }),
      // Revoke all other active sessions on password change
      this.prisma.session.updateMany({
        where: {
          userId: user.id,
          revokedAt: null,
          ...(currentSessionId ? { id: { not: currentSessionId } } : {}),
        },
        data: { revokedAt: new Date() },
      }),
    ]);

    await this.audit.log({
      actorUserId: user.id,
      actorEmail: user.email,
      action: 'USER_PASSWORD_CHANGED',
      entityType: 'User',
      entityId: user.id,
      ipAddress,
      userAgent,
    });

    return { message: 'Password updated successfully.' };
  }

  async listAddresses(userId: string): Promise<UserAddressDto[]> {
    const addresses = await this.prisma.address.findMany({
      where: { userId, deletedAt: null },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });
    return addresses.map((addr) => this.toAddressDto(addr));
  }

  async createAddress(userId: string, dto: AddressDto): Promise<UserAddressDto> {
    const phoneEncrypted = dto.phone
      ? encryptSensitiveField(dto.phone, this.getDataEncryptionKey())
      : null;

    const created = await this.prisma.$transaction(async (tx) => {
      if (dto.isDefault) {
        await tx.address.updateMany({
          where: { userId, deletedAt: null, isDefault: true },
          data: { isDefault: false },
        });
      }

      return tx.address.create({
        data: {
          userId,
          label: dto.label,
          recipientName: dto.recipientName,
          line1: dto.line1,
          line2: dto.line2 ?? null,
          city: dto.city,
          state: dto.state,
          postalCode: dto.postalCode,
          countryCode: dto.countryCode,
          phoneEncrypted,
          isDefault: dto.isDefault ?? false,
        },
      });
    });

    return this.toAddressDto(created);
  }

  async updateAddress(
    userId: string,
    addressId: string,
    dto: UpdateAddressDto,
  ): Promise<UserAddressDto> {
    // Strict IDOR protection: verify ownership before update
    const existing = await this.prisma.address.findFirst({
      where: { id: addressId, userId, deletedAt: null },
    });

    if (!existing) {
      throw new NotFoundException('Address not found');
    }

    const phoneEncrypted =
      dto.phone === undefined
        ? undefined
        : dto.phone === null
          ? null
          : encryptSensitiveField(dto.phone, this.getDataEncryptionKey());

    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.isDefault) {
        await tx.address.updateMany({
          where: { userId, deletedAt: null, isDefault: true, id: { not: addressId } },
          data: { isDefault: false },
        });
      }

      return tx.address.update({
        where: { id: existing.id },
        data: {
          ...(dto.label !== undefined ? { label: dto.label } : {}),
          ...(dto.recipientName !== undefined ? { recipientName: dto.recipientName } : {}),
          ...(dto.line1 !== undefined ? { line1: dto.line1 } : {}),
          ...(dto.line2 !== undefined ? { line2: dto.line2 } : {}),
          ...(dto.city !== undefined ? { city: dto.city } : {}),
          ...(dto.state !== undefined ? { state: dto.state } : {}),
          ...(dto.postalCode !== undefined ? { postalCode: dto.postalCode } : {}),
          ...(dto.countryCode !== undefined ? { countryCode: dto.countryCode } : {}),
          ...(phoneEncrypted !== undefined ? { phoneEncrypted } : {}),
          ...(dto.isDefault !== undefined ? { isDefault: dto.isDefault } : {}),
        },
      });
    });

    return this.toAddressDto(updated);
  }

  async deleteAddress(userId: string, addressId: string): Promise<{ deleted: true }> {
    const existing = await this.prisma.address.findFirst({
      where: { id: addressId, userId, deletedAt: null },
      select: { id: true },
    });

    if (!existing) {
      throw new NotFoundException('Address not found');
    }

    await this.prisma.address.update({
      where: { id: existing.id },
      data: { deletedAt: new Date(), isDefault: false },
    });

    return { deleted: true };
  }

  /**
   * GDPR Art. 20 / India DPDP data portability export for the authenticated user.
   */
  async exportMyData(userId: string): Promise<Record<string, unknown>> {
    const [profile, addresses, orders, reviews] = await Promise.all([
      this.getProfile(userId),
      this.listAddresses(userId),
      this.prisma.order.findMany({
        where: { userId, deletedAt: null },
        include: { items: true },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.review.findMany({
        where: { userId, deletedAt: null },
        select: {
          id: true,
          productId: true,
          rating: true,
          title: true,
          commentSanitized: true,
          createdAt: true,
        },
      }),
    ]);

    return {
      exportedAt: new Date().toISOString(),
      complianceStandard: ['GDPR', 'India DPDP Act'],
      profile,
      addresses,
      orders: orders.map((order) => ({
        orderNumber: order.orderNumber,
        status: order.status,
        currency: order.currency,
        subtotalCents: order.subtotalCents,
        discountCents: order.discountCents,
        shippingCents: order.shippingCents,
        taxCents: order.taxCents,
        totalCents: order.totalCents,
        createdAt: order.createdAt.toISOString(),
        items: order.items.map((item) => ({
          productName: item.productNameSnapshot,
          variantLabel: item.variantLabelSnapshot,
          sku: item.skuSnapshot,
          quantity: item.quantity,
          unitPriceCents: item.unitPriceCents,
          totalPriceCents: item.totalPriceCents,
        })),
      })),
      reviews,
    };
  }

  /**
   * GDPR Art. 17 / India DPDP right-to-erasure anonymization & soft delete.
   */
  async deleteMyAccount(
    userId: string,
    dto: DeleteAccountDto,
    ipAddress: string,
    userAgent: string,
  ): Promise<{ deleted: true }> {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (user.passwordHash) {
      if (!dto.password) {
        throw new BadRequestException('Current password is required to delete your account');
      }
      const valid = await argon2.verify(user.passwordHash, dto.password);
      if (!valid) {
        throw new UnauthorizedException('Password is incorrect');
      }
    }

    const now = new Date();
    const anonymizedEmail = `deleted-${user.id}@anonymized.sunbun.local`;

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: {
          email: anonymizedEmail,
          fullName: 'Deleted User',
          passwordHash: null,
          phoneEncrypted: null,
          totpSecretEncrypted: null,
          totpEnabled: false,
          googleId: null,
          emailVerificationTokenHash: null,
          passwordResetTokenHash: null,
          consentMarketing: false,
          deletedAt: now,
        },
      }),
      this.prisma.address.updateMany({
        where: { userId: user.id, deletedAt: null },
        data: {
          recipientName: 'Deleted',
          line1: 'Redacted',
          line2: null,
          phoneEncrypted: null,
          isDefault: false,
          deletedAt: now,
        },
      }),
      this.prisma.session.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: now },
      }),
    ]);

    await this.audit.log({
      actorUserId: null,
      actorEmail: 'anonymized',
      action: 'USER_ACCOUNT_DELETED_DPDP_GDPR',
      entityType: 'User',
      entityId: user.id,
      ipAddress,
      userAgent,
    });

    void this.telegram
      ?.notifyPrivacyRequest('DPDP/GDPR Account Deletion Completed', user.email)
      .catch(() => undefined);

    return { deleted: true };
  }
}
