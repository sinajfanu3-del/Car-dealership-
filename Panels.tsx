import { useState, useEffect } from 'react';
import { game } from '../game/game';
import {
  MODEL, SHOPS, conditionOf, marketValue, perfectValue, fmt, repairOptions, applyRepairTo, levelOf, levelXp, levelTitle, xpOf, r10,
  PROPS, SHOWROOM_COST, PARKING_COST, GARAGE_COST, PREMIUM_COST, MAX_LVL, GARAGE_DISCOUNT, MAX_CUSTOMERS, TRAFFIC_BY_SHOWROOM,
  CUST_LABEL, clockStr, type OwnedCar, type RepairOpt,
} from '../game/data';
import { BUS_STOPS } from '../game/layout';
import { U, useUi, useHud, useGame } from './useUi';
import { Modal, Btn, Coin, CondBar, Stat, SettingsPanel } from './kit';

export function Panels() {
  const u = useUi();
  const p = u.panel;
  if (!p) return null;
  const close = () => game.closePanel();
  switch (p.type) {
    case 'computer': return <ComputerPanel tab={p.tab} onClose={close} />;
    case 'market': return <MarketPanel mid={p.mid} onClose={close} />;
    case 'bus': return <BusPanel stopId={p.stopId} onClose={close} />;
    case 'garage': return <GaragePanel onClose={close} />;
    case 'nego': return <NegoPanel cid={p.cid} onClose={close} />;
    case 'pause': return <PausePanel onClose={close} />;
  }
}

/* ------------------------------------------------------------ */
/*  MARKET                                                       */
/* ------------------------------------------------------------ */
function MarketPanel({ mid, onClose }: { mid: string; onClose: () => void }) {
  const { d } = useGame();
  const m = MODEL[mid];
  const st = d.stock[mid];
  if (!st) return <Modal title="Sold" onClose={onClose}><p>This vehicle is no longer available.</p></Modal>;
  const c = conditionOf(st.dmg);
  const mv = marketValue(m, st.dmg);
  const locked = SHOPS[m.shop].premium && !d.up.premium;
  const afford = d.money >= st.price;
  const issues: string[] = [];
  if (st.dmg.glass > 0) issues.push('🪟 Broken windows');
  if (st.dmg.dents > 0.05) issues.push(`🔨 Dented body (${Math.round(st.dmg.dents * 100)}%)`);
  if (st.dmg.scratch > 0.05) issues.push(`✏️ Scratches (${Math.round(st.dmg.scratch * 100)}%)`);
  if (st.dmg.rust > 0.05) issues.push(`🟫 Rust / worn paint (${Math.round(st.dmg.rust * 100)}%)`);
  if (st.dmg.dirt > 0.15) issues.push(`💧 Dirty body (${Math.round(st.dmg.dirt * 100)}%)`);
  return (
    <Modal title={m.name} icon="🚘" onClose={onClose}
      footer={
        <div className="flex flex-col gap-2 sm:flex-row">
          <Btn tone="green" className="flex-1" disabled={!afford || locked} onClick={() => game.buyStock(mid, false)}>Buy for {fmt(st.price)}</Btn>
          <Btn tone="amber" className="flex-1" disabled={!afford || locked} onClick={() => game.buyStock(mid, true)}>Buy & Drive 🚗</Btn>
        </div>
      }>
      <div className="mb-3 flex items-center gap-3">
        <div className="h-14 w-14 rounded-xl border-2 border-white/30 shadow-inner" style={{ background: st.color }} />
        <div>
          <div className="text-sm text-slate-300">{m.cat} • {SHOPS[m.shop].name}</div>
          <div className="text-xs text-slate-400">Top speed ≈ {m.vmax} km/h • Body: {m.body}</div>
        </div>
      </div>
      <CondBar c={c} />
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Stat label="Purchase price" value={<Coin n={st.price} className="text-amber-300" />} />
        <Stat label="Market value (now)" value={<Coin n={mv} />} />
        <Stat label="Value if fully repaired" value={<Coin n={perfectValue(m)} className="text-emerald-300" />} />
        <Stat label="Your balance" value={<Coin n={d.money} className={afford ? 'text-emerald-300' : 'text-rose-400'} />} />
      </div>
      <div className="mt-3 rounded-xl bg-slate-800/70 p-3 text-sm">
        <div className="mb-1 font-bold text-slate-300">Inspection report</div>
        {issues.length === 0 ? <div className="text-emerald-300">✅ No visible damage. Showroom quality.</div> : issues.map((i) => <div key={i} className="text-amber-200">{i}</div>)}
      </div>
      {locked && <div className="mt-3 rounded-xl border border-violet-400/40 bg-violet-500/15 p-3 text-sm text-violet-200">🔒 Luxury vehicles need the <b>Premium License</b> ({fmt(PREMIUM_COST)} coins). Buy it on your office computer → Upgrades.</div>}
      {!afford && !locked && <div className="mt-3 rounded-xl border border-rose-400/40 bg-rose-500/15 p-3 text-sm text-rose-200">Not enough coins — you need {fmt(st.price - d.money)} more.</div>}
    </Modal>
  );
}

/* ------------------------------------------------------------ */
/*  BUS                                                          */
/* ------------------------------------------------------------ */
const STOP_ICON: Record<string, string> = { main: '🏢', used: '🚗', lux: '💎', newc: '✨', garage: '🔧', city: '🏙️', west: '🏘️', north: '⛰️' };
function BusPanel({ stopId, onClose }: { stopId: string; onClose: () => void }) {
  const here = BUS_STOPS.find((s) => s.id === stopId)!;
  return (
    <Modal title={`Bus Stop — ${here.name}`} icon="🚌" onClose={onClose}>
      <p className="mb-3 text-sm text-slate-300">Where do you want to go? A bus will arrive in a few seconds. Walk to it and press <b>E</b> to board.</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {BUS_STOPS.filter((s) => s.id !== stopId).map((s) => (
          <button key={s.id} onClick={() => game.callBus(stopId, s.id)} className="flex items-center gap-3 rounded-xl border border-sky-400/30 bg-slate-800 p-3 text-left transition hover:bg-sky-600/40 active:scale-95">
            <span className="text-2xl">{STOP_ICON[s.id]}</span>
            <span className="font-bold">{s.name}</span>
          </button>
        ))}
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------ */
/*  GARAGE                                                       */
/* ------------------------------------------------------------ */
function GaragePanel({ onClose }: { onClose: () => void }) {
  const { d } = useGame();
  const cars = d.owned.filter((c) => game.inGarage(c.uid));
  const [uid, setUid] = useState<string>(cars[0]?.uid || '');
  const [sel, setSel] = useState<RepairOpt['id'] | ''>('');
  const car = cars.find((c) => c.uid === uid) || cars[0];
  useEffect(() => { setSel(''); }, [uid]);
  return (
    <Modal title="Repair Garage" icon="🔧" onClose={onClose} wide>
      {cars.length === 0 ? (
        <div className="rounded-xl bg-slate-800/70 p-6 text-center text-slate-300">
          <div className="mb-2 text-4xl">🚗💨</div>
          No vehicles in the garage. Drive one of your cars into the garage area (behind your showroom), get out, then use this terminal.
          <div className="mt-2 text-xs text-slate-400">Garage level {d.up.garage} — {Math.round(GARAGE_DISCOUNT[d.up.garage] * 100)}% repair discount.</div>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-[220px_1fr]">
          <div className="space-y-2">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400">Vehicles in garage</div>
            {cars.map((c) => (
              <button key={c.uid} onClick={() => setUid(c.uid)} className={`flex w-full items-center gap-2 rounded-xl border p-2 text-left ${car?.uid === c.uid ? 'border-sky-400 bg-sky-500/20' : 'border-white/10 bg-slate-800'}`}>
                <span className="h-6 w-6 rounded-full border border-white/40" style={{ background: c.color }} />
                <span className="flex-1 text-sm font-bold">{MODEL[c.mid].name}</span>
                <span className="text-xs text-slate-300">{conditionOf(c.dmg)}%</span>
              </button>
            ))}
            <div className="rounded-xl bg-slate-800/70 p-2 text-xs text-slate-400">Garage level {d.up.garage}: {Math.round(GARAGE_DISCOUNT[d.up.garage] * 100)}% discount.</div>
          </div>
          {car && <RepairView car={car} sel={sel} setSel={setSel} />}
        </div>
      )}
    </Modal>
  );
}

function RepairView({ car, sel, setSel }: { car: OwnedCar; sel: RepairOpt['id'] | ''; setSel: (s: RepairOpt['id'] | '') => void }) {
  const { d } = useGame();
  const m = MODEL[car.mid];
  const opts = repairOptions(m, car.dmg, d.up.garage);
  const cur = opts.find((o) => o.id === sel);
  const c0 = conditionOf(car.dmg), v0 = marketValue(m, car.dmg);
  let c1 = c0, v1 = v0;
  if (cur) { const t = { ...car.dmg }; applyRepairTo(t, cur.id); c1 = conditionOf(t); v1 = marketValue(m, t); }
  return (
    <div>
      <div className="mb-2 text-lg font-extrabold">{m.name}</div>
      <CondBar c={c0} />
      <div className="mt-3 grid gap-2">
        {opts.map((o) => (
          <button key={o.id} disabled={!o.needed} onClick={() => setSel(o.id)}
            className={`flex items-center gap-3 rounded-xl border p-3 text-left transition disabled:opacity-40 ${sel === o.id ? 'border-emerald-400 bg-emerald-500/20' : 'border-white/10 bg-slate-800 hover:bg-slate-700'}`}>
            <div className="flex-1">
              <div className="font-bold">{o.label}</div>
              <div className="text-xs text-slate-300">{o.needed ? o.desc : 'Not needed'}</div>
            </div>
            {o.needed ? <Coin n={o.cost} className="text-amber-300" /> : <span className="text-emerald-300">✔ OK</span>}
          </button>
        ))}
      </div>
      <div className="mt-3 rounded-xl bg-slate-800/70 p-3 text-sm">
        {cur ? (
          <>
            <div>Condition: <b>{c0}%</b> → <b className="text-emerald-300">{c1}%</b></div>
            <div>Market value: <Coin n={v0} /> → <Coin n={v1} className="text-emerald-300" /> <span className="text-emerald-300">(+{fmt(v1 - v0)})</span></div>
            <div className="mt-1 text-xs text-slate-400">You are only charged when you confirm.</div>
          </>
        ) : <div className="text-slate-400">Select a repair option to preview the result.</div>}
      </div>
      <div className="mt-3 flex gap-2">
        <Btn tone="green" className="flex-1" disabled={!cur || d.money < (cur?.cost || 0)} onClick={() => { if (cur && game.repair(car.uid, cur.id)) setSel(''); }}>
          {cur ? (d.money < cur.cost ? 'Not enough coins' : `Confirm & Pay ${fmt(cur.cost)}`) : 'Confirm repair'}
        </Btn>
        <Btn tone="slate" disabled={!sel} onClick={() => setSel('')}>Cancel</Btn>
      </div>
      <div className="mt-2 text-right text-xs text-slate-400">Balance: <Coin n={d.money} /></div>
    </div>
  );
}

/* ------------------------------------------------------------ */
/*  NEGOTIATION                                                  */
/* ------------------------------------------------------------ */
const TYPE_ICON = { bargain: '🧐', fair: '🙂', rich: '🤑', vip: '👑' } as const;
function NegoPanel({ cid, onClose }: { cid: number; onClose: () => void }) {
  const hud = useHud();
  const c = hud.customers.find((x) => x.id === cid);
  const [counter, setCounter] = useState('');
  useEffect(() => { if (!c) onClose(); }, [c, onClose]);
  useEffect(() => {
    if (c) setCounter(String(Math.max(c.offer + 1, Math.round((c.offer + c.ask) / 2))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c?.offer, c?.id]);
  if (!c) return null;
  const profit = c.offer - c.invested;
  const cv = Math.round(+counter) || 0;
  return (
    <Modal title="Negotiation" icon="🤝" onClose={onClose}>
      <div className="flex items-start gap-3">
        <div className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl text-4xl" style={{ background: c.color }}>{TYPE_ICON[c.type]}</div>
        <div className="relative flex-1 rounded-2xl rounded-tl-none bg-white p-3 text-slate-900 shadow-lg">
          <div className="text-xs font-bold text-slate-500">{c.name} • {CUST_LABEL[c.type]}</div>
          <div className="font-semibold">“{c.msg}”</div>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Stat label="Vehicle" value={<span className="text-base">{c.carName}</span>} />
        <Stat label="Your asking price" value={<Coin n={c.ask} />} />
        <Stat label="Their offer" value={<Coin n={c.offer} className="text-amber-300" />} />
        <Stat label={profit >= 0 ? 'Profit if accepted' : 'Loss if accepted'} value={<Coin n={profit} className={profit >= 0 ? 'text-emerald-300' : 'text-rose-400'} />} sub={`Invested ${fmt(c.invested)} • Market ${fmt(c.mv)}`} />
      </div>
      <div className="mt-2 flex items-center gap-1 text-sm text-slate-300">Patience: {'❤️'.repeat(Math.max(0, c.patience))}{'🖤'.repeat(Math.max(0, 3 - c.patience))}</div>
      <div className="mt-3 flex flex-col gap-2">
        <Btn tone="green" onClick={() => game.negoAccept(cid)}>✅ Accept Offer — {fmt(c.offer)}</Btn>
        <div className="flex gap-2">
          <input value={counter} onChange={(e) => setCounter(e.target.value.replace(/[^0-9]/g, ''))} inputMode="numeric"
            className="min-w-0 flex-1 rounded-xl border border-white/20 bg-slate-800 px-3 py-2 text-lg font-bold text-white outline-none focus:border-sky-400" />
          <Btn tone="blue" disabled={cv <= c.offer} onClick={() => game.negoCounter(cid, cv)}>💬 Counter Offer</Btn>
        </div>
        <Btn tone="red" onClick={() => game.negoReject(cid)}>❌ Reject Offer</Btn>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------ */
/*  PAUSE                                                        */
/* ------------------------------------------------------------ */
function PausePanel({ onClose }: { onClose: () => void }) {
  const [set, setSet] = useState(false);
  const [saved, setSaved] = useState(false);
  if (set) return <SettingsPanel onBack={() => setSet(false)} />;
  return (
    <Modal title="Paused" icon="⏸" onClose={onClose}>
      <div className="flex flex-col gap-3">
        <Btn tone="green" onClick={onClose}>▶ Resume</Btn>
        <Btn tone="amber" onClick={() => { game.save(); setSaved(true); game.toast('Game saved!', 'good'); }}>💾 Save Game {saved ? '✔' : ''}</Btn>
        <Btn tone="slate" onClick={() => setSet(true)}>⚙️ Settings</Btn>
        <Btn tone="red" onClick={() => game.exitToMenu()}>🏠 Save & Exit to Main Menu</Btn>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------ */
/*  COMPUTER                                                     */
/* ------------------------------------------------------------ */
const TABS: [string, string, string][] = [
  ['dash', '📊', 'Statistics'], ['cars', '🚗', 'Vehicles'], ['cust', '🧑‍🤝‍🧑', 'Customers'], ['hist', '📜', 'History'],
  ['up', '⬆️', 'Upgrades'], ['props', '🏢', 'Properties'], ['name', '✏️', 'Dealership'],
];

function ComputerPanel({ tab: t0, onClose }: { tab?: string; onClose: () => void }) {
  const [tab, setTab] = useState(t0 || 'dash');
  const { d } = useGame();
  return (
    <Modal title={`${d.name} — Management Computer`} icon="🖥️" onClose={onClose} wide>
      <div className="flex flex-col gap-3 md:flex-row">
        <div className="flex gap-1 overflow-x-auto md:w-48 md:shrink-0 md:flex-col">
          {TABS.map(([id, ic, label]) => (
            <button key={id} onClick={() => setTab(id)} className={`flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-bold ${tab === id ? 'bg-sky-500 text-white' : 'bg-slate-800 text-slate-200 hover:bg-slate-700'}`}>
              <span>{ic}</span><span>{label}</span>
            </button>
          ))}
          <div className="mt-auto hidden pt-2 md:block"><Btn tone="amber" small className="w-full" onClick={() => { game.save(); game.toast('Game saved!', 'good'); }}>💾 Save Game</Btn></div>
        </div>
        <div className="min-w-0 flex-1">
          {tab === 'dash' && <Dash />}
          {tab === 'cars' && <Vehicles />}
          {tab === 'cust' && <Customers onTalk={() => undefined} />}
          {tab === 'hist' && <History />}
          {tab === 'up' && <Upgrades />}
          {tab === 'props' && <Properties />}
          {tab === 'name' && <NameTab />}
        </div>
      </div>
    </Modal>
  );
}

function Dash() {
  const { d } = useGame();
  const lvl = levelOf(d), xp = xpOf(d), a = levelXp(lvl), b = levelXp(lvl + 1);
  const pct = Math.min(100, Math.max(0, ((xp - a) / (b - a)) * 100));
  const sales = d.history.filter((h) => h.kind === 'sell');
  const best = sales.reduce((m, h) => Math.max(m, h.profit || 0), 0);
  const listed = d.owned.filter((c) => c.listed).length;
  const slots = d.up.parking * 4;
  const parked = d.owned.filter((c) => c.parked).length;
  const stockValue = d.owned.reduce((s, c) => s + marketValue(MODEL[c.mid], c.dmg), 0);
  return (
    <div className="space-y-3">
      <div className="rounded-xl bg-gradient-to-r from-indigo-600/40 to-sky-600/40 p-3">
        <div className="flex items-end justify-between">
          <div><div className="text-xs uppercase text-slate-300">Business level</div><div className="text-2xl font-black">Level {lvl} • {levelTitle(lvl)}</div></div>
          <div className="text-right text-xs text-slate-300">{Math.round(xp - a)} / {Math.round(b - a)} XP</div>
        </div>
        <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-900/60"><div className="h-full bg-amber-400" style={{ width: pct + '%' }} /></div>
      </div>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-3">
        <Stat label="Current balance" value={<Coin n={d.money} className="text-emerald-300" />} />
        <Stat label="Total profit" value={<Coin n={d.totalProfit} className={d.totalProfit >= 0 ? 'text-emerald-300' : 'text-rose-400'} />} />
        <Stat label="Vehicles sold" value={d.sold} sub={`Best profit ${fmt(best)}`} />
        <Stat label="Total revenue" value={<Coin n={d.earned} />} />
        <Stat label="Spent on repairs" value={<Coin n={d.spentRepairs} />} />
        <Stat label="Inventory value" value={<Coin n={stockValue} />} sub={`${d.owned.length} vehicles owned`} />
        <Stat label="Showroom lot" value={`${parked} / ${slots}`} sub={`${listed} listed for sale`} />
        <Stat label="Day" value={d.day} sub={`Time ${clockStr(d.time)}`} />
        <Stat label="Properties" value={d.props.length} sub={`Showroom lvl ${d.up.showroom} • Garage lvl ${d.up.garage}`} />
      </div>
    </div>
  );
}

function Vehicles() {
  const { d } = useGame();
  if (!d.owned.length) return <div className="rounded-xl bg-slate-800/70 p-8 text-center text-slate-300"><div className="mb-2 text-4xl">🅿️</div>You don't own any vehicles yet. Visit the Used Car Market to buy your first car!</div>;
  return <div className="space-y-3">{d.owned.map((c) => <VehicleRow key={c.uid} c={c} />)}</div>;
}

function VehicleRow({ c }: { c: OwnedCar }) {
  const m = MODEL[c.mid];
  const cond = conditionOf(c.dmg), mv = marketValue(m, c.dmg);
  const [price, setPrice] = useState(String(c.price));
  const p = Math.round(+price) || 0;
  const profit = p - c.invested;
  const where = game.where(c);
  return (
    <div className={`rounded-xl border p-3 ${c.listed ? 'border-emerald-400/50 bg-emerald-500/10' : 'border-white/10 bg-slate-800/70'}`}>
      <div className="flex items-center gap-3">
        <div className="h-10 w-10 rounded-lg border border-white/30" style={{ background: c.color }} />
        <div className="min-w-0 flex-1">
          <div className="truncate font-extrabold">{m.name}</div>
          <div className="text-xs text-slate-300">{m.cat} • 📍 {where} {c.listed && <span className="ml-1 rounded bg-emerald-500 px-1.5 py-0.5 font-bold text-white">FOR SALE</span>}</div>
        </div>
      </div>
      <div className="mt-2"><CondBar c={cond} /></div>
      <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-sm sm:grid-cols-4">
        <div><span className="text-slate-400">Purchase price</span><br /><Coin n={c.paid} /></div>
        <div><span className="text-slate-400">Repairs</span><br /><Coin n={c.invested - c.paid} /></div>
        <div><span className="text-slate-400">Market value</span><br /><Coin n={mv} className="text-sky-300" /></div>
        <div><span className="text-slate-400">Total cost</span><br /><Coin n={c.invested} /></div>
      </div>
      <div className="mt-3 flex flex-wrap items-end gap-2 rounded-lg bg-slate-900/60 p-2">
        <label className="flex-1 text-xs text-slate-300">Selling price
          <input value={price} onChange={(e) => setPrice(e.target.value.replace(/[^0-9]/g, ''))} inputMode="numeric"
            className="mt-0.5 w-full min-w-[110px] rounded-lg border border-white/20 bg-slate-800 px-2 py-1.5 text-base font-bold text-white outline-none focus:border-sky-400" />
        </label>
        <div className="text-sm"><div className="text-xs text-slate-400">Potential profit</div><Coin n={profit} className={profit >= 0 ? 'text-emerald-300' : 'text-rose-400'} /></div>
        <Btn small tone="slate" onClick={() => setPrice(String(r10(mv * 1.2)))}>Suggest</Btn>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {!c.listed ? (
          <Btn small tone="green" disabled={!c.parked || !p} onClick={() => game.listCar(c.uid, p)}>📋 List for sale</Btn>
        ) : (
          <>
            <Btn small tone="blue" disabled={!p} onClick={() => { game.setPrice(c.uid, p); game.toast('Price updated.', 'good'); }}>Update price</Btn>
            <Btn small tone="amber" onClick={() => game.unlistCar(c.uid)}>Unlist</Btn>
          </>
        )}
        <Btn small tone="red" disabled={where === 'Driving'} onClick={() => { if (window.confirm(`Trade in ${m.name} for ${fmt(r10(mv * 0.7))} coins?`)) game.tradeIn(c.uid); }}>💸 Quick sell ({fmt(r10(mv * 0.7))})</Btn>
      </div>
      {!c.parked && !c.listed && <div className="mt-2 text-xs text-amber-300">To list it: drive into the showroom parking lot and get out of the car (it parks itself in a free slot).</div>}
    </div>
  );
}

function Customers({ onTalk }: { onTalk: () => void }) {
  const hud = useHud();
  const { d } = useGame();
  const sales = d.history.filter((h) => h.kind === 'sell').slice(0, 6);
  return (
    <div className="space-y-3">
      <div className="text-sm text-slate-300">Showroom level {d.up.showroom}: up to {MAX_CUSTOMERS[d.up.showroom]} customers at once • traffic ×{(TRAFFIC_BY_SHOWROOM[d.up.showroom] + d.props.reduce((a, id) => a + (PROPS.find((p) => p.id === id)?.traffic || 0), 0)).toFixed(2)}. Customers only visit when you have cars <b>listed</b> in the lot.</div>
      {hud.customers.length === 0 && <div className="rounded-xl bg-slate-800/70 p-6 text-center text-slate-300">No customers right now. List a vehicle for sale and they'll come!</div>}
      {hud.customers.map((c) => (
        <div key={c.id} className="flex items-center gap-3 rounded-xl border border-white/10 bg-slate-800/70 p-3">
          <div className="grid h-12 w-12 place-items-center rounded-xl text-2xl" style={{ background: c.color }}>{TYPE_ICON[c.type]}</div>
          <div className="min-w-0 flex-1">
            <div className="font-bold">{c.name} <span className="text-xs font-normal text-slate-400">• {CUST_LABEL[c.type]}</span></div>
            <div className="truncate text-xs text-slate-300">{c.carName} — {c.state === 'waiting' ? `offer ${fmt(c.offer)} (ask ${fmt(c.ask)})` : c.state === 'leaving' ? 'leaving' : 'looking around…'}</div>
          </div>
          <Btn small tone="green" disabled={c.state !== 'waiting'} onClick={() => { onTalk(); game.openNego(c.id); }}>Talk</Btn>
        </div>
      ))}
      <div>
        <div className="mb-1 text-xs font-bold uppercase tracking-wider text-slate-400">Recent buyers</div>
        {sales.length === 0 ? <div className="text-sm text-slate-400">No sales yet.</div> : sales.map((s) => (
          <div key={s.id} className="flex justify-between border-b border-white/5 py-1 text-sm"><span>{s.text}</span><span className="text-emerald-300">+{fmt(s.amount)}</span></div>
        ))}
      </div>
    </div>
  );
}

function History() {
  const { d } = useGame();
  const [f, setF] = useState<'sell' | 'buy' | 'all'>('sell');
  const rows = d.history.filter((h) => (f === 'all' ? true : f === 'sell' ? h.kind === 'sell' || h.kind === 'trade' : h.kind === 'buy' || h.kind === 'repair'));
  return (
    <div>
      <div className="mb-2 flex gap-2">
        {([['sell', 'Sales'], ['buy', 'Purchases & repairs'], ['all', 'Everything']] as const).map(([k, l]) => (
          <Btn key={k} small tone={f === k ? 'blue' : 'slate'} onClick={() => setF(k)}>{l}</Btn>
        ))}
      </div>
      {rows.length === 0 ? <div className="rounded-xl bg-slate-800/70 p-6 text-center text-slate-400">Nothing recorded yet.</div> : (
        <div className="divide-y divide-white/5 rounded-xl bg-slate-800/50">
          {rows.map((h) => (
            <div key={h.id} className="flex items-center gap-2 p-2 text-sm">
              <div className="w-16 shrink-0 text-xs text-slate-400">Day {h.day}<br />{h.clock}</div>
              <div className="min-w-0 flex-1">{h.text}</div>
              <div className="text-right"><Coin n={h.amount} className={h.amount >= 0 ? 'text-emerald-300' : 'text-rose-300'} />{h.profit !== undefined && <div className={`text-xs ${h.profit >= 0 ? 'text-emerald-300' : 'text-rose-400'}`}>profit {h.profit >= 0 ? '+' : ''}{fmt(h.profit)}</div>}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Upgrades() {
  const { d } = useGame();
  const Card = ({ icon, title, desc, lvl, cost, onBuy, extra }: { icon: string; title: string; desc: string; lvl?: number; cost: number; onBuy: () => void; extra?: string }) => {
    const maxed = lvl !== undefined && lvl >= MAX_LVL;
    return (
      <div className="rounded-xl border border-white/10 bg-slate-800/70 p-3">
        <div className="flex items-center gap-3"><span className="text-3xl">{icon}</span>
          <div className="flex-1"><div className="font-extrabold">{title} {lvl !== undefined && <span className="text-xs text-amber-300">Lv {lvl}/{MAX_LVL}</span>}</div><div className="text-xs text-slate-300">{desc}</div>{extra && <div className="text-xs text-sky-300">{extra}</div>}</div>
        </div>
        <Btn small tone="green" className="mt-2 w-full" disabled={maxed || d.money < cost} onClick={onBuy}>{maxed ? 'MAX LEVEL' : <>Upgrade — {fmt(cost)} coins</>}</Btn>
      </div>
    );
  };
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <Card icon="🏬" title="Larger Showroom" lvl={d.up.showroom} cost={SHOWROOM_COST[d.up.showroom + 1] || 0} desc="More customers, more at once, wealthier buyers."
        extra={`Now: up to ${MAX_CUSTOMERS[d.up.showroom]} customers`} onBuy={() => game.buyUpgrade('showroom')} />
      <Card icon="🅿️" title="Parking Spaces" lvl={d.up.parking} cost={PARKING_COST[d.up.parking + 1] || 0} desc="+4 parking / display spaces in your lot." extra={`Now: ${d.up.parking * 4} spaces`} onBuy={() => game.buyUpgrade('parking')} />
      <Card icon="🔧" title="Repair Garage" lvl={d.up.garage} cost={GARAGE_COST[d.up.garage + 1] || 0} desc="Better equipment = cheaper repairs." extra={`Now: ${Math.round(GARAGE_DISCOUNT[d.up.garage] * 100)}% discount`} onBuy={() => game.buyUpgrade('garage')} />
      <Card icon="💎" title="Premium License" cost={d.up.premium ? 0 : PREMIUM_COST} desc="Unlocks purchases at Prestige Motors & Elite Autos (luxury and sports cars)." extra={d.up.premium ? '✔ Unlocked' : 'Required for luxury cars'} onBuy={() => game.buyUpgrade('premium')} />
    </div>
  );
}

function Properties() {
  const { d } = useGame();
  return (
    <div className="space-y-3">
      <div className="text-sm text-slate-300">Buy land and open additional dealerships. Each property boosts customer traffic and earns passive income every day. Visit the sign in town or buy here.</div>
      {PROPS.map((p) => {
        const owned = d.props.includes(p.id);
        return (
          <div key={p.id} className={`flex flex-wrap items-center gap-3 rounded-xl border p-3 ${owned ? 'border-emerald-400/50 bg-emerald-500/10' : 'border-white/10 bg-slate-800/70'}`}>
            <span className="text-3xl">{owned ? '🏢' : '🪧'}</span>
            <div className="min-w-0 flex-1"><div className="font-extrabold">{p.name}</div><div className="text-xs text-slate-300">{p.desc}</div></div>
            {owned ? <span className="rounded-lg bg-emerald-500 px-3 py-1 text-sm font-bold">OWNED</span> : <Btn small tone="green" disabled={d.money < p.price} onClick={() => game.buyProperty(p.id)}>Buy — {fmt(p.price)}</Btn>}
          </div>
        );
      })}
    </div>
  );
}

function NameTab() {
  const { d } = useGame();
  const [n, setN] = useState(d.name);
  return (
    <div className="space-y-3">
      <div className="rounded-xl bg-slate-800/70 p-4">
        <div className="mb-2 font-bold">Change dealership name</div>
        <div className="flex gap-2">
          <input value={n} maxLength={24} onChange={(e) => setN(e.target.value)} className="min-w-0 flex-1 rounded-xl border border-white/20 bg-slate-900 px-3 py-2 text-lg font-bold text-white outline-none focus:border-sky-400" />
          <Btn tone="green" disabled={!n.trim() || n.trim() === d.name} onClick={() => game.rename(n)}>Save name</Btn>
        </div>
        <div className="mt-2 text-xs text-slate-400">The name appears on your showroom sign and property signs in the 3D world.</div>
      </div>
      <div className="rounded-xl bg-slate-800/70 p-4">
        <div className="mb-2 font-bold">Game</div>
        <div className="flex flex-wrap gap-2">
          <Btn tone="amber" onClick={() => { game.save(); game.toast('Game saved!', 'good'); }}>💾 Save Game</Btn>
          <Btn tone="slate" onClick={() => { U.set({}); game.closePanel(); game.togglePause(); }}>⏸ Pause menu</Btn>
        </div>
      </div>
    </div>
  );
}
