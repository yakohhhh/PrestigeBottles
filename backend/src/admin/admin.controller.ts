import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { AdminService } from './admin.service';
import { ListProductsQueryDto } from '../products/dto/list-products-query.dto';
import { PaginatedProducts } from '../products/product.types';
import { ProductsService } from '../products/products.service';

@Controller('api/admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class AdminController {
  constructor(
    private readonly adminService: AdminService,
    private readonly productsService: ProductsService,
  ) {}

  @Get('stats')
  async getStats() {
    return this.adminService.getStats();
  }

  /** Catalogue complet, références inactives comprises (#26). */
  @Get('products')
  listProducts(@Query() query: ListProductsQueryDto): Promise<PaginatedProducts> {
    return this.productsService.listProducts(query, { includeInactive: true });
  }
}
