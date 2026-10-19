import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { BottlesModule } from '../bottles/bottles.module';
import { ListingsController } from './listings.controller';
import { ListingsService } from './listings.service';
import { OptionalJwtAuthGuard } from './optional-jwt-auth.guard';

@Module({
  imports: [AuthModule, BottlesModule],
  controllers: [ListingsController],
  providers: [ListingsService, OptionalJwtAuthGuard],
  exports: [ListingsService],
})
export class ListingsModule {}
