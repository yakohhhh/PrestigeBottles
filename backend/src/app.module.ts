import { Module } from '@nestjs/common';
import { OcrModule } from './ocr/ocr.module';
import { BottlesModule } from './bottles/bottles.module';
import { ScanAndAddModule } from './scan-and-add/scan-and-add.module';
import { HealthModule } from './health/health.module';

@Module({
  imports: [OcrModule, BottlesModule, ScanAndAddModule, HealthModule],
})
export class AppModule {}
