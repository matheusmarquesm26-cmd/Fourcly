// Dados reais: produtos, pedidos, automações, ajustes e equipe no Supabase
(function (H) {
  const PAID = ['Pago', 'Enviado', 'Entregue'];
  let sb, saved = {}, seen = { products: {}, orders: {} }, queue = Promise.resolve();

  const pRow = (p) => ({ id: p.id, name: p.n, sku: p.sku || '', category: p.cat || '', price: +p.p || 0, stock: +p.stock || 0 });
  const oRow = (o) => ({ external_id: o.id, customer: o.cust, product_id: o.pid, product_name: o.n, qty: o.qty,
    price: o.price, channel: o.ch, status: o.s, created_at: new Date(o.t).toISOString() });
  const product = (r) => ({ id: r.id, n: r.name, sku: r.sku || '', cat: r.category || '', p: +r.price, stock: r.stock, mine: true, st: '' });

  // vendas da semana e da anterior, calculadas a partir dos pedidos
  function stats() {
    const day = (t) => new Date(t).setHours(0, 0, 0, 0);
    const now = H.days.map(day);
    const prev = H.days.map((d) => day(new Date(d.getFullYear(), d.getMonth(), d.getDate() - 7)));
    for (const p of H.base) {
      const zero = () => ({ ml: 0, tt: 0, sp: 0 });
      Object.assign(p, { u: zero(), pv: zero(), r: zero(), pr: zero(), d: Array(7).fill(0), pd: Array(7).fill(0),
        dv: { ml: Array(7).fill(0), tt: Array(7).fill(0), sp: Array(7).fill(0) } });
      for (const o of H.orders) {
        const status = H.state.os[o.id] || o.s;
        if (o.pid !== p.id || !PAID.includes(status)) continue;
        const v = o.qty * o.price, i = now.indexOf(day(o.t)), j = prev.indexOf(day(o.t));
        if (i >= 0) { p.u[o.ch] += o.qty; p.r[o.ch] += v; p.dv[o.ch][i] += v; }
        if (j >= 0) { p.pv[o.ch] += o.qty; p.pr[o.ch] += v; p.pd[j] += v; }
      }
    }
  }

  async function check(q) {
    const { data, error } = await q;
    if (error) throw error;
    return data;
  }
  async function write(table, rows, conflict) {
    const changed = rows.filter((r) => seen[table][r[conflict.key]] !== JSON.stringify(r));
    if (!changed.length) return;
    await check(sb.from(table).upsert(changed, { onConflict: conflict.on }));
    changed.forEach((r) => (seen[table][r[conflict.key]] = JSON.stringify(r)));
  }

  const loadState = H.loadState;
  H.loadState = (acct) => {
    localStorage.removeItem('fourncy-hub-v4:' + acct.email);
    loadState(acct);
    Object.assign(H.state, saved);
    stats();
  };

  H.save = () => {
    const s = H.state;
    H.base = H.products();
    H.orders.forEach((o) => (o.s = s.os[o.id] || o.s));
    const removed = [...s.del];
    Object.assign(s, { extra: [], ed: {}, del: [], os: {} });
    stats();
    const products = H.base.map(pRow), orders = H.orders.map(oRow);
    const data = { auto: s.auto, set: s.set, team: s.team, log: s.log };
    saved = data;
    queue = queue.then(async () => {
      if (removed.length) await check(sb.from('products').delete().in('id', removed));
      await write('products', products, { key: 'id', on: 'id' });
      await write('orders', orders, { key: 'external_id', on: 'user_id,external_id' });
      await check(sb.from('user_state').upsert({ data }, { onConflict: 'user_id' }));
    }).catch(() => H.toast('Não foi possível salvar. Recarregue e tente de novo.'));
  };

  H.data = {
    async load(client) {
      sb = client;
      const [ps, os, st] = await Promise.all([
        check(sb.from('products').select('*')),
        check(sb.from('orders').select('*').order('created_at', { ascending: false })),
        check(sb.from('user_state').select('data')),
      ]);
      H.base = ps.map(product);
      H.orders = os.map((r) => ({ id: r.external_id || r.id, cust: r.customer || '', pid: r.product_id, n: r.product_name || '',
        qty: r.qty, price: +r.price, ch: r.channel, s: r.status === 'novo' ? 'Pendente' : r.status, t: Date.parse(r.created_at) }));
      seen = { products: {}, orders: {} };
      H.base.forEach((p) => (seen.products[p.id] = JSON.stringify(pRow(p))));
      H.orders.forEach((o) => (seen.orders[o.id] = JSON.stringify(oRow(o))));
      saved = st[0]?.data || {};
    },
  };

  H.active = () => H.KEYS;
  H.orderList = () => H.orders.map((o) => ({ ...o })).sort((a, b) => b.t - a.t);
  H.reset = () => {};

  const note = (view, html) => { const render = H.views[view].render; H.views[view].render = () => render() + html; };
  note('ped', '<button class="btn pri fit" data-neworder style="margin-top:12px">+ Novo pedido</button> <button class="btn off fit" data-sync style="margin-top:12px">Sincronizar pedidos</button>');
  note('team', '<p class="note">A lista é salva na sua conta, mas ainda não libera login para os membros.</p>');

  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-neworder]')) return;
    const list = H.base;
    if (!list.length) return H.toast('Cadastre um produto primeiro.');
    const opts = list.map((p) => `<option value="${H.esc(p.id)}">${H.esc(p.n)}</option>`).join('');
    H.modal({ title: 'Novo pedido', ok: 'Adicionar', body:
      `<div class="fld"><input name="c" placeholder="Cliente" aria-label="Cliente" required></div>
       <div class="fld"><select name="p" aria-label="Produto">${opts}</select></div>
       <div class="fld"><input name="q" type="number" min="1" step="1" value="1" aria-label="Quantidade" required></div>
       <div class="fld"><select name="ch" aria-label="Canal"><option value="ml">Mercado Livre</option><option value="sp">Shopee</option><option value="tt">TikTok Shop</option></select></div>`,
      onOk(f) {
        const p = list.find((x) => x.id === f.get('p'));
        H.orders.push({ id: 'FN-' + Date.now().toString(36).toUpperCase(), cust: f.get('c').trim(), pid: p.id, n: p.n,
          qty: Math.max(1, +f.get('q')), price: p.p, ch: f.get('ch'), s: 'Pendente', t: Date.now() });
        H.save(); H.rerender(); H.refresh();
      } });
  });
})(Hub);
