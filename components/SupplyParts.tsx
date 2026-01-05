
import React, { useState, useEffect } from 'react';
import { User, RequestPart } from '../types';
import { db } from '../services/supabase';
import { ArrowLeft, Plus, Minus, Download, Trash2, AlertCircle, Loader2, CheckSquare, X, PackageCheck, Settings2, Clock } from 'lucide-react';

interface Props {
  user: User;
  onBack: () => void;
}

export default function SupplyParts({ user, onBack }: Props) {
  const [requests, setRequests] = useState<RequestPart[]>([]);
  const [activeTab, setActiveTab] = useState<'LINE' | 'REPAIR'>('LINE');
  const [partsList, setPartsList] = useState<any[]>([]);
  const [currentPart, setCurrentPart] = useState({ pn: '', name: '', qty: 1 });
  const [formContext, setFormContext] = useState({ vin: '', line: 'Trim Line', reason: '' });
  const [loading, setLoading] = useState(false);
  const [lineOptions, setLineOptions] = useState<string[]>(['Trim Line', 'Chassis Line', 'Final Line', 'Engine Line']);
  const [showLineManager, setShowLineManager] = useState(false);

  useEffect(() => { 
    refresh();
    const savedLines = localStorage.getItem('vts_supply_lines');
    if (savedLines) setLineOptions(JSON.parse(savedLines));
  }, []);

  const refresh = async () => {
    setLoading(true);
    const data = await db.getRequests();
    setRequests(data);
    setLoading(false);
  };

  const handleAddPart = () => {
    if (!currentPart.pn || !currentPart.name) return;
    setPartsList([...partsList, { ...currentPart }]);
    setCurrentPart({ pn: '', name: '', qty: 1 });
  };

  const saveLines = (newLines: string[]) => {
      setLineOptions(newLines);
      localStorage.setItem('vts_supply_lines', JSON.stringify(newLines));
  };

  const handleConfirmReceipt = async (id: string) => {
    if (!user.permissions.includes('recebimento')) return alert("Access denied: Permission 'recebimento' required");
    
    const withdrawalBatch = prompt("Withdrawal Batch (Batch de retirada):");
    if (withdrawalBatch === null) return;
    
    const withdrawalCase = prompt("Withdrawal Case (Case de retirada):");
    if (withdrawalCase === null) return;

    await db.updateRequest(id, { 
      status: 'RECEIVED', 
      withdrawalBatch, 
      withdrawalCase 
    });
    
    await db.logHistory('N/A', 'PART_RECEIVED', user.fullName, `Part received for Manifest ID ${id}. Withdrawal Batch: ${withdrawalBatch}, Case: ${withdrawalCase}`, 'SUPPLY_PARTS');
    refresh();
  };

  const handleSubmit = async () => {
    if (partsList.length === 0) return alert("Manifest is empty");
    setLoading(true);
    try {
      for (const p of partsList) {
          await db.addRequest({ id: `req-${Date.now()}-${Math.random()}`, vin: activeTab === 'REPAIR' ? formContext.vin : null, line: activeTab === 'LINE' ? formContext.line : undefined, partNumber: p.pn, partName: p.name, quantity: p.qty, reason: formContext.reason, requester: user.fullName, requestedAt: new Date().toISOString(), status: 'PENDING', type: activeTab, color: 'STANDARD' });
      }
      setPartsList([]);
      refresh();
    } catch (e) { alert("Failed."); }
    finally { setLoading(false); }
  };

  const updateStatus = async (id: string, status: any) => {
    if (!user.permissions.includes('APPROVE REQUESTS')) return alert("Need approval permission");
    let lot = status === 'APPROVED' ? (prompt("Lot ID?") || 'N/A') : '';
    await db.updateRequest(id, { status, lotNumber: lot, processedBy: user.fullName });
    refresh();
  };

  const filteredQueue = requests.filter(r => r.type === activeTab && r.status !== 'RECEIVED');

  return (
    <div className="flex flex-col h-full gap-6">
      <div className="flex justify-between items-center bg-slate-900 p-6 rounded-3xl border border-slate-800 shadow-2xl shrink-0">
        <div className="flex items-center gap-6">
          <button onClick={onBack} className="p-4 bg-slate-800 rounded-2xl hover:bg-slate-700 active:scale-95 transition"><ArrowLeft size={24} /></button>
          <div>
            <h2 className="text-4xl font-black text-white uppercase tracking-tighter italic">Supply Parts</h2>
            <p className="text-slate-500 font-bold text-xs uppercase tracking-widest">Part Provisioning Node</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-8 flex-1 min-h-0 overflow-hidden">
        <div className="bg-slate-900 p-10 rounded-[3rem] border border-slate-800 shadow-2xl flex flex-col space-y-6 overflow-y-auto custom-scrollbar">
           <div className="flex gap-2 border-b border-slate-800 pb-6 items-center">
              <div className="flex flex-1 gap-2">
                  {['LINE', 'REPAIR'].map(t => (
                    <button key={t} onClick={() => setActiveTab(t as any)} className={`flex-1 py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest transition ${activeTab === t ? 'bg-blue-600 text-white shadow-xl shadow-blue-500/20' : 'bg-slate-800 text-slate-500'}`}>
                        {t === 'LINE' ? 'Line Request' : 'Repair Request'}
                    </button>
                  ))}
              </div>
              <button onClick={() => setShowLineManager(true)} className="p-3 bg-slate-800 text-slate-400 rounded-xl hover:text-white transition shadow-lg"><Settings2 size={18}/></button>
           </div>
           
           <div className="space-y-6">
                {activeTab === 'REPAIR' ? (
                   <input className="w-full bg-slate-950 border border-slate-800 rounded-3xl p-6 text-white text-xl font-mono tracking-widest outline-none focus:border-blue-500" placeholder="VIN (17 CHARS)" value={formContext.vin} onChange={e => setFormContext({...formContext, vin: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '')})} maxLength={17} />
                ) : (
                   <select className="w-full bg-slate-950 border border-slate-800 rounded-3xl p-6 text-white font-black uppercase outline-none focus:border-blue-500" value={formContext.line} onChange={e => setFormContext({...formContext, line: e.target.value})}>
                        {lineOptions.map(l => <option key={l} value={l}>{l}</option>)}
                   </select>
                )}
                
                <div className="bg-slate-950 p-6 rounded-[2rem] border border-slate-800 space-y-4">
                    <input className="w-full bg-slate-900 border border-slate-800 rounded-2xl p-4 text-white text-sm font-bold uppercase" placeholder="Part Number" value={currentPart.pn} onChange={e => setCurrentPart({...currentPart, pn: e.target.value.toUpperCase()})} />
                    <input className="w-full bg-slate-900 border border-slate-800 rounded-2xl p-4 text-white text-sm font-bold uppercase" placeholder="Description" value={currentPart.name} onChange={e => setCurrentPart({...currentPart, name: e.target.value.toUpperCase()})} />
                    <div className="flex gap-4">
                        <input type="number" className="w-24 bg-slate-900 border border-slate-800 rounded-2xl p-4 text-white text-center font-black" value={currentPart.qty} onChange={e => setCurrentPart({...currentPart, qty: parseInt(e.target.value) || 1})} min={1} />
                        <button onClick={handleAddPart} className="flex-1 bg-slate-800 py-4 rounded-2xl font-black uppercase text-[10px] tracking-widest text-white hover:bg-slate-700 transition shadow-lg shadow-black/20">Append Item</button>
                    </div>
                </div>

                <div className="space-y-2">
                    {partsList.map((p, i) => (
                       <div key={i} className="flex justify-between items-center bg-slate-950 p-4 rounded-2xl border border-slate-800 animate-in fade-in zoom-in-95">
                          <div className="flex flex-col"><span className="font-mono text-xs font-black text-blue-500 leading-none">{p.pn}</span><span className="text-[10px] text-slate-300 font-bold">{p.name} (x{p.qty})</span></div>
                          <button onClick={() => setPartsList(partsList.filter((_, idx) => idx !== i))} className="p-2 text-red-500 hover:bg-red-950/20 rounded-lg transition"><Trash2 size={16}/></button>
                       </div>
                    ))}
                </div>

                <button onClick={handleSubmit} disabled={loading || (activeTab === 'REPAIR' && formContext.vin.length < 17)} className="w-full bg-emerald-600 py-6 rounded-3xl font-black text-lg text-white shadow-2xl hover:bg-emerald-700 transition active:scale-95 uppercase tracking-widest disabled:opacity-20">Submit Provision Request</button>
           </div>
        </div>

        <div className="col-span-2 bg-slate-900 rounded-[3rem] border border-slate-800 shadow-2xl flex flex-col overflow-hidden">
           <div className="p-8 bg-slate-800 border-b border-slate-700 flex justify-between items-center">
              <h3 className="text-xl font-black text-white uppercase italic tracking-tighter italic">Operational manifests</h3>
              <span className="bg-slate-950 px-4 py-1 rounded-full text-[9px] font-black text-slate-500 uppercase tracking-widest border border-slate-700">{filteredQueue.length} Active</span>
           </div>
           <div className="flex-1 overflow-auto p-8 space-y-4 custom-scrollbar">
             {filteredQueue.map(req => (
               <div key={req.id} className="bg-slate-950 p-6 rounded-[2rem] border border-slate-800 flex justify-between gap-6 shadow-xl group">
                 <div className="flex-1">
                    <div className="flex items-center gap-4 mb-2">
                        <span className="font-mono text-2xl font-black text-white tracking-tighter">{req.partNumber}</span>
                        <span className="bg-blue-600/10 text-blue-500 px-3 py-1 rounded-full text-[10px] font-black uppercase">x{req.quantity}</span>
                    </div>
                    <div className="text-slate-400 font-medium mb-4 uppercase text-xs">{req.partName}</div>
                    
                    <div className="grid grid-cols-3 gap-4 mb-4 bg-slate-900/50 p-4 rounded-xl border border-slate-800 shadow-inner">
                        <div className="space-y-1 border-r border-slate-800">
                           <p className="text-[9px] font-black text-slate-600 uppercase flex items-center gap-1"><Clock size={10}/> Requested</p>
                           <p className="text-[10px] text-slate-400 font-bold">{new Date(req.requestedAt).toLocaleString()}</p>
                        </div>
                        <div className="space-y-1 border-r border-slate-800 pl-2">
                           <p className="text-[9px] font-black text-blue-600 uppercase flex items-center gap-1"><Clock size={10}/> Approved</p>
                           <p className="text-[10px] text-blue-400 font-bold">{req.approvedAt ? new Date(req.approvedAt).toLocaleString() : '--'}</p>
                        </div>
                        <div className="space-y-1 pl-2">
                           <p className="text-[9px] font-black text-emerald-600 uppercase flex items-center gap-1"><Clock size={10}/> Received</p>
                           <p className="text-[10px] text-emerald-400 font-bold">{req.receivedAt ? new Date(req.receivedAt).toLocaleString() : '--'}</p>
                        </div>
                    </div>

                    <div className="flex gap-4 text-[9px] font-black uppercase tracking-widest text-slate-600">
                        {req.vin ? <span>VIN: <span className="text-slate-400 font-mono">{req.vin}</span></span> : <span>Node: <span className="text-slate-400">{req.line}</span></span>}
                        <span>Operator: {req.requester}</span>
                    </div>
                 </div>
                 
                 <div className="flex flex-col items-end gap-4 min-w-[200px]">
                   <span className={`px-4 py-1.5 rounded-full text-[9px] font-black uppercase tracking-widest border ${req.status === 'PENDING' ? 'bg-red-600/10 text-red-500 border-red-900/40' : 'bg-blue-600/10 text-blue-400 border-blue-900/40'}`}>{req.status}</span>
                   
                   <div className="flex gap-2">
                      {req.status === 'PENDING' && (
                        <>
                           <button onClick={() => updateStatus(req.id, 'APPROVED')} className="bg-blue-600 hover:bg-blue-700 text-white p-3 rounded-xl transition shadow-lg shadow-blue-500/20"><CheckSquare size={18}/></button>
                           <button onClick={() => updateStatus(req.id, 'REJECTED')} className="bg-red-600 hover:bg-red-700 text-white p-3 rounded-xl transition shadow-lg shadow-red-500/20"><Trash2 size={18}/></button>
                        </>
                      )}
                      {req.status === 'APPROVED' && user.permissions.includes('recebimento') && (
                         <button onClick={() => handleConfirmReceipt(req.id)} className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 rounded-xl font-black uppercase text-[10px] tracking-widest flex items-center gap-2 shadow-lg shadow-blue-500/20 transition active:scale-95 animate-in slide-in-from-right-4">
                            <PackageCheck size={18}/> Confirm Receipt
                         </button>
                      )}
                   </div>
                 </div>
               </div>
             ))}
           </div>
        </div>
      </div>

      {showLineManager && (
        <div className="fixed inset-0 bg-black/95 flex items-center justify-center z-[200] p-6 backdrop-blur-xl">
           <div className="bg-slate-900 border border-slate-800 p-12 rounded-[4rem] w-full max-w-lg shadow-2xl space-y-8 animate-in zoom-in-95 duration-200">
              <div className="flex justify-between items-center border-b border-slate-800 pb-6">
                 <h3 className="text-3xl font-black text-white uppercase italic">Line Manifest Manager</h3>
                 <button onClick={() => setShowLineManager(false)} className="text-slate-500 hover:text-white transition"><X size={32}/></button>
              </div>
              <div className="space-y-4">
                 <div className="flex gap-2">
                    <input id="new-line-input" className="flex-1 bg-slate-950 border border-slate-800 rounded-2xl p-4 text-white uppercase text-xs font-black" placeholder="Line Name" onKeyDown={e => {
                        if(e.key === 'Enter') {
                            const val = (e.currentTarget as HTMLInputElement).value;
                            if(val) { saveLines([...lineOptions, val.toUpperCase()]); e.currentTarget.value = ''; }
                        }
                    }} />
                    <button onClick={() => {
                        const el = document.getElementById('new-line-input') as HTMLInputElement;
                        if (el.value) { saveLines([...lineOptions, el.value.toUpperCase()]); el.value = ''; }
                    }} className="bg-blue-600 p-4 rounded-2xl text-white shadow-lg"><Plus/></button>
                 </div>
                 <div className="space-y-2 max-h-60 overflow-auto custom-scrollbar">
                    {lineOptions.map(l => (
                       <div key={l} className="flex justify-between items-center bg-slate-950 p-4 rounded-xl border border-slate-800 group transition hover:border-red-500/50">
                          <span className="text-xs font-black text-slate-300">{l}</span>
                          <button onClick={() => saveLines(lineOptions.filter(it => it !== l))} className="text-red-500 p-2 hover:bg-red-500/10 rounded-lg transition"><Trash2 size={16}/></button>
                       </div>
                    ))}
                 </div>
              </div>
           </div>
        </div>
      )}
    </div>
  );
}
