import { Global, Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { RedisModule } from '../../redis/redis.module';
import { AuditModule } from '../audit/audit.module';
import { ConnectivityService } from '../connectivity/connectivity.service';
import { AdminIntegrationsController, TelegramWebhookController } from './telegram.controller';
import { TelegramService } from './telegram.service';

@Global()
@Module({
  imports: [PrismaModule, RedisModule, AuditModule],
  controllers: [TelegramWebhookController, AdminIntegrationsController],
  providers: [TelegramService, ConnectivityService],
  exports: [TelegramService, ConnectivityService],
})
export class TelegramModule {}
