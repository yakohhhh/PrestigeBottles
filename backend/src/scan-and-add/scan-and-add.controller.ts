import {
  Body,
  Controller,
  Post,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  Query,
  ParseFilePipe,
  MaxFileSizeValidator,
  FileTypeValidator,
  Req,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ScanAndAddService } from './scan-and-add.service';
import {
  ScanAndAddBodyDto,
  ScanAndAddQueryDto,
  resolveScanQuantite,
} from './dto/scan-and-add-query.dto';
import { ALLOWED_IMAGE_MIME_REGEX, MAX_IMAGE_SIZE_BYTES } from '../common/upload.constants';
import { AuthenticatedRequest, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { TrackEvent } from '../metrics/track-event.decorator';

@Controller('api/scan-and-add')
@UseGuards(JwtAuthGuard)
export class ScanAndAddController {
  constructor(private readonly scanAndAddService: ScanAndAddService) {}

  @Post()
  @TrackEvent('scan-and-add', 'scan_and_add')
  @UseInterceptors(
    FileInterceptor('image', { limits: { fileSize: MAX_IMAGE_SIZE_BYTES, files: 1 } }),
  )
  async scanAndAdd(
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
    @Body() body: ScanAndAddBodyDto,
    @Query() query: ScanAndAddQueryDto,
    @Req() req: AuthenticatedRequest,
  ) {
    const quantite = resolveScanQuantite(body.quantite, query.quantite);
    return this.scanAndAddService.scanAndAddBottle(file.buffer, quantite, req.user.id, body.valeurDeclaree);
  }
}
