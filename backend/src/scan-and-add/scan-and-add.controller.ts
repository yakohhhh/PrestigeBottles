import {
  Controller,
  Post,
  UseInterceptors,
  UploadedFile,
  Query,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ScanAndAddService } from './scan-and-add.service';

@Controller('api/scan-and-add')
export class ScanAndAddController {
  constructor(private readonly scanAndAddService: ScanAndAddService) {}

  @Post()
  @UseInterceptors(FileInterceptor('image'))
  async scanAndAdd(
    @UploadedFile() file: Express.Multer.File,
    @Query('quantite') quantiteStr?: string,
  ) {
    if (!file) {
      throw new BadRequestException('Un fichier image est requis (champ: image)');
    }

    const quantite = quantiteStr ? parseInt(quantiteStr, 10) : 1;
    return this.scanAndAddService.scanAndAddBottle(file.buffer, quantite);
  }
}
