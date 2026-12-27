import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ApiSuccessResponse,
  NewsletterSubscribeDto,
  newsletterSubscribeSchema,
  NewsletterUnsubscribeDto,
  newsletterUnsubscribeSchema,
} from '@sunbun/shared';
import { Public, RateLimit } from '../../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { NewsletterService } from './newsletter.service';

@ApiTags('Newsletter')
@Controller('newsletter')
export class NewsletterController {
  constructor(private readonly newsletterService: NewsletterService) {}

  @Public()
  @Post('subscribe')
  @HttpCode(HttpStatus.OK)
  @RateLimit({ keyPrefix: 'newsletter:sub', limit: 10, windowSeconds: 900 })
  @ApiOperation({ summary: 'Subscribe to Sunbun newsletter' })
  async subscribe(
    @Body(new ZodValidationPipe(newsletterSubscribeSchema)) dto: NewsletterSubscribeDto,
  ): Promise<ApiSuccessResponse<{ subscribed: true; message: string }>> {
    const data = await this.newsletterService.subscribe(dto);
    return { success: true, data };
  }

  @Public()
  @Post('unsubscribe')
  @HttpCode(HttpStatus.OK)
  @RateLimit({ keyPrefix: 'newsletter:unsub', limit: 20, windowSeconds: 900 })
  @ApiOperation({ summary: 'Unsubscribe from Sunbun newsletter using opaque token' })
  async unsubscribe(
    @Body(new ZodValidationPipe(newsletterUnsubscribeSchema)) dto: NewsletterUnsubscribeDto,
  ): Promise<ApiSuccessResponse<{ unsubscribed: true; message: string }>> {
    const data = await this.newsletterService.unsubscribe(dto.token);
    return { success: true, data };
  }
}
