export const dynamic = 'force-dynamic';
export function GET() {
  const c = { url: process.env.NEXT_PUBLIC_SUPABASE_URL, key: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY };
  return new Response(`window.FC=${JSON.stringify(c)}`, { headers: { 'content-type': 'application/javascript' } });
}
