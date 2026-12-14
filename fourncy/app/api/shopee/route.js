import { cookies } from 'next/headers';
import { getUser, encrypt, decrypt } from '@/lib/server';
import { load, save, shopeeUrl, shopeeToken } from '@/lib/market';

export async function POST(req) { // leva o vendedor à autorização da loja
  const user = await getUser(req);
  const c = user && await load(user.id, 'shopee');
  if (!c) return Response.json({ error: 'Salve o Partner ID e a Key primeiro.' }, { status: 400 });
  (await cookies()).set('sp', encrypt(user.id), { httpOnly: true, secure: true, sameSite: 'lax', maxAge: 600, path: '/' });
  const redirect = new URL('/api/shopee', req.url).toString();
  return Response.json({ url: shopeeUrl(c, '/api/v2/shop/auth_partner', { redirect }) });
}
export async function GET(req) {
  const p = new URL(req.url).searchParams;
  try {
    const uid = decrypt((await cookies()).get('sp').value);
    const c = await load(uid, 'shopee');
    const shop_id = +p.get('shop_id');
    const t = await shopeeToken(c, '/api/v2/auth/token/get', { code: p.get('code'), shop_id });
    await save(uid, 'shopee', { ...c, shop_id, access_token: t.access_token, refresh_token: t.refresh_token });
    return Response.redirect(new URL('/?sp=ok', req.url));
  } catch { return Response.redirect(new URL('/?sp=erro', req.url)); }
}
