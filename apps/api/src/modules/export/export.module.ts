import { Global, Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { AuditModule } from '../audit/audit.module';
import { UsersModule } from '../users/users.module';
import { AdminExportController, UserExportController } from './export.controller';
import { ExportService } from './export.service';

@Global()
@Module({
  imports: [PrismaModule, AuditModule, UsersModule],
  controllers: [UserExportController, AdminExportController],
  providers: [ExportService],
  exports: [ExportService],
})
export class ExportModule {}
