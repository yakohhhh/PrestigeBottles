import { Body, Controller, Get, HttpCode, Post, Put, Req, UseGuards } from '@nestjs/common';
import { AuthenticatedRequest, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Cart } from './cart.types';
import { CartService } from './cart.service';
import { CartItemsDto } from './dto/cart-items.dto';

/**
 * Panier du compte connecté (#29). Un visiteur garde son panier dans
 * localStorage ; il est fusionné ici à la connexion (`POST /merge`).
 */
@Controller('api/cart')
@UseGuards(JwtAuthGuard)
export class CartController {
  constructor(private readonly cartService: CartService) {}

  @Get()
  getCart(@Req() req: AuthenticatedRequest): Promise<Cart> {
    return this.cartService.getCart(req.user.id);
  }

  @Put()
  replaceCart(@Body() body: CartItemsDto, @Req() req: AuthenticatedRequest): Promise<Cart> {
    return this.cartService.replaceCart(req.user.id, body.items);
  }

  @Post('merge')
  @HttpCode(200)
  mergeCart(@Body() body: CartItemsDto, @Req() req: AuthenticatedRequest): Promise<Cart> {
    return this.cartService.mergeCart(req.user.id, body.items);
  }
}
