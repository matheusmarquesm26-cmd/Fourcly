import crypto from 'crypto';
import { cookies } from 'next/headers';
import { admin, encrypt, decrypt, getUser } from '@/lib/server';

export async function POST(req) { // inicia o OAuth
  const user = await getUser(req);
  if (!user) return Response.json({ error: 'Entre na sua conta.' }, { status: 401 });
  const state = crypto.randomUUID();
  (await cookies()).set('ml', encrypt(JSON.stringify({ state, uid: user.id })),
    { httpOnly: true, secure: true, sameSite: 'lax', maxAge: 600, path: '/' });
  const q = new URLSearchParams({ response_type: 'code', client_id: process.env.ML_CLIENT_ID, redirect_uri: process.env.ML_REDIRECT_URI, state });
  return Response.json({ url: `https://auth.mercadolivre.com.br/authorization?${q}` });
}
export async function GET(req) { // retorno do Mercado Livre
  const p = new URL(req.url).searchParams;
  const back = (r) => Response.redirect(new URL(`/?ml=${r}`, req.url));
  const c = (await cookies()).get('ml')?.value;
  if (!c || !p.get('code')) return back('erro');
  const { state, uid } = JSON.parse(decrypt(c));
  if (state !== p.get('state')) return back('erro');
  const res = await fetch('https://api.mercadolibre.com/oauth/token', { method: 'POST', body: new URLSearchParams({
    grant_type: 'authorization_code', client_id: process.env.ML_CLIENT_ID, client_secret: process.env.ML_CLIENT_SECRET,
    code: p.get('code'), redirect_uri: process.env.ML_REDIRECT_URI }) });
  if (!res.ok) return back('erro');
  const { error } = await admin().from('integrations').upsert(
    { user_id: uid, provider: 'mercado_livre', secret: encrypt(await res.text()), status: 'conectada' },
    { onConflict: 'user_id,provider' });
  return back(error ? 'erro' : 'ok');
}
