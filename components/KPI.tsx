
import React, { useState, useEffect, useMemo } from 'react';
import { User, ProductionBatch, RequestPart, ReworkSession, Vehicle, ParkingSpot, INITIAL_CAR_MODELS, INITIAL_COLORS } from '../types';
import { db } from '../services/supabase';
import { ArrowLeft, Clock, AlertTriangle, ListOrdered, Play, Minus, Plus, Package, Truck, Users, LayoutDashboard, Wrench, Layers, Eye, X, Edit3, CheckCircle, PackageCheck, Megaphone } from 'lucide-react';

interface Props {
  user: User;
  onBack: () => void;
}

export default function KPI({ user, onBack }: Props) {
  const [batches, setBatches] = useState<ProductionBatch[]>([]);
  const [requests, setRequests] = useState<RequestPart[]>([]);
  const [reworkSessions, setReworkSessions] = useState<ReworkSession[]>([]);
  const [boxSpots, setBoxSpots] = useState<ParkingSpot[]>([]);
  const [currentTime, setCurrentTime] = useState(Date.now());
  const [showQueueModal, setShowQueueModal] = useState(false);

  useEffect(() => {
    loadData();
    const clock = setInterval(() => setCurrentTime(Date.now()), 1000);
    const poller = setInterval(loadData, 5000);
    return () => { clearInterval(clock); clearInterval(poller); };
  }, []);

  const loadData = async () => {
    const [b, r, rw, s] = await Promise.all([
      db.getBatches(),
      db.getRequests(),
      db.getReworks(),
      db.getSpots('BOX_REPAIR')
    ]);
    setBatches(b);
    
    const filteredRequests = r.filter(req => {
        if (req.status !== 'RECEIVED') return true;
        if (!req.receivedAt) return true;
        const diff = Date.now() - new Date(req.receivedAt).getTime();
        return diff < (3 * 60 * 60 * 1000); 
    });
    setRequests(filteredRequests);
    setReworkSessions(rw.filter(s => s.status !== 'COMPLETED'));
    setBoxSpots(s.filter(spot => spot.vin !== null));
  };

  const handleDecrement = async (batchId: string, color: string) => {
    await db.decrementBatchQty(batchId, color);
    loadData();
  };

  const handleBroadcast = async () => {
    const msg = prompt("Type the static text for the Broadcast banner (appears on Andon):");
    if (!msg) return;
    try {
      await db.setLineMessage('B-Line', msg, 60);
      await db.setLineMessage('P-Line', msg, 60);
      alert("Broadcast transmitted to all Andon nodes.");
    } catch (e) {
      alert("Broadcast failed.");
    }
  };

  const formatElapsed = (start: string) => {
    const diff = currentTime - new Date(start).getTime();
    if (diff < 0) return "00:00:00";
    const s = Math.floor(diff / 1000) % 60;
    const m = Math.floor(diff / 60000) % 60;
    const h = Math.floor(diff / 3600000);
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const handleStartNewBatch = () => {
      const name = prompt("Batch ID?");
      if (!name) return;
      const line = confirm("B-Line? (Cancel for P-Line)") ? 'B-Line' : 'P-Line';
      const newBatch: ProductionBatch = {
          id: `batch-${Date.now()}`,
          name: name.toUpperCase(),
          line,
          totalQty: 10,
          models: [INITIAL_CAR_MODELS[0]],
          colors: { [INITIAL_COLORS[0]]: 10 },
          status: 'ACTIVE',
          createdAt: new Date().toISOString()
      };
      db.addBatch(newBatch).then(() => {
          db.logHistory('N/A', 'BATCH_START', user.fullName, `Started active batch ${name}`, 'KPI');
          loadData();
      });
  };

  const handleEditBatch = (batch: ProductionBatch) => {
      const newQty = parseInt(prompt(`New quantity for ${batch.name}?`, batch.totalQty.toString()) || '0');
      if (newQty > 0) {
          db.updateBatch(batch.id, { totalQty: newQty }).then(() => {
              db.logHistory('N/A', 'BATCH_EDIT', user.fullName, `Updated batch ${batch.name} quantity to ${newQty}`, 'KPI');
              loadData();
          });
      }
  };

  const renderBatchInfo = (line: 'B-Line' | 'P-Line') => {
    const active = batches.find(b => b.line === line && b.status === 'ACTIVE');
    const upcoming = batches
      .filter(b => b.line === line && b.status === 'UPCOMING')
      .sort((a,b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())[0];
    
    const accent = line === 'B-Line' ? 'text-green-500' : 'text-blue-500';

    return (
      <div className="bg-slate-900 border border-slate-800 p-8 rounded-[2.5rem] shadow-2xl flex flex-col gap-6">
         <div className="flex justify-between items-center border-b border-slate-800 pb-4">
            <h3 className="text-3xl font-black text-white uppercase italic italic">{line} Control</h3>
            <div className="flex gap-2">
               <button onClick={handleStartNewBatch} className="p-3 bg-blue-600 hover:bg-blue-700 rounded-xl transition text-white" title="Start New Batch"><Play size={18} fill="white"/></button>
               <button onClick={() => setShowQueueModal(true)} className="p-3 bg-slate-800 hover:bg-indigo-600 rounded-xl transition text-white" title="View Queue"><Eye size={18}/></button>
            </div>
         </div>

         <div className="grid grid-cols-2 gap-6">
            <div className="bg-slate-950 p-6 rounded-3xl border border-slate-800 shadow-inner group">
               <div className="flex justify-between items-start mb-4">
                  <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest block">Active Stream</span>
                  {active && <button onClick={() => handleEditBatch(active)} className="text-slate-600 hover:text-blue-500 transition opacity-0 group-hover:opacity-100"><Edit3 size={14}/></button>}
               </div>
               {active ? (
                 <div className="space-y-4">
                    <div className="flex justify-between items-end">
                       <p className="text-xl font-black text-white truncate uppercase italic">{active.name}</p>
                       <p className={`text-5xl font-mono font-black ${accent}`}>{active.totalQty}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                       {Object.entries(active.colors).filter(([_,v]) => (v as number) > 0).map(([c,v]) => (
                          <div key={c} className="flex items-center gap-2 bg-slate-900 px-3 py-1 rounded-full border border-slate-800">
                             <span className="text-[9px] font-black text-slate-400">{c}</span>
                             <span className="text-sm font-mono font-black text-white">{v as number}</span>
                             <button onClick={() => handleDecrement(active.id, c)} className="ml-1 text-slate-600 hover:text-red-500 transition"><Minus size={12}/></button>
                          </div>
                       ))}
                    </div>
                 </div>
               ) : <p className="text-slate-800 italic font-black uppercase text-xl py-4">Node Standby</p>}
            </div>

            <div className="bg-slate-950 p-6 rounded-3xl border border-slate-800 border-dashed">
               <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-4">Next Planned</span>
               {upcoming ? (
                 <div className="space-y-4">
                    <div className="flex justify-between items-end">
                       <p className="text-xl font-black text-slate-500 truncate uppercase italic">{upcoming.name}</p>
                       <p className="text-4xl font-mono font-black text-slate-700">{upcoming.totalQty}</p>
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                       {Object.entries(upcoming.colors).filter(([_,v]) => (v as number) > 0).slice(0, 6).map(([c,v]) => (
                          <div key={c} className="bg-slate-900/50 px-2 py-1 rounded border border-slate-900 text-center">
                             <span className="text-[7px] font-black text-slate-600 uppercase block truncate">{c}</span>
                             <span className="text-[10px] font-mono font-black text-slate-500">{v as number}</span>
                          </div>
                       ))}
                    </div>
                 </div>
               ) : <p className="text-slate-900 italic font-black uppercase text-xl py-4">Void</p>}
            </div>
         </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col h-full gap-6">
      <div className="flex justify-between items-center bg-slate-900 p-6 rounded-3xl border border-slate-800 shadow-2xl shrink-0">
        <div className="flex items-center gap-6">
          <button onClick={onBack} className="p-4 bg-slate-800 rounded-2xl hover:bg-slate-700 transition active:scale-95"><ArrowLeft size={24} /></button>
          <div>
            <h2 className="text-4xl font-black text-white uppercase tracking-tighter italic">KPI</h2>
            <p className="text-slate-500 font-bold text-xs uppercase tracking-widest">Global Operations Command</p>
          </div>
        </div>
        <div className="flex gap-4">
           <button onClick={handleBroadcast} className="bg-red-600 hover:bg-red-700 text-white px-8 py-4 rounded-2xl font-black uppercase tracking-widest shadow-xl shadow-red-500/20 flex items-center gap-2 transition active:scale-95 text-xs">
              <Megaphone size={18} /> Broadcast
           </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-8 flex-1 min-h-0">
         <div className="xl:col-span-2 flex flex-col gap-6 overflow-y-auto custom-scrollbar pr-2">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
               {renderBatchInfo('B-Line')}
               {renderBatchInfo('P-Line')}
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-[2.5rem] p-8 shadow-2xl space-y-8">
               <h3 className="text-2xl font-black text-white uppercase italic flex items-center gap-3"><Truck size={28} className="text-cyan-500" /> Supply manifests</h3>
               <div className="space-y-8">
                  <div className="space-y-4">
                     <h4 className="text-xs font-black text-blue-500 uppercase tracking-widest italic flex justify-between items-center">Line Provisioning Protocol</h4>
                     <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 shadow-inner">
                        <table className="w-full text-left">
                           <thead className="bg-slate-900 text-[10px] font-black uppercase text-slate-500 tracking-widest">
                              <tr>
                                 <th className="p-4">Rec. Status</th><th className="p-4">PN</th><th className="p-4">Node</th><th className="p-4">Qty</th><th className="p-4">Status</th>
                              </tr>
                           </thead>
                           <tbody className="divide-y divide-slate-900 text-xs">
                              {requests.filter(r => r.type === 'LINE').slice(0, 10).map(req => (
                                <tr key={req.id} className="hover:bg-slate-900/50 transition-colors">
                                   <td className="p-4">{req.status === 'RECEIVED' ? <CheckCircle size={16} className="text-emerald-500"/> : <div className="w-4 h-4 border border-slate-700 rounded-full"/>}</td>
                                   <td className="p-4 font-mono font-black text-cyan-400">{req.partNumber}</td>
                                   <td className="p-4 font-black text-white uppercase">{req.line}</td>
                                   <td className="p-4 font-mono font-black text-lg">{req.quantity}</td>
                                   <td className="p-4"><span className={`px-2 py-0.5 rounded text-[9px] font-black uppercase ${
                                       req.status === 'PENDING' ? 'bg-red-600/10 text-red-500' : 
                                       req.status === 'APPROVED' ? 'bg-blue-600/10 text-blue-500' : 
                                       req.status === 'RECEIVED' ? 'bg-emerald-600/10 text-emerald-500' : 'bg-slate-800 text-slate-500'}`}>{req.status}</span></td>
                                </tr>
                              ))}
                           </tbody>
                        </table>
                     </div>
                  </div>

                  <div className="space-y-4">
                     <h4 className="text-xs font-black text-orange-500 uppercase tracking-widest italic flex justify-between items-center">Repair Provisioning Protocol</h4>
                     <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 shadow-inner">
                        <table className="w-full text-left">
                           <thead className="bg-slate-900 text-[10px] font-black uppercase text-slate-500 tracking-widest">
                              <tr>
                                 <th className="p-4">Rec. Status</th><th className="p-4">PN</th><th className="p-4">VIN (8)</th><th className="p-4">Qty</th><th className="p-4">Status</th>
                              </tr>
                           </thead>
                           <tbody className="divide-y divide-slate-900 text-xs">
                              {requests.filter(r => r.type === 'REPAIR').slice(0, 10).map(req => (
                                <tr key={req.id} className="hover:bg-slate-900/50 transition-colors">
                                   <td className="p-4">{req.status === 'RECEIVED' ? <CheckCircle size={16} className="text-emerald-500"/> : <div className="w-4 h-4 border border-slate-700 rounded-full"/>}</td>
                                   <td className="p-4 font-mono font-black text-cyan-400">{req.partNumber}</td>
                                   <td className="p-4 font-mono text-white italic">{req.vin?.slice(-8)}</td>
                                   <td className="p-4 font-mono font-black text-lg">{req.quantity}</td>
                                   <td className="p-4"><span className={`px-2 py-0.5 rounded text-[9px] font-black uppercase ${
                                       req.status === 'PENDING' ? 'bg-red-600/10 text-red-500' : 
                                       req.status === 'APPROVED' ? 'bg-blue-600/10 text-blue-500' : 
                                       req.status === 'RECEIVED' ? 'bg-emerald-600/10 text-emerald-500' : 'bg-slate-800 text-slate-500'}`}>{req.status}</span></td>
                                </tr>
                              ))}
                           </tbody>
                        </table>
                     </div>
                  </div>
               </div>
            </div>
         </div>

         <div className="bg-slate-900/50 border border-slate-800 rounded-[3rem] p-8 flex flex-col gap-10 shadow-2xl overflow-hidden shrink-0">
            <div className="flex-1 flex flex-col min-h-0">
               <h3 className="text-xl font-black text-white uppercase italic flex items-center gap-3 mb-6 shrink-0"><Users size={20} className="text-emerald-500" /> Online Operators</h3>
               <div className="flex-1 overflow-auto custom-scrollbar space-y-3">
                  {reworkSessions.map(sess => (
                    <div key={sess.id} className="bg-slate-950 p-5 rounded-[2rem] border border-slate-800 flex justify-between items-center shadow-lg group transition hover:border-emerald-500/30">
                       <div>
                          <p className="text-sm font-black text-white uppercase italic">{sess.user}</p>
                          <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest mt-1 italic">REF: {sess.vin.slice(-8)}</p>
                       </div>
                       <div className="text-right">
                          <p className="text-lg font-mono font-black text-emerald-500 leading-none">{formatElapsed(sess.startTime)}</p>
                          <span className={`text-[7px] font-black uppercase tracking-tighter ${sess.status === 'PAUSED' ? 'text-yellow-500' : 'text-slate-600'}`}>{sess.status}</span>
                       </div>
                    </div>
                  ))}
               </div>
            </div>

            <div className="flex-1 flex flex-col min-h-0 border-t border-slate-800 pt-10">
               <h3 className="text-xl font-black text-white uppercase italic flex items-center gap-3 mb-6 shrink-0"><Wrench size={20} className="text-blue-500" /> Restoring Units</h3>
               <div className="flex-1 overflow-auto custom-scrollbar space-y-3">
                  {boxSpots.map(spot => (
                    <div key={spot.id} className="bg-slate-950 p-5 rounded-[2rem] border border-slate-800 flex justify-between items-center shadow-lg group transition hover:border-blue-500/30">
                       <div>
                          <p className="text-lg font-mono font-black text-blue-500 leading-none uppercase">{spot.vin?.slice(-8)}</p>
                          <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest mt-1 italic">Vector {spot.id} | {spot.shop}</p>
                       </div>
                       <div className="text-right">
                          <p className="text-lg font-mono font-black text-white leading-none">{formatElapsed(spot.allocatedAt!)}</p>
                          <span className="text-[8px] bg-blue-500/10 px-2 py-0.5 rounded-full text-blue-500 font-black uppercase tracking-tighter">Allocated</span>
                       </div>
                    </div>
                  ))}
               </div>
            </div>
         </div>
      </div>

      {showQueueModal && (
        <div className="fixed inset-0 bg-black/95 flex items-center justify-center z-[200] p-6 backdrop-blur-xl">
           <div className="bg-slate-900 border border-slate-800 p-12 rounded-[4rem] w-full max-w-4xl shadow-2xl space-y-8 max-h-[80vh] flex flex-col overflow-hidden">
              <div className="flex justify-between items-center border-b border-slate-800 pb-6">
                 <h3 className="text-3xl font-black text-white uppercase italic flex items-center gap-4"><Layers size={32} className="text-blue-500"/> Sequence Protocol Master</h3>
                 <button onClick={() => setShowQueueModal(false)} className="text-slate-500 hover:text-white transition"><X size={32}/></button>
              </div>
              <div className="flex-1 overflow-auto custom-scrollbar space-y-4 pr-4">
                 {batches.sort((a,b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()).map((batch, idx) => (
                   <div key={batch.id} className="bg-slate-950 p-8 rounded-[2rem] border border-slate-800 flex justify-between items-center gap-8 shadow-xl hover:border-blue-500/30 transition group">
                      <div className="flex items-center gap-8">
                         <span className="text-4xl font-mono font-black text-slate-800 italic group-hover:text-blue-900 transition">#{idx+1}</span>
                         <div>
                            <h4 className="text-2xl font-black text-white uppercase tracking-tighter italic leading-none">{batch.name}</h4>
                            <span className="text-[10px] bg-blue-600/10 text-blue-500 px-3 py-1 rounded-full font-black uppercase tracking-widest mt-2 inline-block border border-blue-500/20">{batch.line}</span>
                         </div>
                      </div>
                      <div className="flex-1 flex gap-4 overflow-hidden">
                         {Object.entries(batch.colors).map(([c,v]) => (
                            <div key={c} className="bg-slate-900 px-3 py-1 rounded-lg border border-slate-800 whitespace-nowrap">
                               <span className="text-[8px] font-black text-slate-500 mr-2">{c}</span>
                               <span className="text-sm font-mono font-bold text-slate-300">{v as number}</span>
                            </div>
                         ))}
                      </div>
                      <div className="flex gap-2">
                         <button onClick={() => handleEditBatch(batch)} className="p-3 bg-slate-800 hover:bg-blue-600 rounded-xl transition text-white"><Edit3 size={20}/></button>
                         <button onClick={async () => {
                             if(confirm("Advance this batch to ACTIVE?")) {
                                 await db.updateBatch(batch.id, { status: 'ACTIVE' });
                                 loadData();
                             }
                         }} className="p-3 bg-slate-800 hover:bg-emerald-600 rounded-xl transition text-white"><Play size={20} fill="currentColor"/></button>
                      </div>
                   </div>
                 ))}
              </div>
           </div>
        </div>
      )}
    </div>
  );
}
