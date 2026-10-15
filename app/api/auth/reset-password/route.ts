import { NextRequest, NextResponse } from 'next/server';
import { usesSupabaseAuth } from '@/backend/src/auth/supabase-auth';
import { supabaseAuthRoute } from '@/lib/supabase/auth-routes';

/** Définit le nouveau mot de passe depuis la session ouverte par le lien reçu (#24). */
export async function POST(request: NextRequest) {
  if (!usesSupabaseAuth()) {
    return NextResponse.json({ message: "La réinitialisation par e-mail n'est pas disponible dans ce mode." }, { status: 503 });
  }
  return supabaseAuthRoute(request, 'reset-password');
}
