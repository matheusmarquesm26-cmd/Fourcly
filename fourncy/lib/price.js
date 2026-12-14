// Política de comissão Shopee vigente desde 01/10/2026. Confira na Central do Vendedor.
const FAIXAS = [
  { min: 0, max: 79.99, pct: 0.20, fixo: 4.5 },
  { min: 80, max: 99.99, pct: 0.14, fixo: 16 },
  { min: 100, max: 199.99, pct: 0.14, fixo: 20 },
  { min: 200, max: Infinity, pct: 0.14, fixo: 26 },
];
export function precoShopee(custo, frete, markup = 1.4, extra = 0) {
  for (const f of FAIXAS) {
    const bruto = ((custo + frete) * markup + f.fixo + extra) / (1 - f.pct);
    const preco = Math.ceil(Math.max(f.min, bruto) * 100) / 100;
    if (preco <= f.max) return { preco, lucro: preco * (1 - f.pct) - f.fixo - extra - custo - frete };
  }
}
