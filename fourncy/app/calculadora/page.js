'use client';
import { useEffect, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { precoShopee } from '@/lib/price';

let client;
const sb = () => client ||= createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
const brl = (n) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const fields = (e) => { e.preventDefault(); return Object.fromEntries(new FormData(e.target)); };

export default function Home() {
  const [session, setSession] = useState(null);
  const [conns, setConns] = useState([]);
  const [products, setProducts] = useState([]);
  const [markup, setMarkup] = useState(1.4);
  const [cpf, setCpf] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    sb().auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = sb().auth.onAuthStateChange((_, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => { if (session) load(); }, [session?.user.id]);

  const api = (url, body) => fetch(url, { method: body ? 'POST' : 'GET', body: body && JSON.stringify(body),
    headers: { authorization: `Bearer ${session.access_token}` } }).then((r) => r.json());
  async function load() {
    const list = await api('/api/integrations');
    setConns(Array.isArray(list) ? list : []);
    const { data } = await sb().from('products').select('*').order('name');
    setProducts(data || []);
  }
  async function login(e) {
    const signup = e.nativeEvent.submitter.value === 'novo';
    const f = fields(e);
    const { error } = await sb().auth[signup ? 'signUp' : 'signInWithPassword'](f);
    setMsg(error ? error.message : signup ? 'Conta criada. Confira seu e-mail.' : '');
  }
  async function connect(e) {
    const form = e.target;
    const r = await api('/api/integrations', fields(e));
    setMsg(r.error || 'Chave salva. A conexão ainda não foi testada.');
    if (r.ok) { form.reset(); load(); }
  }
  async function addProduct(e) {
    const form = e.target;
    const f = fields(e);
    const { error } = await sb().from('products').insert({ name: f.name, cost: +f.cost, shipping: +f.shipping, stock: +f.stock });
    setMsg(error ? 'Não foi possível salvar o produto.' : 'Produto salvo.');
    if (!error) { form.reset(); load(); }
  }

  if (!session) return (
    <main style={{ maxWidth: 420 }}>
      <h1>Fourncy.IA</h1><p>Seus fornecedores e marketplaces em um só lugar.</p>
      <form onSubmit={login}>
        <input name="email" type="email" placeholder="E-mail" required />
        <input name="password" type="password" placeholder="Senha" minLength={6} required />
        <button value="entrar">Entrar</button><button value="novo">Criar conta</button>
      </form>
      <p role="status">{msg}</p>
    </main>
  );

  return (
    <main>
      <h1>Fourncy.IA</h1>
      <p role="status">{msg}</p>
      <div className="hub">
        <section className="blue">
          <h2>Marketplaces</h2>
          <button onClick={async () => { const r = await api('/api/ml', {}); r.url ? location.href = r.url : setMsg(r.error); }}>
            Conectar Mercado Livre via OAuth
          </button>
          <p>TikTok Shop: em breve.</p>
          <p>Conectadas: {conns.map((c) => `${c.provider} (${c.status.replace('_', ' ')})`).join(', ') || 'nenhuma ainda'}</p>
        </section>
        <section className="violet">
          <h2>Chaves de API</h2>
          <form onSubmit={connect}>
            <select name="provider"><option value="shopee">Shopee</option><option value="hayamax">Hayamax</option><option value="cj">CJ</option><option value="atacado_barato">Atacado Barato</option></select>
            <input name="partnerId" placeholder="Partner ID (só Shopee)" />
            <input name="apiKey" type="password" placeholder="API Key" required autoComplete="off" />
            <button>Salvar chave</button>
          </form>
        </section>
      </div>
      <section>
        <h2>Produtos e preço na Shopee</h2>
        <form onSubmit={addProduct}>
          <input name="name" placeholder="Nome do produto" required />
          <input name="cost" type="number" step="0.01" min="0" placeholder="Custo (R$)" required />
          <input name="shipping" type="number" step="0.01" min="0" placeholder="Frete (R$)" required />
          <input name="stock" type="number" min="0" placeholder="Estoque" required />
          <button>Salvar produto</button>
        </form>
        <label>Markup <input type="number" step="0.05" min="1" value={markup} onChange={(e) => setMarkup(+e.target.value)} /></label>
        <label><input type="checkbox" style={{ width: 'auto' }} checked={cpf} onChange={(e) => setCpf(e.target.checked)} /> Vendo como CPF com mais de 450 pedidos em 90 dias (+R$ 3)</label>
        <div className="scroll"><table>
          <thead><tr><th>Produto</th><th>Custo</th><th>Estoque</th><th>Preço de venda</th><th>Lucro</th></tr></thead>
          <tbody>{products.map((p) => { const r = precoShopee(+p.cost, +p.shipping, markup, cpf ? 3 : 0); return (
            <tr key={p.id}><td>{p.name}</td><td>{brl(+p.cost)}</td><td>{p.stock || 'Sem estoque'}</td><td>{brl(r.preco)}</td><td>{brl(r.lucro)}</td></tr>); })}</tbody>
        </table></div>
      </section>
      <button style={{ marginTop: 16 }} onClick={() => sb().auth.signOut()}>Sair</button>
    </main>
  );
}
