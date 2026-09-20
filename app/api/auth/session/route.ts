import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/server';

export async function GET() {
  const user = await getSession();
  return NextResponse.json({ user });
}
