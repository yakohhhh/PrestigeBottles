import { NextRequest, NextResponse } from 'next/server';
import { usesSupabaseAuth } from '@/backend/src/auth/supabase-auth';
import { supabaseAuthRoute } from '@/lib/supabase/auth-routes';

export async function POST(request: NextRequest) {
  if (!usesSupabaseAuth()) return NextResponse.json({ message: 'Connexion Google indisponible' }, { status: 503 });
  return supabaseAuthRoute(request, 'google');
}
