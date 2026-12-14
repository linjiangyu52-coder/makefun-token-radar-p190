'use strict';
/* Dormant Giants dashboard. Data arrives as compact arrays from data.js:
   [rank,name,slug,category,chains,tvl,change7d,implied,low,high,multiple,
    confidence,farmScore,watchlist,compRatio,compCount] */
const R = window.RADAR;
const rows = R.rows.map((a) => ({
  rank: a[0], name: a[1], slug: a[2], cat: a[3], chains: a[4], tvl: a[5],
  chg: a[6], val: a[7], lo: a[8], hi: a[9], mult: a[10], conf: a[11],
  farm: a[12], watch: !!a[13], ratio: a[14], comps: a[15], signal: a[16] || '',
}));
const $ = (id) => document.getElementById(id);
const money = (v) => v >= 1e9 ? '$' + (v / 1e9).toFixed(2) + 'B'
  : v >= 1e6 ? '$' + (v / 1e6).toFixed(v >= 1e8 ? 0 : 1) + 'M'
  : v >= 1e3 ? '$' + (v / 1e3).toFixed(0) + 'K' : '$' + v;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const maxHi = Math.max(...rows.map((r) => r.hi));
const logPos = (v) => (Math.log10(Math.max(v, 1e5)) - 5) / (Math.log10(maxHi) - 5) * 100;

const totalVal = rows.reduce((s, r) => s + r.val, 0);
const totalTvl = rows.reduce((s, r) => s + r.tvl, 0);
$('stats').innerHTML = [
  [rows.length, 'pre-token protocols'],
  [R.watch, 'on the $50M watchlist'],
  [money(totalVal), 'combined implied value'],
  [money(totalTvl), 'TVL waiting on a token'],
  [R.asOf, 'snapshot date'],
].map(([v, l]) => `<div class="stat"><b>${v}</b><span>${l}</span></div>`).join('');
$('m-pool').textContent =
  `${rows.length} protocols that record no token and are not a wrapped, staked or bridged ` +
  `product of one that trades — the ${R.watch} watchlist names (TVL ≥ $50M) plus every smaller ` +
  `qualifier down to $5M. "Records no token" is DefiLlama's record, not proof none exists.`;

const cats = [...new Set(rows.map((r) => r.cat))].sort();
$('cat').innerHTML = '<option value="">All categories</option>' +
  cats.map((c) => `<option>${esc(c)}</option>`).join('');

const FARM_ACTION = {
  'Lending': 'supply a blue-chip asset and borrow a small amount against it, then repay and repeat weekly',
  'Dexs': 'provide liquidity in a major pair and route a few real swaps through the pool each week',
  'Yield': 'deposit into a core vault and let it compound, topping up after any points announcement',
  'Yield Aggregator': 'deposit into a core vault and let it compound, topping up after any points announcement',
  'Derivatives': 'open small, fully-collateralised positions and close them cleanly rather than chasing volume',
  'RWA': 'complete any identity checks early and hold a small position in the flagship product',
  'Restaking': 'restake a modest amount through the native flow and keep it parked through snapshot windows',
  'Basis Trading': 'hold the delta-neutral position through a full funding cycle instead of flipping in and out',
  'Risk Curators': 'allocate to a curated vault and stay through at least one full rebalancing cycle',
  'CDP': 'mint a small amount of the stablecoin against over-collateral and keep the position healthy',
  'Onchain Capital Allocator': 'deposit into the flagship strategy and leave it untouched through a full epoch',
  'Liquidity Manager': 'place a narrow-range position in a busy pair and rebalance it when it drifts out of range',
  'Chain': 'bridge a small amount in, use two or three native apps, and keep a balance on the chain',
};
function farmSteps(r) {
  const action = FARM_ACTION[r.cat] || 'use the core product with real size, not dust, and repeat weekly';
  const firstChain = r.chains.split(' · ')[0] || 'its home chain';
  return [
    `Start on ${firstChain}: get a working balance there first — activity only counts where ${esc(r.name)}'s TVL actually sits (${esc(r.chains)}).`,
    `Core action: ${action}. Size it like a real user; sybil-style dust wallets are filtered first.`,
    'Stay 60–90 days, topping up a little every two weeks. Duration and loyalty beat a one-weekend blitz in every snapshot design so far.',
    `Cover the social layer: follow ${esc(r.name)}'s official channels and finish any quests or testnet tasks it publishes.`,
    'Watch the pre-launch signals: a points program, a foundation announcement or a governance forum usually precedes the token by weeks.',
    'Cap exposure at money you can leave locked, use a fresh wallet you control, and revoke approvals you no longer need.',
  ];
}
function verdict(r) {
  if (r.farm >= 75) return `High farm priority: ${money(r.val)} of implied value spread over ${money(r.tvl)} of TVL is uncrowded, and the ${r.conf}-grade comps make the band believable.`;
  if (r.farm >= 55) return `Worth a steady position: solid value density, but ${r.tvl >= 5e8 ? 'the crowd is already here, so size and duration matter more than speed' : 'keep size modest until a points program confirms the direction'}.`;
  if (r.conf === 'C') return `Speculative: only ${r.comps} token-bearing peers price this category, so treat ${money(r.val)} as a wide guess (${money(r.lo)}–${money(r.hi)}), not a target.`;
  return `Patient money only: the implied value is real but thin per dollar of TVL; farm it with spare capital, not core capital.`;
}
let selected = rows[0];
function renderDetail(r) {
  selected = r;
  document.querySelectorAll('#rows tr').forEach((tr) =>
    tr.classList.toggle('sel', tr.dataset.slug === r.slug));
  const chg = r.chg === null ? 'unreported' : (r.chg >= 0 ? '+' : '') + r.chg.toFixed(1) + '%';
  $('detail').innerHTML = `
    <h2>#${r.rank} ${esc(r.name)}${r.watch ? ' <span class="chip">watchlist</span>' : ''}</h2>
    <div class="where">${esc(r.cat)} · ${esc(r.chains)}<br><span class="chip">${esc(r.signal)}</span></div>
    <div class="kpis">
      <div class="kpi"><b>${money(r.val)}</b><span>implied value</span></div>
      <div class="kpi"><b>${money(r.lo)}–${money(r.hi)}</b><span>uncertainty band</span></div>
      <div class="kpi"><b>${money(r.tvl)}</b><span>TVL · 7d ${chg}</span></div>
      <div class="kpi"><b>${r.farm}/100</b><span>farm score</span></div>
      <div class="kpi"><b>${r.mult.toFixed(2)}×</b><span>implied / TVL</span></div>
      <div class="kpi"><b>${r.conf}</b><span>confidence · ${r.comps} peers</span></div>
    </div>
    <div class="verdict">${verdict(r)}</div>
    <h3>How the number is built</h3>
    <p class="why">Token-bearing ${esc(r.cat)} protocols trade at a median market cap of
    ${r.ratio.toFixed(2)}× TVL (${r.comps} peers${r.comps < 4 ? ', shrunk toward the global median because the set is thin' : ''}).
    Applied to ${money(r.tvl)} of TVL, then size-dampened, momentum- and maturity-adjusted,
    that gives ${money(r.val)}. The band is the category's interquartile range run through
    the same adjustments — if the true multiple lands outside it, the rank, not just the
    number, should move.</p>
    <h3>Farm plan</h3>
    <ol>${farmSteps(r).map((s) => `<li>${s}</li>`).join('')}</ol>
    <h3>What would change my mind</h3>
    <p class="why">${r.chg !== null && r.chg < -10
      ? `TVL fell ${Math.abs(r.chg).toFixed(1)}% in seven days: if that bleed continues, the implied value falls with it and the farm score is stale.`
      : `A token announcement with a tiny community allocation, a security incident, or TVL migrating to a versioned successor would each cut this rank sharply.`}</p>`;
}
function currentList() {
  const q = $('q').value.trim().toLowerCase();
  let list = rows.filter((r) =>
    (!$('cat').value || r.cat === $('cat').value) &&
    (!$('conf').value || r.conf === $('conf').value) &&
    (!$('watchOnly').checked || r.watch) &&
    (!q || (r.name + ' ' + r.cat + ' ' + r.chains).toLowerCase().includes(q)));
  const key = { rank: (r) => r.rank, farm: (r) => -r.farm, tvl: (r) => -r.tvl,
    mom: (r) => -(r.chg ?? -999), density: (r) => -r.mult }[$('sort').value];
  return list.sort((a, b) => key(a) - key(b));
}
function render() {
  const list = currentList();
  $('count').textContent = `${list.length} of ${rows.length} shown`;
  $('rows').innerHTML = list.map((r) => {
    const chg = r.chg === null ? '<span class="flat">—</span>'
      : `<span class="${r.chg >= 0 ? 'up' : 'down'}">${r.chg >= 0 ? '+' : ''}${r.chg.toFixed(1)}%</span>`;
    return `<tr data-slug="${esc(r.slug)}" class="${selected && r.slug === selected.slug ? 'sel' : ''}">
      <td class="num rank">${r.rank}</td>
      <td><span class="name">${esc(r.name)}</span>${r.watch ? '<span class="watch">WATCHLIST</span>' : ''}
          <div class="chains">${esc(r.chains)}</div></td>
      <td><span class="chip">${esc(r.cat)}</span></td>
      <td class="num">${money(r.tvl)}</td>
      <td class="num">${chg}</td>
      <td class="bandcol"><span class="bandval">${money(r.val)}</span>
        <div class="bandtrack"><div class="bandfill" style="left:${logPos(r.lo)}%;width:${Math.max(1.5, logPos(r.hi) - logPos(r.lo))}%"></div>
        <div class="banddot" style="left:${logPos(r.val)}%"></div></div>
        <div class="bandends"><span>${money(r.lo)}</span><span>${money(r.hi)}</span></div></td>
      <td class="num">${r.mult.toFixed(2)}×</td>
      <td><span class="conf conf${r.conf}">${r.conf}</span></td>
      <td class="num"><span class="farm">${r.farm}</span>
        <div class="farmbar"><i style="width:${r.farm}%"></i></div></td></tr>`;
  }).join('') || '<tr><td colspan="9">No protocol matches those filters.</td></tr>';
  document.querySelectorAll('#rows tr[data-slug]').forEach((tr) =>
    tr.addEventListener('click', () => renderDetail(rows.find((r) => r.slug === tr.dataset.slug))));
  $('foot').textContent =
    'Implied value is this radar\u2019s claim, not a prediction that a token will launch. ' +
    'Bands and confidence grades exist so a reader can see which ranks are sturdy and which are guesses. ' +
    'Click any row for its farm plan.';
}
/* Deep links, also used for the three screenshots:
   ?cat=Lending  ?watch=1  ?sort=farm  ?slug=<protocol>  ?q=<text> */
const params = new URLSearchParams(location.search);
if (params.get('cat')) $('cat').value = params.get('cat');
if (params.get('conf')) $('conf').value = params.get('conf');
if (params.get('sort')) $('sort').value = params.get('sort');
if (params.get('q')) $('q').value = params.get('q');
if (params.get('watch')) $('watchOnly').checked = true;
['q', 'cat', 'conf', 'sort', 'watchOnly'].forEach((id) =>
  $(id).addEventListener('input', render));
render();
renderDetail(rows.find((r) => r.slug === params.get('slug')) || rows[0]);
