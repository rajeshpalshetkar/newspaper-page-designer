import React, { useEffect, useState } from 'react';
import { FileText, Plus, Trash2, X } from 'lucide-react';

export interface NewsDraft {
  id: string;
  headline: string;
  subheadline: string;
  byline: string;
  body: string;
  updatedAt: string;
}

const KEY = 'newspaper-news-drafts-v1';

export const readNewsDrafts = (): NewsDraft[] => {
  try { return JSON.parse(localStorage.getItem(KEY) || '[]') as NewsDraft[]; }
  catch { return []; }
};
const saveNewsDrafts = (items: NewsDraft[]) => localStorage.setItem(KEY, JSON.stringify(items));

export const NewsManagerModal: React.FC<{
  onClose: () => void;
  onInsert: (draft: NewsDraft) => void;
}> = ({ onClose, onInsert }) => {
  const [items, setItems] = useState<NewsDraft[]>(readNewsDrafts);
  const [selected, setSelected] = useState<string | null>(null);
  const [headline, setHeadline] = useState('');
  const [subheadline, setSubheadline] = useState('');
  const [byline, setByline] = useState('');
  const [body, setBody] = useState('');

  useEffect(() => { saveNewsDrafts(items); }, [items]);
  const reset = () => { setSelected(null); setHeadline(''); setSubheadline(''); setByline(''); setBody(''); };
  const save = () => {
    if (!headline.trim() || !body.trim()) return;
    const draft: NewsDraft = { id: selected || `news-${Date.now()}`, headline: headline.trim(), subheadline: subheadline.trim(), byline: byline.trim(), body: body.trim(), updatedAt: new Date().toISOString() };
    setItems(prev => selected ? prev.map(x => x.id === selected ? draft : x) : [draft, ...prev]);
    setSelected(draft.id);
  };
  const edit = (n: NewsDraft) => { setSelected(n.id); setHeadline(n.headline); setSubheadline(n.subheadline); setByline(n.byline); setBody(n.body); };

  return <div className="fixed inset-0 z-[80] bg-slate-950/70 flex items-center justify-center p-3">
    <div className="bg-white rounded-xl shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
      <header className="p-4 border-b flex items-center justify-between">
        <div><h2 className="font-bold text-slate-900">बातमी व्यवस्थापन (News Manager)</h2><p className="text-xs text-slate-500">बातमी तयार करा, Draft जतन करा आणि पानावर Insert करा.</p></div>
        <button onClick={onClose} className="p-2 rounded hover:bg-slate-100" aria-label="बंद करा"><X size={18}/></button>
      </header>
      <div className="grid md:grid-cols-[280px_1fr] min-h-0 flex-1">
        <aside className="border-r p-3 overflow-y-auto">
          <button onClick={reset} className="w-full mb-3 bg-slate-900 text-white rounded-lg py-2 text-sm flex items-center justify-center gap-2"><Plus size={16}/> नवीन बातमी</button>
          <p className="text-xs font-bold text-slate-500 mb-2">जतन केलेल्या बातम्या ({items.length})</p>
          {items.map(n => <div key={n.id} className={`border rounded-lg p-2 mb-2 ${selected===n.id?'border-amber-500 bg-amber-50':'border-slate-200'}`}>
            <button onClick={()=>edit(n)} className="text-left w-full"><span className="text-sm font-semibold text-slate-800">{n.headline}</span><span className="block text-[10px] text-slate-500 mt-1">{new Date(n.updatedAt).toLocaleString('mr-IN')}</span></button>
            <button aria-label="बातमी हटवा" onClick={()=>{setItems(p=>p.filter(x=>x.id!==n.id)); if(selected===n.id) reset();}} className="text-red-600 p-1 mt-1"><Trash2 size={14}/></button>
          </div>)}
          {!items.length && <p className="text-xs text-slate-400">अजून बातम्या जतन केलेल्या नाहीत.</p>}
        </aside>
        <main className="p-4 overflow-y-auto space-y-3">
          <label className="block text-xs font-semibold text-slate-700">मुख्य मथळा *<input value={headline} onChange={e=>setHeadline(e.target.value)} className="mt-1 w-full border rounded-lg p-2 text-sm" placeholder="बातमीचा ठळक मथळा"/></label>
          <label className="block text-xs font-semibold text-slate-700">उपमथळा<input value={subheadline} onChange={e=>setSubheadline(e.target.value)} className="mt-1 w-full border rounded-lg p-2 text-sm" placeholder="मथळ्याला पूरक माहिती"/></label>
          <label className="block text-xs font-semibold text-slate-700">ठिकाण / प्रतिनिधी<input value={byline} onChange={e=>setByline(e.target.value)} className="mt-1 w-full border rounded-lg p-2 text-sm" placeholder="रत्नागिरी | प्रतिनिधी"/></label>
          <label className="block text-xs font-semibold text-slate-700">संपूर्ण बातमी *<textarea value={body} onChange={e=>setBody(e.target.value)} rows={12} className="mt-1 w-full border rounded-lg p-3 text-sm leading-7" placeholder="बातमीचा तपशीलवार मजकूर येथे लिहा..."/></label>
          <div className="flex flex-wrap gap-2 justify-end border-t pt-3">
            <button onClick={save} disabled={!headline.trim()||!body.trim()} className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-semibold disabled:opacity-40">Draft जतन करा</button>
            <button onClick={()=>{save(); onInsert({id:selected||'',headline,subheadline,byline,body,updatedAt:new Date().toISOString()});}} disabled={!headline.trim()||!body.trim()} className="px-4 py-2 rounded-lg bg-[#D41724] text-white text-sm font-bold disabled:opacity-40 flex items-center gap-2"><FileText size={16}/> पानावर Insert करा</button>
          </div>
        </main>
      </div>
    </div>
  </div>;
};
