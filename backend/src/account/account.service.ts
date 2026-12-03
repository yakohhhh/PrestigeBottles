import { Injectable, Optional, ServiceUnavailableException } from '@nestjs/common';
import { AuthenticatedUser } from '../auth/constants';
import { supabaseAccountData, usesSupabaseAuth, verifySupabasePassword } from '../auth/supabase-auth';
import { UsersService } from '../auth/users.service';
import { BottlesService } from '../bottles/bottles.service';
import { CartService } from '../cart/cart.service';
import { fetchAll } from '../database/postgrest';
import { databaseSecretKey, supabaseAdmin, userDataPersisted } from '../database/supabase-admin';
import { ListingsService } from '../listings/listings.service';
import { ValuationHistoryService } from '../market/valuation-history.service';
import { ReportsService } from '../reports/reports.service';

/** Tables personnelles sans service : lues directement. */
async function databaseOnlyData(ownerId: string) {
  const read = (table: string, ownerColumn: string, orderColumn: string) =>
    fetchAll<Record<string, unknown>>(
      (from, to) => supabaseAdmin().from(table).select('*').eq(ownerColumn, ownerId).order(orderColumn).range(from, to),
      `export ${table}`,
    );
  const [profil, vinsSuivis, alertesPrix] = await Promise.all([
    read('profiles', 'id', 'id'),
    read('watchlist', 'user_id', 'wine_vintage_id'),
    read('price_alerts', 'user_id', 'id'),
  ]);
  return { profil: profil[0] ?? null, vinsSuivis, alertesPrix };
}

/**
 * Droits d'accès, de portabilité et d'effacement (#262). Les tables
 * personnelles référencent `auth.users` avec `on delete cascade` : supprimer le
 * compte Supabase efface tout dans une seule transaction. Toute nouvelle
 * donnée personnelle doit être ajoutée à l'export et, en mémoire, à `forgetOwner`.
 */
@Injectable()
export class AccountService {
  constructor(
    private readonly users: UsersService,
    private readonly bottles: BottlesService,
    private readonly history: ValuationHistoryService,
    private readonly reports: ReportsService,
    // Modules gelés (#210) non montés : un service neuf lit les données déjà en base.
    @Optional() private readonly cart: CartService = new CartService(),
    @Optional() private readonly listings: ListingsService = new ListingsService(bottles),
  ) {}

  async exportData(user: AuthenticatedUser, token: string) {
    const [compte, bouteilles, historiqueValorisations, rapports, panier, annonces, autres] = await Promise.all([
      usesSupabaseAuth() ? supabaseAccountData(token) : this.users.exportData(user.id),
      this.bottles.getAllBottles(user.id),
      this.history.exportData(user.id),
      // Rôle `user` imposé : un administrateur verrait sinon les rapports de tous les comptes.
      this.reports.listReports({ ...user, role: 'user' }),
      this.cart.getCart(user.id),
      this.listings.exportData(user.id),
      userDataPersisted() ? databaseOnlyData(user.id) : {},
    ]);
    return {
      exporteLe: new Date().toISOString(),
      compte,
      // Les décisions de scan sont enregistrées avec chaque bouteille (scanDecision…).
      bouteilles,
      historiqueValorisations,
      rapports,
      panier: panier.items,
      annonces,
      ...autres,
    };
  }

  /** Suppression immédiate et définitive, après vérification du mot de passe. */
  async deleteAccount(user: AuthenticatedUser, password: string): Promise<void> {
    if (usesSupabaseAuth()) {
      if (!databaseSecretKey()) {
        console.error('[account] SUPABASE_SECRET_KEY manquante : suppression de compte impossible');
        throw new ServiceUnavailableException('La suppression du compte est temporairement indisponible.');
      }
      await verifySupabasePassword(user.email, password);
      const { error } = await supabaseAdmin().auth.admin.deleteUser(user.id);
      if (error) {
        console.error('[account] suppression Supabase refusée :', error.code ?? error.status);
        throw new ServiceUnavailableException('La suppression du compte est temporairement indisponible.');
      }
    } else {
      await this.users.verifyPasswordById(user.id, password);
      this.users.remove(user.id);
    }
    for (const store of [this.bottles, this.history, this.reports, this.cart, this.listings]) store.forgetOwner(user.id);
    // Aucune donnée personnelle ; la trace durable est écrite par la base (account_audit_log).
    console.info(JSON.stringify({ event: 'account.deleted', at: new Date().toISOString() }));
  }
}
