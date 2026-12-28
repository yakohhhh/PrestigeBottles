import type { NextRequest } from 'next/server';
import { usesSupabaseAuth } from '@/backend/src/auth/supabase-auth';
import { supabaseAuthRoute } from '@/lib/supabase/auth-routes';
import { authFailure } from '@/lib/auth/failure';
import { localized } from '@/lib/server/request-lang';

/** Définit le nouveau mot de passe depuis la session ouverte par le lien reçu (#24). */
async function handle(request: NextRequest) {
  if (!usesSupabaseAuth()) {
    return authFailure('reinitialisation-indisponible');
  }
  return supabaseAuthRoute(request, 'reset-password');
}

export const POST = localized(handle);
