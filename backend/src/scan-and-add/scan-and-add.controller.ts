import {
  Controller,
  Post,
  UploadedFile,
  UseInterceptors,
  BadRequestException,
  Body,
  Query,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ScanAndAddService } from './scan-and-add.service';

@Controller('api/scan-and-add')
export class ScanAndAddController {
  constructor(private readonly scanAndAddService: ScanAndAddService) {}

  @Post()
  @UseInterceptors(
    FileInterceptor('image', {
      fileFilter: (req, file, cb) => {
        if (!file.mimetype.startsWith('image/')) {
          cb(new BadRequestException('Only image files are allowed'));
        } else {
          cb(null, true);
        }
      },
      limits: { fileSize: 10 * 1024 * 1024 }, // 10MB max
    }),
  )
  async scanAndAddBottle(
    @UploadedFile() file: Express.Multer.File,
    @Query('quantite') quantite: string = '1',
  ) {
    if (!file) {
      throw new BadRequestException('No image file provided');
    }

    const qty = parseInt(quantite, 10);
    if (isNaN(qty) || qty < 1) {
      throw new BadRequestException('Quantite must be a positive number');
    }

    return this.scanAndAddService.scanAndAddBottle(file.buffer, qty);
  }
}
