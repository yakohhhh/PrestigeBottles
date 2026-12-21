import type { NextRequest } from 'next/server';
import { usesSupabaseAuth } from '@/backend/src/auth/supabase-auth';
import { supabaseAuthRoute } from '@/lib/supabase/auth-routes';
import { authFailure } from '@/lib/auth/failure';
import { localized } from '@/lib/server/request-lang';

/** Envoie un lien de réinitialisation (#24). Le mode démo n'envoie pas d'e-mail. */
async function handle(request: NextRequest) {
  if (!usesSupabaseAuth()) {
    return authFailure('reinitialisation-indisponible');
  }
  return supabaseAuthRoute(request, 'forgot-password');
}

export const POST = localized(handle);
