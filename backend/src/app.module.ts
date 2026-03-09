import { Module } from '@nestjs/common';
import { OcrModule } from './ocr/ocr.module';
import { BottlesModule } from './bottles/bottles.module';
import { ScanAndAddModule } from './scan-and-add/scan-and-add.module';

@Module({
  imports: [OcrModule, BottlesModule, ScanAndAddModule],
})
export class AppModule {}
