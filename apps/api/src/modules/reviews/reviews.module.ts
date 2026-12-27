import { Module } from '@nestjs/common';
import { TurnstileService } from '../../common/security/turnstile.service';
import { ProductsModule } from '../products/products.module';
import { ReviewsController } from './reviews.controller';
import { ReviewsService } from './reviews.service';

@Module({
  imports: [ProductsModule],
  controllers: [ReviewsController],
  providers: [ReviewsService, TurnstileService],
  exports: [ReviewsService],
})
export class ReviewsModule {}
