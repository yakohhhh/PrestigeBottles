import {
  Controller,
  Post,
  UseInterceptors,
  UploadedFile,
  Query,
  ParseFilePipe,
  MaxFileSizeValidator,
  FileTypeValidator,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ScanAndAddService } from './scan-and-add.service';
import { ScanAndAddQueryDto } from './dto/scan-and-add-query.dto';
import { ALLOWED_IMAGE_MIME_REGEX, MAX_IMAGE_SIZE_BYTES } from '../common/upload.constants';

@Controller('api/scan-and-add')
export class ScanAndAddController {
  constructor(private readonly scanAndAddService: ScanAndAddService) {}

  @Post()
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
    @Query() query: ScanAndAddQueryDto,
  ) {
    return this.scanAndAddService.scanAndAddBottle(file.buffer, query.quantite ?? 1);
  }
}
