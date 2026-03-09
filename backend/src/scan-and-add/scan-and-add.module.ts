import { Module } from '@nestjs/common';
import { ScanAndAddController } from './scan-and-add.controller';
import { ScanAndAddService } from './scan-and-add.service';
import { OcrModule } from '../ocr/ocr.module';
import { BottlesModule } from '../bottles/bottles.module';

@Module({
  imports: [OcrModule, BottlesModule],
  controllers: [ScanAndAddController],
  providers: [ScanAndAddService],
})
export class ScanAndAddModule {}
