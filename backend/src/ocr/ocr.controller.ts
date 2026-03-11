import {
  Controller,
  Post,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { OcrService } from './ocr.service';

@Controller('api/ocr')
export class OcrController {
  constructor(private readonly ocrService: OcrService) {}

  @Post('scan')
  @UseInterceptors(FileInterceptor('image'))
  async scan(@UploadedFile() file: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException('Un fichier image est requis (champ: image)');
    }

    console.log(`📸 Scanning wine bottle image (${file.size} bytes)...`);

    const result = await this.ocrService.scanLabel(file.buffer);

    return {
      success: true,
      message: 'Wine bottle scanned successfully',
      scanResult: result,
      timestamp: new Date().toISOString(),
    };
  }
}
