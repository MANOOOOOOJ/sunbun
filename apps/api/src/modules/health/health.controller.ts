import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiSuccessResponse, HealthCheckStatus, SUNBUN_BRAND } from '@sunbun/shared';
import { Public } from '../../common/decorators/auth.decorators';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../../redis/redis.service';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Service liveness, PostgreSQL, and Redis readiness check' })
  @ApiOkResponse({ description: 'API service status including database and cache checks' })
  async getHealth(): Promise<ApiSuccessResponse<HealthCheckStatus>> {
    const [dbUp, redisStatus] = await Promise.all([
      this.prisma.isHealthy(),
      this.redis.getHealthStatus(),
    ]);

    const overallHealthy = dbUp && redisStatus !== 'down';

    return {
      success: true,
      data: {
        status: overallHealthy ? 'ok' : 'degraded',
        service: `${SUNBUN_BRAND.name} API`,
        version: '0.1.0',
        environment: process.env.NODE_ENV ?? 'development',
        timestamp: new Date().toISOString(),
        uptimeSeconds: Math.floor(process.uptime()),
        checks: {
          database: dbUp ? 'up' : 'down',
          databaseEngine: this.prisma.getDatabaseEngine(),
          redis: redisStatus,
        },
      },
    };
  }
}
