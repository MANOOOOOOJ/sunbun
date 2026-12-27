import { Body, Controller, HttpCode, HttpStatus, Post, Req } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiSuccessResponse, ContactMessageDto, contactMessageSchema } from '@sunbun/shared';
import { Request } from 'express';
import { Public, RateLimit } from '../../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { extractClientIp } from '../../common/utils/request-ip.util';
import { ContactService } from './contact.service';

@ApiTags('Contact')
@Controller('contact')
export class ContactController {
  constructor(private readonly contactService: ContactService) {}

  @Public()
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RateLimit({ keyPrefix: 'contact:submit', limit: 5, windowSeconds: 900 })
  @ApiOperation({ summary: 'Submit a bot-protected, sanitized support inquiry' })
  async submitMessage(
    @Body(new ZodValidationPipe(contactMessageSchema)) dto: ContactMessageDto,
    @Req() req: Request,
  ): Promise<ApiSuccessResponse<{ id: string; message: string }>> {
    const data = await this.contactService.submitContactMessage(dto, extractClientIp(req));
    return { success: true, data };
  }
}
