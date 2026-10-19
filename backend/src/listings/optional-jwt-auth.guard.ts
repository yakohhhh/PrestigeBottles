import { ExecutionContext, Injectable } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

/**
 * Session facultative : renseigne `req.user` quand le jeton est valide, laisse
 * passer en anonyme sinon. Une fiche publique reste lisible de tous, et son
 * vendeur voit aussi ses brouillons (même règle que le backend embarqué).
 */
@Injectable()
export class OptionalJwtAuthGuard extends JwtAuthGuard {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    try {
      return await super.canActivate(context);
    } catch {
      return true;
    }
  }
}
