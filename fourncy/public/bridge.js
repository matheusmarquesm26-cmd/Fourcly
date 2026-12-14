// Liga o HTML original ao Supabase e às rotas do servidor
(async function (H) {
  const sb = supabase.createClient(window.FC.url, window.FC.key);
  const ID = { ml: 'mercado_livre', sp: 'shopee', cj: 'cj', hy: 'hayamax', ab: 'atacado_barato' };
  let acct = null;
  const toAcct = (u) => u && { email: u.email, name: u.user_metadata.name || u.email.split('@')[0] };

  async function api(url, method = 'GET', body) {
    const { data } = await sb.auth.getSession();
    const r = await fetch(url, { method, body: body && JSON.stringify(body), headers: { authorization: `Bearer ${data.session?.access_token}` } });
    return r.json().catch(() => ({ error: 'Erro no servidor.' }));
  }
  async function sync() {
    const list = await api('/api/integrations');
    if (!Array.isArray(list)) return H.toast(list.error);
    for (const k in ID) H.state.conn[k] = list.some((c) => c.provider === ID[k]);
    H.state.conn.tt = false;
    H.state.ok = {};
    for (const k in ID) H.state.ok[k] = list.some((c) => c.provider === ID[k] && c.status === 'conectada');
    H.save(); H.rerender(); H.refresh();
  }

  H.auth = {
    async create(name, email, password) {
      const { data, error } = await sb.auth.signUp({ email, password, options: { data: { name } } });
      if (error) return { err: error.message };
      if (!data.session) return { err: 'Conta criada. Confirme pelo link no seu e-mail e depois entre.' };
      await H.data.load(sb);
      return { acct: (acct = toAcct(data.user)) };
    },
    async login(email, password) {
      const { data, error } = await sb.auth.signInWithPassword({ email, password });
      if (error) return { err: 'E-mail ou senha incorretos, ou e-mail não confirmado.' };
      await H.data.load(sb);
      return { acct: (acct = toAcct(data.user)) };
    },
    session(email, remember) {
      localStorage.setItem('fc-temp', remember ? '' : '1');
      sessionStorage.setItem('fc-alive', '1');
      setTimeout(sync, 0);
    },
    current: () => acct,
    async logout() { await sb.auth.signOut(); location.hash = ''; location.reload(); },
    rename(email, name) { sb.auth.updateUser({ data: { name } }); },
  };

  async function saveKey(id, apiKey, partnerId) {
    const r = await api('/api/integrations', 'POST', { provider: ID[id], apiKey, partnerId });
    if (r.error) return H.toast(r.error);
    await sync();
    if (id === 'sp') { const s = await api('/api/shopee', 'POST'); return s.url ? (location.href = s.url) : H.toast(s.error); }
    H.toast(id === 'cj' ? 'CJ conectada.' : 'Chave salva. Não há teste para este fornecedor.');
  }

  // fase de captura: substitui a conexão simulada
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-on],[data-oauth],[data-off]');
    if (!b) return;
    e.stopPropagation();
    const { on, oauth, off } = b.dataset;
    const id = on || oauth || off;
    if (!ID[id]) return H.toast('TikTok Shop: em breve.');
    if (off) { const r = await api(`/api/integrations?provider=${ID[id]}`, 'DELETE'); return r.error ? H.toast(r.error) : sync(); }
    if (oauth) { const r = await api('/api/ml', 'POST'); return r.url ? (location.href = r.url) : H.toast(r.error); }
    const key = document.getElementById('k-' + id).value.trim();
    if (!key) return H.toast('Insira sua API Key.');
    if (id !== 'sp') return saveKey(id, key);
    H.modal({ title: 'Partner ID da Shopee', ok: 'Salvar', body: '<div class="fld"><input name="pid" aria-label="Partner ID" placeholder="Partner ID" required></div>',
      onOk(f) { saveKey(id, key, f.get('pid').trim()); } });
  }, true);

  const { data } = await sb.auth.getSession();
  if (data.session && localStorage.getItem('fc-temp') && !sessionStorage.getItem('fc-alive')) await sb.auth.signOut();
  else acct = toAcct(data.session?.user);
  if (acct) { await H.data.load(sb); H.boot(acct); await sync(); } else H.authScreen();

  const ml = new URLSearchParams(location.search).get('ml');
  if (ml) H.toast(ml === 'ok' ? 'Mercado Livre conectado.' : 'Não foi possível conectar o Mercado Livre.');
  const sp = new URLSearchParams(location.search).get('sp');
  if (sp) H.toast(sp === 'ok' ? 'Shopee conectada.' : 'Não foi possível autorizar a Shopee.');

  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-sync]');
    if (!b) return;
    b.disabled = true;
    const r = await api('/api/sync', 'POST');
    if (r.error || r.errors?.length) { b.disabled = false; return H.toast(r.error || r.errors.join(' | ')); }
    location.reload();
  });
})(Hub);
