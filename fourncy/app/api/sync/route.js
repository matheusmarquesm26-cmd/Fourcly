import { admin, getUser } from '@/lib/server';
import { load, save, json, shopeeUrl, shopeeToken } from '@/lib/market';

async function mercadoLivre(uid) {
  const c = await load(uid, 'mercado_livre');
  if (!c) return [];
  const t = await json('https://api.mercadolibre.com/oauth/token', { method: 'POST', body: new URLSearchParams({
    grant_type: 'refresh_token', client_id: process.env.ML_CLIENT_ID, client_secret: process.env.ML_CLIENT_SECRET, refresh_token: c.refresh_token }) });
  await save(uid, 'mercado_livre', t); // o refresh token muda a cada uso
  const d = await json(`https://api.mercadolibre.com/orders/search?seller=${t.user_id}&sort=date_desc`,
    { headers: { authorization: `Bearer ${t.access_token}` } });
  return d.results.flatMap((o) => o.order_items.map((i) => ({ external_id: `ML-${o.id}-${i.item.id}`, channel: 'ml',
    customer: o.buyer?.nickname || '', sku: i.item.seller_sku, item: `ml-${i.item.id}`, name: i.item.title, qty: i.quantity,
    price: i.unit_price, created_at: o.date_created, status: { paid: 'Pago', cancelled: 'Cancelado' }[o.status] || 'Pendente' })));
}

async function shopee(uid) {
  const c = await load(uid, 'shopee');
  if (!c?.refresh_token) return [];
  const t = await shopeeToken(c, '/api/v2/auth/access_token/get', { refresh_token: c.refresh_token, shop_id: c.shop_id });
  const n = { ...c, access_token: t.access_token, refresh_token: t.refresh_token };
  await save(uid, 'shopee', n);
  const now = Math.floor(Date.now() / 1000);
  const list = await json(shopeeUrl(n, '/api/v2/order/get_order_list',
    { time_range_field: 'create_time', time_from: now - 14 * 86400, time_to: now, page_size: 50 }, true));
  const sns = list.response.order_list.map((o) => o.order_sn);
  if (!sns.length) return [];
  const d = await json(shopeeUrl(n, '/api/v2/order/get_order_detail',
    { order_sn_list: sns.join(','), response_optional_fields: 'item_list,buyer_username' }, true));
  const map = { UNPAID: 'Pendente', CANCELLED: 'Cancelado', SHIPPED: 'Enviado', COMPLETED: 'Entregue' };
  return d.response.order_list.flatMap((o) => o.item_list.map((i) => ({ external_id: `SP-${o.order_sn}-${i.item_id}-${i.model_id}`,
    channel: 'sp', customer: o.buyer_username || '', sku: i.item_sku, item: `sp-${i.item_id}`, name: i.item_name,
    qty: i.model_quantity_purchased, price: i.model_discounted_price,
    created_at: new Date(o.create_time * 1000).toISOString(), status: map[o.order_status] || 'Pago' })));
}

export async function POST(req) {
  const user = await getUser(req);
  if (!user) return Response.json({ error: 'Entre na sua conta.' }, { status: 401 });
  const db = admin(), errors = [];
  let total = 0;
  for (const [label, fn] of [['Mercado Livre', mercadoLivre], ['Shopee', shopee]]) {
    try {
      const rows = await fn(user.id);
      for (const { sku, item, name, ...o } of rows) {
        const { data: found } = sku ? await db.from('products').select('id').match({ user_id: user.id, sku }).limit(1) : { data: [] };
        const pid = found?.[0]?.id || `${user.id}-${item}`;
        if (!found?.length) await db.from('products').upsert({ id: pid, user_id: user.id, name, sku: sku || '', price: o.price },
          { onConflict: 'id', ignoreDuplicates: true });
        const { error } = await db.from('orders').upsert({ ...o, user_id: user.id, product_id: pid, product_name: name },
          { onConflict: 'user_id,external_id', ignoreDuplicates: o.status !== 'Cancelado' });
        if (error) throw error;
      }
      total += rows.length;
    } catch (e) { errors.push(`${label}: ${e.message}`); }
  }
  return Response.json({ total, errors });
}
