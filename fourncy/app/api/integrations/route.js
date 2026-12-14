import { admin, encrypt, getUser } from '@/lib/server';
const FORNECEDORES = ['cj', 'hayamax', 'atacado_barato'];

export async function GET(req) {
  const user = await getUser(req);
  if (!user) return Response.json({ error: 'Entre na sua conta.' }, { status: 401 });
  const { data } = await admin().from('integrations').select('provider,status').eq('user_id', user.id);
  return Response.json(data || []);
}
export async function POST(req) {
  const user = await getUser(req);
  if (!user) return Response.json({ error: 'Entre na sua conta.' }, { status: 401 });
  const { provider, partnerId, apiKey } = await req.json();
  if (![...FORNECEDORES, 'shopee'].includes(provider) || !apiKey || (provider === 'shopee' && !partnerId))
    return Response.json({ error: 'Preencha todos os campos.' }, { status: 400 });
  let extra = {}, status = 'nao_testada';
  if (provider === 'cj') {
    const r = await fetch('https://developers.cjdropshipping.com/api2.0/v1/authentication/getAccessToken',
      { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ apiKey }) });
    const d = await r.json().catch(() => ({}));
    if (!d.result) return Response.json({ error: `A CJ recusou a chave: ${d.message || r.status}` }, { status: 400 });
    extra = d.data; status = 'conectada';
  }
  const { error } = await admin().from('integrations').upsert(
    { user_id: user.id, provider, secret: encrypt(JSON.stringify({ partnerId, apiKey, ...extra })), status },
    { onConflict: 'user_id,provider' });
  if (error) return Response.json({ error: 'Não foi possível salvar.' }, { status: 500 });
  return Response.json({ ok: true });
}

export async function DELETE(req) {
  const user = await getUser(req);
  if (!user) return Response.json({ error: 'Entre na sua conta.' }, { status: 401 });
  const provider = new URL(req.url).searchParams.get('provider');
  const { error } = await admin().from('integrations').delete().eq('user_id', user.id).eq('provider', provider);
  return Response.json(error ? { error: 'Não foi possível desconectar.' } : { ok: true });
}
