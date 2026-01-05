
import React, { useState, useEffect, useMemo } from 'react';
import { User, Vehicle, INITIAL_CAR_MODELS, INITIAL_COLORS, INITIAL_DESTINATIONS, ResponsibleTask, INITIAL_RESPONSIBLE_AREAS } from '../types';
import { db } from '../services/supabase';
import { ArrowLeft, Plus, Edit, Check, Loader2, Search, X, Settings2, UserPlus, CheckSquare, Clock, AlertCircle, Download } from 'lucide-react';

interface FastRepairProps {
  user: User;
  onBack: () => void;
}

export default function FastRepair({ user, onBack }: FastRepairProps) {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showDetailModal, setShowDetailModal] = useState<Vehicle | null>(null);
  const [showMetadataModal, setShowMetadataModal] = useState(false);
  const [search, setSearch] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const [models, setModels] = useState<string[]>(INITIAL_CAR_MODELS);
  const [colors, setColors] = useState<string[]>(INITIAL_COLORS);
  const [destinations, setDestinations] = useState<string[]>(INITIAL_DESTINATIONS);
  const [respAreas, setRespAreas] = useState<string[]>(INITIAL_RESPONSIBLE_AREAS);

  const [formMode, setFormMode] = useState<'ADD' | 'EDIT'>('ADD');
  const [newCar, setNewCar] = useState<Partial<Vehicle>>({
    vin: '', model: models[0], color: colors[0], origin: 'FINAL LINE', destination: destinations[0], responsibles: []
  });
  const [originType, setOriginType] = useState('FINAL LINE');
  const [customOrigin, setCustomOrigin] = useState('');

  const canEdit = user.role === 'Admin' || user.permissions.includes('EDIT_FAST_REPAIR');

  useEffect(() => { refresh(); }, []);

  const refresh = async () => {
    setLoading(true);
    try {
      const data = await db.getVehicles();
      setVehicles(data);
    } catch (err) { console.error(err); } 
    finally { setLoading(false); }
  };

  const handleExport = () => {
    const dataToExport = vehicles.map(v => ({
        'VIN Number': v.vin,
        'Model': v.model,
        'Color': v.color,
        'Responsible': v.createdBy,
        'Origin': v.origin,
        'Target': v.destination,
        'Status': v.status,
        'Created At': new Date(v.createdAt).toLocaleString(),
        'Finished At': v.finishedAt ? new Date(v.finishedAt).toLocaleString() : '',
        'Observations': v.observations,
        'Assigned Tasks': v.responsibles?.map(r => `${r.area}: ${r.name} (${r.completed ? 'DONE' : 'PENDING'})`).join(' | ')
    }));
    db.exportData(dataToExport, `Fast_Repair_Database`);
  };

  const handleSave = async () => {
    if (!newCar.vin || newCar.vin.trim().length !== 17) return alert('VIN must be 17 characters.');
    setIsSaving(true);
    try {
        const finalOrigin = originType === 'Others' ? customOrigin.toUpperCase() : originType;
        const payload: Vehicle = {
          vin: newCar.vin.trim().toUpperCase(),
          model: newCar.model || models[0],
          color: newCar.color || colors[0],
          origin: finalOrigin,
          destination: newCar.destination || destinations[0],
          status: (newCar.destination === 'AOFF' ? 'AOFF' : (newCar.destination === 'OFFLINE' ? 'OFFLINE' : 'FAST REPAIR')) as any,
          observations: newCar.observations || '',
          createdAt: formMode === 'ADD' ? new Date().toISOString() : (newCar.createdAt || new Date().toISOString()),
          createdBy: user.fullName,
          history: [],
          responsibles: newCar.responsibles || []
        };
        if(formMode === 'ADD') await db.addVehicle(payload);
        else await db.updateVehicle(payload.vin, payload);
        setShowAddModal(false);
        refresh();
    } catch (err: any) { alert(err.message); } 
    finally { setIsSaving(false); }
  };

  const openEdit = (car: Vehicle) => {
      setFormMode('EDIT');
      setNewCar({ ...car });
      setOriginType(['FINAL LINE', 'PARKING'].includes(car.origin) ? car.origin : 'Others');
      setCustomOrigin(!['FINAL LINE', 'PARKING'].includes(car.origin) ? car.origin : '');
      setShowDetailModal(null);
      setShowAddModal(true);
  };

  const handleMetadataAction = (type: string, action: string, value: string) => {
    if (action === 'add') {
      const name = prompt(`Add ${type}:`)?.toUpperCase();
      if (!name) return;
      if (type === 'model') setModels([...models, name]);
      if (type === 'color') setColors([...colors, name]);
      if (type === 'area') setRespAreas([...respAreas, name]);
    } else {
      if (type === 'model') setModels(models.filter(m => m !== value));
      if (type === 'color') setColors(colors.filter(c => c !== value));
      if (type === 'area') setRespAreas(respAreas.filter(a => a !== value));
    }
  };

  const toggleResponsibleStatus = async (vehicle: Vehicle, taskId: string) => {
    const updated = (vehicle.responsibles || []).map(t => {
      if (t.id === taskId) return { ...t, completed: !t.completed, completedAt: !t.completed ? new Date().toISOString() : undefined };
      return t;
    });
    await db.updateVehicle(vehicle.vin, { responsibles: updated });
    setShowDetailModal({ ...vehicle, responsibles: updated });
    refresh();
  };

  const addResponsibleToVin = async (vehicle: Vehicle) => {
    const area = prompt("Area?", respAreas[0]);
    if (!area) return;
    const name = prompt("Name?");
    if (!name) return;
    const newTask: ResponsibleTask = { id: `task-${Date.now()}`, area, name, completed: false };
    const updated = [...(vehicle.responsibles || []), newTask];
    await db.updateVehicle(vehicle.vin, { responsibles: updated });
    setShowDetailModal({ ...vehicle, responsibles: updated });
    refresh();
  };

  return (
    <div className="flex flex-col h-full gap-6">
      <div className="flex justify-between items-center bg-slate-900 p-6 rounded-3xl border border-slate-800 shadow-2xl shrink-0">
        <div className="flex items-center gap-6">
          <button onClick={onBack} className="p-4 bg-slate-800 rounded-2xl hover:bg-slate-700 active:scale-95 transition"><ArrowLeft size={24} /></button>
          <div>
            <h2 className="text-4xl font-black text-white uppercase tracking-tighter italic">Fast Repair</h2>
            <p className="text-slate-500 font-bold text-xs uppercase tracking-widest">Rapid Intervention Workflow</p>
          </div>
        </div>
        <div className="flex gap-4">
           <button onClick={handleExport} className="p-4 bg-emerald-600 text-white rounded-2xl hover:bg-emerald-700 transition shadow-lg" title="Export Manifest"><Download size={24}/></button>
           <button onClick={() => setShowMetadataModal(true)} className="p-4 bg-slate-800 text-slate-400 rounded-2xl hover:text-white transition shadow-lg border border-slate-700"><Settings2 size={24}/></button>
           <button onClick={() => { setFormMode('ADD'); setNewCar({ vin: '', model: models[0], color: colors[0], origin: 'FINAL LINE', destination: destinations[0], responsibles: [] }); setShowAddModal(true); }} className="bg-blue-600 px-8 py-4 rounded-2xl flex items-center gap-2 hover:bg-blue-700 shadow-xl font-black uppercase tracking-widest text-xs">
             <Plus size={18} /> Add Entry
           </button>
        </div>
      </div>

      <div className="flex-1 bg-slate-900/40 rounded-[3rem] border border-slate-800/50 p-8 shadow-2xl overflow-y-auto custom-scrollbar">
        <div className="relative mb-8 group">
          <Search className="absolute left-6 top-6 text-slate-600" size={24} />
          <input className="w-full bg-slate-950 p-6 pl-16 rounded-[2rem] text-white font-mono tracking-widest border border-slate-800 outline-none focus:border-blue-600 shadow-inner uppercase" placeholder="FILTER VEHICLES BY VIN..." value={search} onChange={e => setSearch(e.target.value.toUpperCase())} />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {vehicles.filter(v => v.vin.includes(search)).map(car => (
            <div key={car.vin} onClick={() => setShowDetailModal(car)} className={`p-8 rounded-[2rem] border-2 flex flex-col gap-4 cursor-pointer transition-all hover:scale-[1.02] shadow-xl ${car.status === 'AOFF' ? 'bg-emerald-950/10 border-emerald-500/20' : 'bg-slate-900 border-slate-800 hover:border-blue-500/40'}`}>
               <div className="flex justify-between items-start">
                  <div className="font-mono text-2xl font-black text-white italic">{car.vin.slice(-8)}</div>
                  <span className={`px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest border ${car.status === 'AOFF' ? 'bg-emerald-600 border-emerald-500 text-white' : 'bg-slate-800 border-slate-700 text-slate-500'}`}>{car.status}</span>
               </div>
               <p className="text-xs text-slate-400 font-bold uppercase">{car.model} | {car.color}</p>
            </div>
          ))}
        </div>
      </div>

      {showDetailModal && (
        <div className="fixed inset-0 bg-black/95 flex items-center justify-center z-[150] p-6 backdrop-blur-xl overflow-y-auto">
           <div className="bg-slate-900 border border-slate-800 p-12 rounded-[4rem] w-full max-w-4xl shadow-2xl space-y-10 my-auto">
              <div className="flex justify-between border-b border-slate-800 pb-8">
                 <div className="space-y-2">
                    <h3 className="text-5xl font-black text-white italic uppercase tracking-tighter">{showDetailModal.vin}</h3>
                    <div className="flex gap-4">
                       <span className="bg-blue-600/10 text-blue-500 border border-blue-500/20 px-4 py-1 rounded-full text-[10px] font-black uppercase tracking-widest">{showDetailModal.model}</span>
                       <span className="bg-slate-800 text-slate-400 px-4 py-1 rounded-full text-[10px] font-black uppercase tracking-widest">{showDetailModal.color}</span>
                    </div>
                 </div>
                 <div className="flex gap-4">
                    {canEdit && <button onClick={() => openEdit(showDetailModal)} className="p-4 bg-slate-800 text-blue-500 rounded-2xl hover:bg-blue-600 hover:text-white transition"><Edit size={32}/></button>}
                    <button onClick={() => setShowDetailModal(null)} className="text-slate-500 hover:text-white transition"><X size={40}/></button>
                 </div>
              </div>

              <div className="grid grid-cols-2 gap-12">
                 <div className="space-y-6">
                    <div className="bg-slate-950 p-8 rounded-[2rem] border border-slate-800 space-y-4 shadow-inner">
                       <h4 className="text-[10px] font-black uppercase text-slate-600 tracking-widest border-b border-slate-900 pb-2">Technical Path Protocol</h4>
                       <div className="space-y-2">
                           <p className="text-xs text-slate-400 flex justify-between">Origin Node: <span className="text-white font-black italic">{showDetailModal.origin}</span></p>
                           <p className="text-xs text-slate-400 flex justify-between">Target Vector: <span className="text-white font-black italic">{showDetailModal.destination}</span></p>
                           <p className="text-xs text-slate-400 flex justify-between">Logistics Resp: <span className="text-blue-500 font-black italic">{showDetailModal.createdBy}</span></p>
                       </div>
                    </div>
                    <div className="bg-slate-950 p-8 rounded-[2rem] border border-slate-800 h-40 overflow-auto text-xs italic text-slate-300 shadow-inner">
                        {showDetailModal.observations || 'No technical observations recorded for this unit.'}
                    </div>
                 </div>

                 <div className="space-y-6">
                    <div className="flex justify-between items-center">
                       <h4 className="text-xl font-black text-white uppercase italic">Workstation Ops</h4>
                       <button onClick={() => addResponsibleToVin(showDetailModal)} className="bg-blue-600 p-3 rounded-2xl text-white shadow-lg shadow-blue-500/20 active:scale-95 transition"><UserPlus size={20}/></button>
                    </div>
                    <div className="space-y-3 max-h-[350px] overflow-y-auto pr-2 custom-scrollbar">
                       {showDetailModal.responsibles?.map(task => (
                          <div key={task.id} className={`p-6 rounded-[2rem] border-2 flex items-center justify-between transition-all ${task.completed ? 'bg-emerald-600/10 border-emerald-500/30' : 'bg-slate-950 border-slate-800'}`}>
                             <div className="flex items-center gap-4">
                                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center font-black text-xs ${task.completed ? 'bg-emerald-600 text-white shadow-lg' : 'bg-slate-800 text-slate-500'}`}>{task.area.slice(0,2).toUpperCase()}</div>
                                <div>
                                   <p className="text-sm font-black text-white uppercase">{task.name}</p>
                                   <div className="flex items-center gap-2 mt-1">
                                      {task.completed ? <CheckSquare size={14} className="text-emerald-500" /> : <Clock size={14} className="text-yellow-500" />}
                                      <span className={`text-[9px] font-black uppercase tracking-widest ${task.completed ? 'text-emerald-500' : 'text-yellow-500'}`}>{task.completed ? 'COMPLETED' : 'PENDING'}</span>
                                   </div>
                                </div>
                             </div>
                             <button onClick={() => toggleResponsibleStatus(showDetailModal, task.id)} className={`p-3 rounded-xl transition ${task.completed ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-500/30' : 'bg-slate-800 text-slate-500 hover:text-emerald-500'}`}><Check size={24}/></button>
                          </div>
                       ))}
                       {(!showDetailModal.responsibles || showDetailModal.responsibles.length === 0) && <div className="text-center py-10 opacity-10 font-black uppercase tracking-widest">No assigned operators</div>}
                    </div>
                 </div>
              </div>
           </div>
        </div>
      )}
    </div>
  );
}
