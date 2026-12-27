import { Module } from '@nestjs/common';
import { TurnstileService } from '../../common/security/turnstile.service';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { TokenService } from './token.service';

@Module({
  controllers: [AuthController],
  providers: [AuthService, TokenService, TurnstileService],
  exports: [AuthService, TokenService],
})
export class AuthModule {}
