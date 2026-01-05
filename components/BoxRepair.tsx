
import React, { useState, useEffect, useMemo } from 'react';
import { User, ParkingSpot, SHOPS } from '../types';
import { db } from '../services/supabase';
import { Search, ArrowLeft, Plus, Minus, Edit3, MapPin, Trash2, Megaphone, Settings, Clock, Loader2, Package, X, Star, ShieldCheck, Download, Move } from 'lucide-react';

interface BoxRepairProps {
  user: User;
  onBack: () => void;
  mode?: 'BOX_REPAIR' | 'PARKING';
}

export default function BoxRepair({ user, onBack, mode = 'BOX_REPAIR' }: BoxRepairProps) {
  const [spots, setSpots] = useState<ParkingSpot[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchVin, setSearchVin] = useState('');
  const [highlightedSpotId, setHighlightedSpotId] = useState<string | null>(null);
  const [selectedSpot, setSelectedSpot] = useState<ParkingSpot | null>(null);
  const [isEditMode, setIsEditMode] = useState(false);
  const [isMoveMode, setIsMoveMode] = useState(false);
  
  const [allocationForm, setAllocationForm] = useState({ 
    vin: '', 
    shop: SHOPS[0], 
    observations: '', 
    missingParts: [] as string[],
    currentPart: ''
  });
  const [isManageMode, setIsManageMode] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const canManageLayout = user.role === 'Admin' || user.permissions.includes('MANAGE_LAYOUT');
  const canManageLanes = user.role === 'Admin' || user.permissions.includes('MANAGE_LANES');
  const canSetPriority = user.role === 'Admin' || user.permissions.includes('SET_PRIORITY');
  const canCallQuality = user.role === 'Admin' || user.permissions.includes('CALL_QUALITY');

  useEffect(() => {
    loadSpots();
    const interval = setInterval(loadSpots, 5000);
    return () => clearInterval(interval);
  }, [mode]);

  const loadSpots = async () => {
    try {
      const data = await db.getSpots(mode);
      setSpots(data);
      setLoading(false);
    } catch (error) {
      console.error(error);
    }
  };

  const handleExport = () => {
    const allocated = spots.filter(s => s.vin);
    const dataToExport = allocated.map(s => ({
        'VIN Number': s.vin,
        'Spot ID': s.id,
        'Spot Number': s.number,
        'Lane': s.lane,
        'Responsible': s.allocatedBy,
        'Shop': s.shop,
        'Allocated At': s.allocatedAt ? new Date(s.allocatedAt).toLocaleString() : '',
        'Missing Parts': s.missingParts,
        'Observations': s.observations
    }));
    db.exportData(dataToExport, `${mode}_Allocated_Units`);
  };

  const handleSearch = () => {
    if (!searchVin) return;
    const found = spots.find(s => s.vin && (s.vin === searchVin || s.vin.endsWith(searchVin)));
    if (found) {
      setHighlightedSpotId(found.id);
      setTimeout(() => setHighlightedSpotId(null), 8000);
      document.getElementById(`spot-${found.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const handleSpotClick = async (spot: ParkingSpot) => {
    if (user.role === 'Visitor' || isSubmitting) return;

    if (isMoveMode && selectedSpot) {
      if (spot.vin) {
        alert("Target spot is occupied.");
        return;
      }
      if (confirm(`Move VIN ${selectedSpot.vin} to spot ${spot.id}?`)) {
        setIsSubmitting(true);
        try {
          await db.moveCar(selectedSpot.id, spot.id, user.fullName);
          setSelectedSpot(null);
          setIsMoveMode(false);
          await loadSpots();
        } catch (e: any) {
          alert(e.message);
        } finally {
          setIsSubmitting(false);
        }
      }
      return;
    }

    setAllocationForm({ 
      vin: spot.vin || '', 
      shop: spot.shop || SHOPS[0], 
      observations: spot.observations || '', 
      missingParts: spot.missingParts ? spot.missingParts.split(', ') : [],
      currentPart: ''
    });
    setIsEditMode(!!spot.vin);
    setSelectedSpot(spot);
  };

  const handleTogglePriority = async () => {
    if (!selectedSpot || isSubmitting) return;
    setIsSubmitting(true);
    const newState = !selectedSpot.priority;
    await db.updateSpot(selectedSpot.id, { priority: newState });
    await db.logHistory(selectedSpot.vin || 'N/A', 'PRIORITY_UPDATE', user.fullName, `Priority set to ${newState} for spot ${selectedSpot.id}`, mode);
    setSelectedSpot(null);
    loadSpots();
    setIsSubmitting(false);
  };

  const handleCallQuality = async () => {
    if (!selectedSpot || isSubmitting) return;
    setIsSubmitting(true);
    const newState = !selectedSpot.callQuality;
    const newCount = newState ? (selectedSpot.qualityCallCount || 0) + 1 : (selectedSpot.qualityCallCount || 0);
    await db.updateSpot(selectedSpot.id, { callQuality: newState, qualityCallCount: newCount });
    if (newState) await db.logHistory(selectedSpot.vin || 'N/A', 'QUALITY_CALL', user.fullName, `Quality called for spot ${selectedSpot.id}`, mode);
    setSelectedSpot(null);
    loadSpots();
    setIsSubmitting(false);
  };

  const addMissingPart = () => {
    if (!allocationForm.currentPart.trim()) return;
    setAllocationForm({
      ...allocationForm,
      missingParts: [...allocationForm.missingParts, allocationForm.currentPart.toUpperCase()],
      currentPart: ''
    });
  };

  const handleAllocate = async () => {
    if (!selectedSpot || isSubmitting) return;
    if (allocationForm.vin.trim().length !== 17) {
      alert("VIN must be exactly 17 characters.");
      return;
    }
    
    setIsSubmitting(true);
    try {
      const partsStr = allocationForm.missingParts.join(', ');
      await db.updateSpot(selectedSpot.id, { 
        vin: allocationForm.vin.trim().toUpperCase(), 
        allocatedBy: selectedSpot.allocatedBy || user.fullName, 
        allocatedAt: selectedSpot.allocatedAt || new Date().toISOString(), 
        shop: allocationForm.shop,
        observations: allocationForm.observations,
        missingParts: partsStr,
        missingPartsFinalized: false
      });
      const action = isEditMode ? 'UPDATE_ALLOCATION' : 'ALLOCATION';
      await db.logHistory(allocationForm.vin, action, user.fullName, `Allocated/Updated to ${selectedSpot.id}. Parts: ${partsStr}`, mode);
      setSelectedSpot(null);
      await loadSpots();
    } catch (err) {
      alert("Allocation failed.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeallocate = async () => {
    if (!selectedSpot || !selectedSpot.vin || isSubmitting) return;
    setIsSubmitting(true);
    try {
      await db.updateSpot(selectedSpot.id, { vin: null, allocatedBy: null, allocatedAt: null, shop: null, waitingParts: false, priority: false, callQuality: false, observations: '', missingParts: '', missingPartsFinalized: false });
      await db.logHistory(selectedSpot.vin, 'DEALLOCATION', user.fullName, `Removed from ${selectedSpot.id}`, mode);
      setSelectedSpot(null);
      await loadSpots();
    } catch (err) {
      alert("Deallocation failed.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Lane Management
  const handleAddLane = async () => {
    const name = prompt("Lane Name?");
    if (!name) return;
    const qty = parseInt(prompt("Spots Quantity?", "10") || "10");
    await db.addNewLane(mode, name.toUpperCase(), qty);
    loadSpots();
  };

  const handleRenameLane = async (oldName: string) => {
    const newName = prompt("New Lane Name?", oldName);
    if (!newName || newName === oldName) return;
    await db.renameLane(mode, oldName, newName.toUpperCase());
    loadSpots();
  };

  const handleUpdateLaneSpots = async (lane: string, currentQty: number, delta: number) => {
    const target = currentQty + delta;
    if (target < 1) return;
    await db.updateLaneSpots(mode, lane, target);
    loadSpots();
  };

  const lanes = useMemo(() => {
    const grouped: Record<string, ParkingSpot[]> = {};
    spots.forEach(spot => {
      if (!grouped[spot.lane]) grouped[spot.lane] = [];
      grouped[spot.lane].push(spot);
    });
    return grouped;
  }, [spots]);

  return (
    <div className="flex flex-col h-full gap-6">
      <div className="flex justify-between items-center bg-slate-900 p-6 rounded-3xl border border-slate-800 shadow-2xl shrink-0">
        <div className="flex items-center gap-6">
          <button onClick={onBack} className="p-4 bg-slate-800 rounded-2xl hover:bg-slate-700 shadow-lg active:scale-95">
             <ArrowLeft size={24} />
          </button>
          <div>
            <h2 className="text-4xl font-black text-white uppercase tracking-tighter italic">{mode === 'BOX_REPAIR' ? 'Box Repair' : 'Parking'}</h2>
            <p className="text-slate-500 font-bold text-xs uppercase tracking-widest">Site Management Protocol</p>
          </div>
        </div>
        
        <div className="flex gap-4 items-center">
           <div className="flex bg-slate-950 rounded-2xl border border-slate-800 overflow-hidden focus-within:border-blue-500 transition-all">
             <input type="text" placeholder="SEARCH VIN..." className="bg-transparent px-6 py-4 outline-none w-48 text-xs font-mono font-bold uppercase" value={searchVin} onChange={e => setSearchVin(e.target.value.toUpperCase())} />
             <button onClick={handleSearch} className="px-6 bg-blue-600 hover:bg-blue-700 transition text-white"><Search size={20} /></button>
           </div>
           {canManageLayout && (
             <button onClick={() => setIsManageMode(!isManageMode)} className={`p-4 rounded-2xl border transition-all ${isManageMode ? 'bg-blue-600 border-blue-400' : 'bg-slate-800 border-slate-700 text-slate-500'}`} title="Manage Layout"><Settings size={24}/></button>
           )}
           <button onClick={handleExport} className="p-4 bg-emerald-600 text-white rounded-2xl shadow-lg hover:bg-emerald-700 transition" title="Export Allocated Units"><Download size={24}/></button>
        </div>
      </div>

      {isManageMode && (
        <div className="bg-slate-900 border border-blue-900/30 p-6 rounded-[2rem] flex gap-4 animate-in slide-in-from-top-4 duration-300">
           <button onClick={handleAddLane} className="bg-blue-600 text-white px-6 py-3 rounded-xl font-black uppercase text-[10px] tracking-widest flex items-center gap-2 shadow-lg"><Plus size={16}/> New Lane</button>
           {isMoveMode && (
             <div className="flex-1 flex justify-center items-center bg-blue-600/10 border border-blue-500/30 rounded-xl px-6 text-blue-400 font-black uppercase text-[10px] tracking-widest animate-pulse">
                Select target spot for move protocol...
                <button onClick={() => setIsMoveMode(false)} className="ml-4 text-white hover:text-red-400"><X size={16}/></button>
             </div>
           )}
        </div>
      )}

      <div className="flex-1 bg-slate-900/40 rounded-[3rem] border border-slate-800/50 p-8 shadow-2xl overflow-y-auto custom-scrollbar">
          <div className="flex flex-col gap-12 min-w-[1200px]">
            {Object.keys(lanes).sort().map(lane => (
              <div key={lane} className="flex flex-col gap-4 animate-in fade-in slide-in-from-left-4 duration-500">
                 <div className="flex items-center gap-4">
                    <div className="bg-blue-600 text-white font-black px-10 py-2 rounded-2xl shadow-xl italic tracking-tighter uppercase text-lg">LANE {lane}</div>
                    {isManageMode && (
                      <div className="flex gap-2">
                        <button onClick={() => handleRenameLane(lane)} className="p-2 bg-slate-800 text-slate-400 rounded-lg hover:text-white"><Edit3 size={16}/></button>
                        <button onClick={() => handleUpdateLaneSpots(lane, lanes[lane].length, 1)} className="p-2 bg-slate-800 text-emerald-500 rounded-lg hover:bg-emerald-900/20"><Plus size={16}/></button>
                        <button onClick={() => handleUpdateLaneSpots(lane, lanes[lane].length, -1)} className="p-2 bg-slate-800 text-red-500 rounded-lg hover:bg-red-900/20"><Minus size={16}/></button>
                        <button onClick={() => confirm(`Delete Lane ${lane}?`) && db.deleteLane(mode, lane).then(loadSpots)} className="p-2 bg-slate-800 text-red-700 rounded-lg hover:bg-red-900/40"><Trash2 size={16}/></button>
                      </div>
                    )}
                 </div>
                 <div className="grid grid-cols-10 gap-3">
                    {lanes[lane].map(spot => {
                      let visualClasses = "bg-slate-950 border-slate-800 hover:border-slate-700";
                      if (spot.callQuality) visualClasses = "animate-blink-green-neon border-green-500 bg-green-950/20";
                      else if (spot.priority) visualClasses = "animate-blink-red-neon border-red-500 shadow-xl";
                      else if (spot.vin) visualClasses = "bg-slate-900 border-red-900/50 shadow-lg";

                      return (
                        <div key={spot.id} id={`spot-${spot.id}`} onClick={() => handleSpotClick(spot)} className={`relative aspect-[3/4] border-2 flex flex-col p-3 cursor-pointer transition-all duration-300 rounded-[1.5rem] ${visualClasses} ${highlightedSpotId === spot.id ? 'ring-4 ring-white scale-105 z-10' : ''} ${isMoveMode && spot.vin ? 'opacity-30' : ''}`}>
                           <div className="text-[10px] font-black text-slate-600 mb-2 uppercase tracking-widest">{spot.number}</div>
                           {spot.vin ? (
                             <div className="flex-1 flex flex-col justify-center items-center gap-2">
                                <div className="text-[11px] font-black bg-slate-950 px-2 py-1 rounded-lg text-white font-mono tracking-tighter">{spot.vin.slice(-6)}</div>
                                <div className="text-[8px] font-black text-blue-500 uppercase leading-none bg-blue-500/10 px-2 py-1 rounded-full border border-blue-500/20">{spot.shop}</div>
                             </div>
                           ) : <div className="flex-1 flex items-center justify-center opacity-5"><MapPin size={20} /></div>}
                           <div className="text-[7px] text-center text-slate-800 mt-2 font-black uppercase tracking-widest truncate">{spot.id}</div>
                        </div>
                      );
                    })}
                 </div>
              </div>
            ))}
          </div>
      </div>

      {selectedSpot && !isMoveMode && (
        <div className="fixed inset-0 bg-black/95 flex items-center justify-center z-[100] backdrop-blur-xl p-6 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 p-10 rounded-[3rem] w-full max-w-xl shadow-2xl space-y-8 my-auto animate-in zoom-in-95 duration-200">
            <div className="flex justify-between items-center border-b border-slate-800 pb-6">
                <h3 className="text-3xl font-black text-white uppercase italic tracking-tighter">{isEditMode ? 'EDIT PROTOCOL' : 'ALLOCATION'} {selectedSpot.id}</h3>
                <button onClick={() => setSelectedSpot(null)} className="text-slate-500 hover:text-white transition"><X size={32}/></button>
            </div>

            {(selectedSpot.vin && !isEditMode) ? (
              <div className="space-y-6">
                <div className="bg-slate-950 p-6 rounded-3xl space-y-4 border border-slate-800 shadow-inner">
                  <div className="flex justify-between border-b border-slate-900 pb-3"><span className="text-xs text-slate-500 font-black uppercase">VIN Reference:</span><span className="font-mono text-xl font-black text-blue-500">{selectedSpot.vin}</span></div>
                  <div className="flex justify-between border-b border-slate-900 pb-3"><span className="text-xs text-slate-500 font-black uppercase">Responsibility:</span><span className="text-sm font-black text-white uppercase">{selectedSpot.shop}</span></div>
                  <div className="flex justify-between"><span className="text-xs text-slate-500 font-black uppercase">Operator:</span><span className="text-xs font-bold text-slate-400 uppercase">{selectedSpot.allocatedBy}</span></div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <button onClick={handleTogglePriority} className={`py-4 rounded-2xl font-black text-xs uppercase flex flex-col items-center gap-2 transition ${selectedSpot.priority ? 'bg-red-600 text-white shadow-lg shadow-red-600/20' : 'bg-slate-800 text-red-500 hover:bg-red-900/20 border border-red-900/30'}`}>
                    <Star size={24} fill={selectedSpot.priority ? 'white' : 'none'} /> {selectedSpot.priority ? 'Active Priority' : 'Set Priority'}
                  </button>
                  <button onClick={handleCallQuality} className={`py-4 rounded-2xl font-black text-xs uppercase flex flex-col items-center gap-2 transition ${selectedSpot.callQuality ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-600/20' : 'bg-slate-800 text-emerald-500 hover:bg-emerald-900/20 border border-emerald-900/30'}`}>
                    <Megaphone size={24} /> {selectedSpot.callQuality ? 'Quality Active' : 'Call Quality'}
                  </button>
                  <button onClick={() => setIsEditMode(true)} className="py-4 rounded-2xl font-black text-xs uppercase flex flex-col items-center gap-2 bg-slate-800 text-blue-500 hover:bg-blue-900/20 border border-blue-900/30 transition">
                    <Edit3 size={24} /> Edit Info
                  </button>
                  <button onClick={() => { setIsMoveMode(true); }} className="py-4 rounded-2xl font-black text-xs uppercase flex flex-col items-center gap-2 bg-slate-800 text-indigo-500 hover:bg-indigo-900/20 border border-indigo-900/30 transition">
                    <Move size={24} /> Move Unit
                  </button>
                </div>

                <button onClick={handleDeallocate} className="w-full bg-slate-800 py-6 rounded-3xl font-black text-lg text-red-500 border border-red-900/20 hover:bg-red-900/10 transition uppercase tracking-widest">Deallocate Unit</button>
              </div>
            ) : (
              <div className="space-y-6">
                <div className="space-y-4">
                   <div>
                       <label className="text-[10px] font-black uppercase text-slate-500 tracking-widest mb-1 block ml-2">VIN Identification</label>
                       <input className="w-full bg-slate-950 border border-slate-800 rounded-[2rem] p-6 text-white text-xl font-mono tracking-widest outline-none focus:border-blue-500 shadow-inner" value={allocationForm.vin} onChange={e => setAllocationForm({...allocationForm, vin: e.target.value.toUpperCase()})} placeholder="VIN (17 CHARS)" maxLength={17} />
                   </div>
                   <div>
                       <label className="text-[10px] font-black uppercase text-slate-500 tracking-widest mb-1 block ml-2">Responsible Workshop</label>
                       <select className="w-full bg-slate-950 border border-slate-800 rounded-[2rem] p-6 text-white font-black uppercase outline-none focus:border-blue-500 shadow-inner" value={allocationForm.shop} onChange={e => setAllocationForm({...allocationForm, shop: e.target.value})}>
                          {SHOPS.map(s => <option key={s}>{s}</option>)}
                       </select>
                   </div>
                   <div>
                       <label className="text-[10px] font-black uppercase text-slate-500 tracking-widest mb-1 block ml-2">Internal Observables</label>
                       <textarea className="w-full bg-slate-950 border border-slate-800 rounded-[2rem] p-6 text-white h-24 outline-none focus:border-blue-500 resize-none shadow-inner text-sm" value={allocationForm.observations} onChange={e => setAllocationForm({...allocationForm, observations: e.target.value})} placeholder="Technical Observations"></textarea>
                   </div>
                   <div>
                       <label className="text-[10px] font-black uppercase text-slate-500 tracking-widest mb-1 block ml-2">Missing Part Manifest</label>
                       <div className="flex gap-2">
                          <input className="flex-1 bg-slate-950 border border-slate-800 rounded-2xl p-4 text-white text-xs font-mono font-bold" value={allocationForm.currentPart} onChange={e => setAllocationForm({...allocationForm, currentPart: e.target.value.toUpperCase()})} placeholder="Part Number" onKeyDown={e => e.key === 'Enter' && addMissingPart()} />
                          <button onClick={addMissingPart} className="p-4 bg-blue-600 rounded-2xl text-white shadow-lg transition active:scale-95"><Plus /></button>
                       </div>
                       <div className="flex flex-wrap gap-2 mt-4">
                          {allocationForm.missingParts.map((p, i) => (
                            <span key={i} className="bg-slate-800 border border-slate-700 px-3 py-1 rounded-lg text-[10px] font-mono font-black text-slate-400 flex items-center gap-2">
                              {p} <button onClick={() => setAllocationForm({...allocationForm, missingParts: allocationForm.missingParts.filter((_, idx) => idx !== i)})} className="text-red-500 hover:text-white transition"><X size={12}/></button>
                            </span>
                          ))}
                       </div>
                   </div>
                </div>
                <div className="flex gap-4">
                   {isEditMode && <button onClick={() => setIsEditMode(false)} className="flex-1 py-6 bg-slate-800 rounded-3xl font-black text-slate-400 uppercase tracking-widest transition">Cancel</button>}
                   <button onClick={handleAllocate} disabled={allocationForm.vin.length < 17} className="flex-[2] bg-blue-600 py-6 rounded-3xl font-black text-lg text-white shadow-2xl hover:bg-blue-700 transition disabled:opacity-20 uppercase tracking-widest">
                     {isEditMode ? 'Update protocol' : 'Allocate Unit'}
                   </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
