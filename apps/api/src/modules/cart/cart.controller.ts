import { Body, Controller, Delete, Get, Param, Patch, Post, Req, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AddToCartDto,
  addToCartSchema,
  ApiSuccessResponse,
  CartDto,
  SECURITY_CONSTANTS,
  UpdateCartItemDto,
  updateCartItemSchema,
  uuidSchema,
} from '@sunbun/shared';
import { Request, Response } from 'express';
import {
  AuthenticatedPrincipal,
  CurrentUser,
  OptionalAuth,
  Public,
} from '../../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { CartIdentity, CartService } from './cart.service';

@ApiTags('Cart')
@Controller('cart')
export class CartController {
  constructor(
    private readonly cartService: CartService,
    private readonly config: ConfigService,
  ) {}

  private extractIdentity(req: Request & { user?: AuthenticatedPrincipal }): CartIdentity {
    const cookies = (req.cookies ?? {}) as Record<string, string | undefined>;
    return {
      userId: req.user?.id,
      rawGuestToken: cookies[SECURITY_CONSTANTS.cartGuestCookieName],
    };
  }

  private setGuestCartCookieIfNew(res: Response, token?: string): void {
    if (!token) {
      return;
    }
    res.cookie(SECURITY_CONSTANTS.cartGuestCookieName, token, {
      httpOnly: true,
      sameSite: 'strict',
      secure: this.config.get<boolean>('app.cookieSecure', false),
      domain: this.config.get<string | undefined>('app.cookieDomain'),
      path: '/',
      maxAge: 30 * 24 * 60 * 60 * 1000,
    });
  }

  @Public()
  @OptionalAuth()
  @Get()
  @ApiOperation({ summary: 'Retrieve current customer or guest cart with server-computed totals' })
  async getCart(
    @Req() req: Request & { user?: AuthenticatedPrincipal },
    @Res({ passthrough: true }) res: Response,
  ): Promise<ApiSuccessResponse<CartDto>> {
    const result = await this.cartService.getCart(this.extractIdentity(req));
    this.setGuestCartCookieIfNew(res, result.newGuestToken);
    return { success: true, data: result.cart };
  }

  @Public()
  @OptionalAuth()
  @Post('items')
  @ApiOperation({ summary: 'Add a sunscreen variant to cart (stock-checked)' })
  async addItem(
    @Body(new ZodValidationPipe(addToCartSchema)) dto: AddToCartDto,
    @Req() req: Request & { user?: AuthenticatedPrincipal },
    @Res({ passthrough: true }) res: Response,
  ): Promise<ApiSuccessResponse<CartDto>> {
    const result = await this.cartService.addItem(this.extractIdentity(req), dto);
    this.setGuestCartCookieIfNew(res, result.newGuestToken);
    return { success: true, data: result.cart };
  }

  @Public()
  @OptionalAuth()
  @Patch('items/:itemId')
  @ApiOperation({ summary: 'Update cart item quantity (0 removes item)' })
  async updateItem(
    @Param('itemId', new ZodValidationPipe(uuidSchema)) itemId: string,
    @Body(new ZodValidationPipe(updateCartItemSchema)) dto: UpdateCartItemDto,
    @Req() req: Request & { user?: AuthenticatedPrincipal },
    @Res({ passthrough: true }) res: Response,
  ): Promise<ApiSuccessResponse<CartDto>> {
    const result = await this.cartService.updateItem(this.extractIdentity(req), itemId, dto);
    this.setGuestCartCookieIfNew(res, result.newGuestToken);
    return { success: true, data: result.cart };
  }

  @Public()
  @OptionalAuth()
  @Delete('items/:itemId')
  @ApiOperation({ summary: 'Remove an item from cart' })
  async removeItem(
    @Param('itemId', new ZodValidationPipe(uuidSchema)) itemId: string,
    @Req() req: Request & { user?: AuthenticatedPrincipal },
    @Res({ passthrough: true }) res: Response,
  ): Promise<ApiSuccessResponse<CartDto>> {
    const result = await this.cartService.removeItem(this.extractIdentity(req), itemId);
    this.setGuestCartCookieIfNew(res, result.newGuestToken);
    return { success: true, data: result.cart };
  }

  @Public()
  @OptionalAuth()
  @Delete()
  @ApiOperation({ summary: 'Clear all items in current cart' })
  async clearCart(
    @Req() req: Request & { user?: AuthenticatedPrincipal },
  ): Promise<ApiSuccessResponse<CartDto>> {
    const data = await this.cartService.clearCart(this.extractIdentity(req));
    return { success: true, data };
  }

  @Post('merge')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Merge guest cart cookie items into authenticated customer cart' })
  async mergeGuestCart(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ApiSuccessResponse<CartDto>> {
    const cookies = (req.cookies ?? {}) as Record<string, string | undefined>;
    const rawGuestToken = cookies[SECURITY_CONSTANTS.cartGuestCookieName];
    const data = await this.cartService.mergeGuestCartToUser(user.id, rawGuestToken);

    if (rawGuestToken) {
      res.clearCookie(SECURITY_CONSTANTS.cartGuestCookieName, {
        httpOnly: true,
        sameSite: 'strict',
        secure: this.config.get<boolean>('app.cookieSecure', false),
        domain: this.config.get<string | undefined>('app.cookieDomain'),
        path: '/',
      });
    }

    return { success: true, data };
  }
}
