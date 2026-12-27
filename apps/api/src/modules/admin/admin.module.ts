import { Module } from '@nestjs/common';
import { PaymentsModule } from '../payments/payments.module';
import { ProductsModule } from '../products/products.module';
import { SecurityModule } from '../security/security.module';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';

@Module({
  imports: [ProductsModule, PaymentsModule, SecurityModule],
  controllers: [AdminController],
  providers: [AdminService],
})
export class AdminModule {}
