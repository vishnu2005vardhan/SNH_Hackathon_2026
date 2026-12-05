import { motion } from 'framer-motion';
import { Search, Crown, Star, Check, GitCompare, X } from 'lucide-react';
import { useStore } from '../lib/store.js';
import { filterProducts, inr } from '../lib/filters.js';
import { PageTitle } from '../components/HostApp.jsx';

const CATS = ['Any', 'Audio', 'Wearables', 'Accessories', 'Home'];

function Compare({ cmp, products, onClose }) {
  const ps = cmp.ids.map((id) => products.find((p) => p.id === id)).filter(Boolean);
  const rows = [
    { k: 'price', label: 'Price', fmt: inr, best: 'min' },
    { k: 'rating', label: 'Rating', fmt: (v) => `★ ${v}`, best: 'max' },
    { k: 'battery', label: 'Battery', fmt: (v) => v },
    { k: 'weight', label: 'Weight', fmt: (v) => v },
    { k: 'warranty', label: 'Warranty', fmt: (v) => v },
    { k: 'anc', label: 'Noise cancelling', fmt: (v) => (v ? 'Yes' : 'No') },
    { k: 'stock', label: 'In stock', fmt: (v) => v, best: 'max' },
  ];
  const bestOf = (r) => {
    if (!r.best) return null;
    const vals = ps.map((p) => p[r.k]);
    return r.best === 'min' ? Math.min(...vals) : Math.max(...vals);
  };
  return (
    <motion.div data-pilot="panel-compare" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="mb-5 overflow-hidden rounded-2xl border border-violet-400/40 bg-gradient-to-b from-violet-500/10 to-transparent">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
        <div className="flex items-center gap-2 font-display font-semibold"><GitCompare className="h-4 w-4 text-violet-300" /> Side-by-side comparison</div>
        <button onClick={onClose} className="text-slate-400 hover:text-white"><X className="h-4 w-4" /></button>
      </div>
      <div className="grid" style={{ gridTemplateColumns: `140px repeat(${ps.length}, 1fr)` }}>
        <div />
        {ps.map((p, i) => (
          <motion.div key={p.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.12 }}
            className={`relative m-2 rounded-xl p-3 text-center ${p.id === cmp.winner ? 'bg-gradient-to-b from-lime-300/20 to-cyan-300/5 ring-1 ring-lime-300/60' : 'bg-white/[.03]'}`}>
            {p.id === cmp.winner && <div className="absolute -top-2 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full bg-lime-300 px-2 py-0.5 text-[10px] font-bold text-ink-950"><Crown className="h-3 w-3" /> BEST VALUE</div>}
            <div className="mx-auto mb-1 grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-violet-500/40 to-cyan-400/30 font-display font-bold">{p.name[0]}</div>
            <div className="text-sm font-semibold text-white">{p.name}</div>
            <div className="text-[11px] text-slate-400">{p.category}</div>
          </motion.div>
        ))}
        {rows.map((r) => {
          const b = bestOf(r);
          return [
            <div key={r.k} className="border-t border-white/5 px-4 py-2 text-xs text-slate-400">{r.label}</div>,
            ...ps.map((p) => (
              <div key={p.id + r.k} className={`border-t border-white/5 px-3 py-2 text-center text-sm ${b !== null && p[r.k] === b ? 'font-semibold text-lime-300' : 'text-slate-200'}`}>
                {r.fmt(p[r.k])}{b !== null && p[r.k] === b && <Check className="ml-1 inline h-3 w-3" />}
              </div>
            )),
          ];
        })}
      </div>
    </motion.div>
  );
}

export default function Products() {
  const { data, ui, setUI, startMission } = useStore();
  const f = ui.products;
  const list = filterProducts(data, f);
  const toggle = (id) => setUI({ products: { selected: f.selected.includes(id) ? f.selected.filter((x) => x !== id) : [...f.selected, id] } });
  return (
    <div>
      <PageTitle title="Products" sub={`${list.length} products · ${f.selected.length} selected`}
        right={<button data-pilot="btn-compare" disabled={f.selected.length < 2} onClick={() => startMission('Compare these selected products')} className="btn-primary !py-1.5 text-xs"><GitCompare className="h-3.5 w-3.5" /> Compare ({f.selected.length})</button>} />
      {ui.compare && <Compare cmp={ui.compare} products={data.products} onClose={() => setUI({ compare: null })} />}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative w-64"><Search className="absolute left-2.5 top-2 h-4 w-4 text-slate-500" />
          <input data-pilot="filter-product-search" value={f.query} onChange={(e) => setUI({ products: { query: e.target.value } })} placeholder="Search products" className="input w-full !py-1.5 !pl-8" />
        </div>
        {CATS.map((c) => (
          <button key={c} onClick={() => setUI({ products: { category: c } })} className={`rounded-full px-3 py-1 text-xs ${f.category === c ? 'bg-white/15 text-white' : 'text-slate-400 hover:bg-white/5'}`}>{c}</button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {list.map((p) => {
          const sel = f.selected.includes(p.id);
          return (
            <div key={p.id} className={`app-panel relative rounded-xl p-3 transition ${sel ? 'ring-1 ring-cyan-400/70' : ''}`}>
              <button data-pilot={`check-${p.id}`} onClick={() => toggle(p.id)}
                className={`absolute right-2.5 top-2.5 grid h-5 w-5 place-items-center rounded-md border ${sel ? 'border-cyan-300 bg-cyan-400 text-ink-950' : 'border-white/20 bg-black/20'}`}>
                {sel && <Check className="h-3.5 w-3.5" />}
              </button>
              <div className="mb-2 grid h-16 place-items-center rounded-lg bg-gradient-to-br from-violet-500/20 to-cyan-400/10 font-display text-2xl font-bold text-white/80">{p.name.split(' ').map((w) => w[0]).join('').slice(0, 2)}</div>
              <div className="text-sm font-semibold text-white">{p.name}</div>
              <div className="flex items-center justify-between text-xs text-slate-400"><span>{p.category}</span><span className="flex items-center gap-0.5 text-amber-300"><Star className="h-3 w-3 fill-current" /> {p.rating}</span></div>
              <div className="mt-1 font-display text-lg text-slate-100">{inr(p.price)}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
