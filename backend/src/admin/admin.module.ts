import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { BottlesModule } from '../bottles/bottles.module';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';

@Module({
  imports: [AuthModule, BottlesModule],
  controllers: [AdminController],
  providers: [AdminService],
})
export class AdminModule {}
