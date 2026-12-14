import crypto from 'crypto';
import { admin, encrypt, decrypt } from './server';

export async function load(uid, provider) {
  const { data } = await admin().from('integrations').select('secret').match({ user_id: uid, provider }).maybeSingle();
  return data && JSON.parse(decrypt(data.secret));
}
export const save = (uid, provider, value, status = 'conectada') => admin().from('integrations')
  .upsert({ user_id: uid, provider, secret: encrypt(JSON.stringify(value)), status }, { onConflict: 'user_id,provider' });

export async function json(url, init) {
  const r = await fetch(url, { ...init, cache: 'no-store' });
  const d = await r.json();
  if (!r.ok || d.error) throw new Error(d.message || d.error || `Erro ${r.status}`);
  return d;
}
const HOST = () => process.env.SHOPEE_HOST || 'https://partner.shopeemobile.com';
export function shopeeUrl(c, path, extra = {}, shop) {
  const ts = Math.floor(Date.now() / 1000);
  const base = `${c.partnerId}${path}${ts}` + (shop ? `${c.access_token}${c.shop_id}` : '');
  const sign = crypto.createHmac('sha256', c.apiKey).update(base).digest('hex');
  const auth = shop ? { access_token: c.access_token, shop_id: c.shop_id } : {};
  return `${HOST()}${path}?${new URLSearchParams({ partner_id: c.partnerId, timestamp: ts, sign, ...auth, ...extra })}`;
}
export const shopeeToken = (c, path, body) => json(shopeeUrl(c, path), { method: 'POST',
  headers: { 'content-type': 'application/json' }, body: JSON.stringify({ partner_id: +c.partnerId, ...body }) });
