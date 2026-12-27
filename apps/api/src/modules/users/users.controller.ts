import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AddressDto,
  addressSchema,
  ApiSuccessResponse,
  ChangePasswordDto,
  changePasswordSchema,
  DeleteAccountDto,
  deleteAccountSchema,
  UpdateAddressDto,
  updateAddressSchema,
  UpdateProfileDto,
  updateProfileSchema,
  UserAddressDto,
  UserProfileDto,
  uuidSchema,
} from '@sunbun/shared';
import { Request, Response } from 'express';
import { AuthenticatedPrincipal, CurrentUser } from '../../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { extractClientIp, extractUserAgent } from '../../common/utils/request-ip.util';
import { TokenService } from '../auth/token.service';
import { UsersService } from './users.service';

@ApiTags('Users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly tokenService: TokenService,
  ) {}

  @Get('me')
  @ApiOperation({ summary: 'Get authenticated customer profile' })
  async getProfile(
    @CurrentUser() user: AuthenticatedPrincipal,
  ): Promise<ApiSuccessResponse<UserProfileDto>> {
    const data = await this.usersService.getProfile(user.id);
    return { success: true, data };
  }

  @Patch('me')
  @ApiOperation({ summary: 'Update authenticated profile details & marketing preferences' })
  async updateProfile(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Body(new ZodValidationPipe(updateProfileSchema)) dto: UpdateProfileDto,
    @Req() req: Request,
  ): Promise<ApiSuccessResponse<UserProfileDto>> {
    const data = await this.usersService.updateProfile(
      user.id,
      dto,
      extractClientIp(req),
      extractUserAgent(req),
    );
    return { success: true, data };
  }

  @Post('me/change-password')
  @ApiOperation({ summary: 'Change account password and revoke other active sessions' })
  async changePassword(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Body(new ZodValidationPipe(changePasswordSchema)) dto: ChangePasswordDto,
    @Req() req: Request,
  ): Promise<ApiSuccessResponse<{ message: string }>> {
    const data = await this.usersService.changePassword(
      user.id,
      user.sessionId,
      dto,
      extractClientIp(req),
      extractUserAgent(req),
    );
    return { success: true, data };
  }

  @Get('me/addresses')
  @ApiOperation({ summary: 'List saved shipping addresses for current user' })
  async listAddresses(
    @CurrentUser() user: AuthenticatedPrincipal,
  ): Promise<ApiSuccessResponse<UserAddressDto[]>> {
    const data = await this.usersService.listAddresses(user.id);
    return { success: true, data };
  }

  @Post('me/addresses')
  @ApiOperation({ summary: 'Add a new shipping address with encrypted phone number' })
  async createAddress(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Body(new ZodValidationPipe(addressSchema)) dto: AddressDto,
  ): Promise<ApiSuccessResponse<UserAddressDto>> {
    const data = await this.usersService.createAddress(user.id, dto);
    return { success: true, data };
  }

  @Patch('me/addresses/:id')
  @ApiOperation({ summary: 'Update a shipping address (IDOR-protected)' })
  async updateAddress(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('id', new ZodValidationPipe(uuidSchema)) addressId: string,
    @Body(new ZodValidationPipe(updateAddressSchema)) dto: UpdateAddressDto,
  ): Promise<ApiSuccessResponse<UserAddressDto>> {
    const data = await this.usersService.updateAddress(user.id, addressId, dto);
    return { success: true, data };
  }

  @Delete('me/addresses/:id')
  @ApiOperation({ summary: 'Soft-delete a shipping address (IDOR-protected)' })
  async deleteAddress(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('id', new ZodValidationPipe(uuidSchema)) addressId: string,
  ): Promise<ApiSuccessResponse<{ deleted: true }>> {
    const data = await this.usersService.deleteAddress(user.id, addressId);
    return { success: true, data };
  }

  @Get('me/export')
  @ApiOperation({ summary: 'Export personal data in portable JSON (GDPR / India DPDP)' })
  async exportMyData(
    @CurrentUser() user: AuthenticatedPrincipal,
  ): Promise<ApiSuccessResponse<Record<string, unknown>>> {
    const data = await this.usersService.exportMyData(user.id);
    return { success: true, data };
  }

  @Delete('me')
  @ApiOperation({ summary: 'Permanently delete & anonymize personal account (GDPR / India DPDP)' })
  async deleteMyAccount(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Body(new ZodValidationPipe(deleteAccountSchema)) dto: DeleteAccountDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ApiSuccessResponse<{ deleted: true }>> {
    const data = await this.usersService.deleteMyAccount(
      user.id,
      dto,
      extractClientIp(req),
      extractUserAgent(req),
    );
    this.tokenService.clearAuthCookies(res);
    return { success: true, data };
  }
}
