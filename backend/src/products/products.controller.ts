import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { TrackEvent } from '../metrics/track-event.decorator';
import { CreateProductDto } from './dto/create-product.dto';
import { ListProductsQueryDto } from './dto/list-products-query.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { Category, PaginatedProducts, Product } from './product.types';
import { ProductsService } from './products.service';

/**
 * Catalogue produits (#26) : lecture publique des références actives,
 * création / modification / suppression réservées aux administrateurs.
 */
@Controller('api/products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Get()
  listProducts(@Query() query: ListProductsQueryDto): Promise<PaginatedProducts> {
    return this.productsService.listProducts(query);
  }

  @Get(':idOrSlug')
  async getProduct(@Param('idOrSlug') idOrSlug: string): Promise<Product> {
    const product = await this.productsService.getProduct(idOrSlug);
    if (!product) throw new NotFoundException(`Product ${idOrSlug} not found`);
    return product;
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @TrackEvent('products', 'create')
  createProduct(@Body() body: CreateProductDto): Promise<Product> {
    return this.productsService.createProduct(body);
  }

  @Put(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @TrackEvent('products', 'update')
  updateProduct(@Param('id', new ParseUUIDPipe()) id: string, @Body() body: UpdateProductDto): Promise<Product> {
    return this.productsService.updateProduct(id, body);
  }

  @Delete(':id')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @TrackEvent('products', 'delete')
  async deleteProduct(@Param('id', new ParseUUIDPipe()) id: string): Promise<{ message: string }> {
    await this.productsService.deleteProduct(id);
    return { message: `Product ${id} deleted successfully` };
  }
}

@Controller('api/categories')
export class CategoriesController {
  constructor(private readonly productsService: ProductsService) {}

  @Get()
  listCategories(): Promise<Category[]> {
    return this.productsService.listCategories();
  }
}
