import type { NextRequest } from 'next/server';
import { usesSupabaseAuth } from '@/backend/src/auth/supabase-auth';
import { supabaseAuthRoute } from '@/lib/supabase/auth-routes';
import { authFailure } from '@/lib/auth/failure';
import { localized } from '@/lib/server/request-lang';

async function handle(request: NextRequest) {
  if (!usesSupabaseAuth()) return authFailure('google-indisponible');
  return supabaseAuthRoute(request, 'google');
}

export const POST = localized(handle);
