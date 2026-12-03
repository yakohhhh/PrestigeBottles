import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { BottlesModule } from '../bottles/bottles.module';
import { CartModule } from '../cart/cart.module';
import { isFeatureEnabled } from '../common/features';
import { ListingsModule } from '../listings/listings.module';
import { MarketModule } from '../market/market.module';
import { ReportsModule } from '../reports/reports.module';
import { AccountController } from './account.controller';
import { AccountService } from './account.service';

@Module({
  imports: [
    AuthModule, BottlesModule, MarketModule, ReportsModule,
    // Mêmes conditions qu'AppModule : importer un module gelé monterait ses routes (#210).
    ...(isFeatureEnabled('cart') ? [CartModule] : []),
    ...(isFeatureEnabled('marketplace') ? [ListingsModule] : []),
  ],
  controllers: [AccountController],
  providers: [AccountService],
})
export class AccountModule {}
