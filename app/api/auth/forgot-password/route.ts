import { NextRequest, NextResponse } from 'next/server';
import { usesSupabaseAuth } from '@/backend/src/auth/supabase-auth';
import { supabaseAuthRoute } from '@/lib/supabase/auth-routes';

/** Envoie un lien de réinitialisation (#24). Le mode démo n'envoie pas d'e-mail. */
export async function POST(request: NextRequest) {
  if (!usesSupabaseAuth()) {
    return NextResponse.json({ message: "La réinitialisation par e-mail n'est pas disponible dans ce mode." }, { status: 503 });
  }
  return supabaseAuthRoute(request, 'forgot-password');
}
