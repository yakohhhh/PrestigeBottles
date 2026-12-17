import {
  Controller,
  Get,
  Post,
  Query,
  Req,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  ParseFilePipe,
  MaxFileSizeValidator,
  FileTypeValidator,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { OcrService } from './ocr.service';
import { ScanQuoteQueryDto } from './dto/scan-quote-query.dto';
import { AuthenticatedRequest, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { limitShared } from '../common/shared-rate-limit';
import { ALLOWED_IMAGE_MIME_REGEX, MAX_IMAGE_SIZE_BYTES } from '../common/upload.constants';
import { TrackEvent } from '../metrics/track-event.decorator';

@Controller('api/ocr')
@UseGuards(JwtAuthGuard)
export class OcrController {
  constructor(private readonly ocrService: OcrService) {}

  @Post('scan')
  @TrackEvent('ocr', 'scan')
  @UseInterceptors(
    FileInterceptor('image', { limits: { fileSize: MAX_IMAGE_SIZE_BYTES, files: 1 } }),
  )
  async scan(
    @UploadedFile(
      new ParseFilePipe({
        fileIsRequired: true,
        validators: [
          new MaxFileSizeValidator({ maxSize: MAX_IMAGE_SIZE_BYTES }),
          new FileTypeValidator({ fileType: ALLOWED_IMAGE_MIME_REGEX }),
        ],
      }),
    )
    file: Express.Multer.File,
    @Req() req: AuthenticatedRequest,
  ) {
    await limitShared('ocr/scan', req.user.id);
    console.log(`📸 Scanning wine bottle image (${file.size} bytes)...`);

    const result = await this.ocrService.scanLabel(file.buffer);

    return {
      success: true,
      message: 'Wine bottle scanned successfully',
      scanResult: result,
      timestamp: new Date().toISOString(),
    };
  }

  /** Cote d'une cuvée choisie ou validée après le scan, par l'identifiant du vin (#209). */
  @Get('cote')
  async quote(@Query() query: ScanQuoteQueryDto) {
    return this.ocrService.quoteWine(query.wineId, query.millesime, query.format ?? null);
  }
}
