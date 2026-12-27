import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ApiSuccessResponse,
  CouponValidationDto,
  ValidateCouponDto,
  validateCouponSchema,
} from '@sunbun/shared';
import { AuthenticatedPrincipal, CurrentUser, RateLimit } from '../../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { CouponsService } from './coupons.service';

@ApiTags('Coupons')
@ApiBearerAuth()
@Controller('coupons')
export class CouponsController {
  constructor(private readonly couponsService: CouponsService) {}

  @Post('validate')
  @HttpCode(HttpStatus.OK)
  @RateLimit({ keyPrefix: 'coupons:validate', limit: 20, windowSeconds: 300 })
  @ApiOperation({ summary: 'Validate coupon against current cart and per-user abuse limits' })
  async validateCoupon(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Body(new ZodValidationPipe(validateCouponSchema)) dto: ValidateCouponDto,
  ): Promise<ApiSuccessResponse<CouponValidationDto>> {
    const data = await this.couponsService.previewCouponForUser(dto.code, user.id);
    return { success: true, data };
  }
}
