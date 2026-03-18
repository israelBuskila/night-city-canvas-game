/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  ShieldCheck, 
  Target, 
  AlertTriangle, 
  X, 
  Activity, 
  History, 
  Radio, 
  Volume2, 
  VolumeX,
  Zap,
  Lock,
  Unlock
} from 'lucide-react';

interface Missile {
  id: number;
  x: number;
  y: number;
  speed: number;
  angle: number;
}

interface Interceptor {
  id: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  speed: number;
  angle: number;
  distanceToTarget: number;
}

interface Explosion {
  id: number;
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  color: string;
}

interface Building {
  id: number;
  x: number;
  width: number;
  height: number;
  color: string;
  windows: { x: number, y: number }[];
  isHit: boolean;
}

interface GameEvent {
  id: string;
  time: string;
  message: string;
  type: 'intercept' | 'hit' | 'system';
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const sirenRef = useRef<HTMLAudioElement | null>(null);
  
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [isAlertActive, setIsAlertActive] = useState(false);
  const [isAudioUnlocked, setIsAudioUnlocked] = useState(false);
  const [hitMessage, setHitMessage] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [events, setEvents] = useState<GameEvent[]>([]);
  const [buildings, setBuildings] = useState<Building[]>([]);
  
  // Game state refs for performance
  const missilesRef = useRef<Missile[]>([]);
  const interceptorsRef = useRef<Interceptor[]>([]);
  const explosionsRef = useRef<Explosion[]>([]);
  const buildingsRef = useRef<Building[]>([]);
  const requestRef = useRef<number>(null);
  const lastSpawnTime = useRef<number>(0);

  // Initialize Buildings
  useEffect(() => {
    if (dimensions.width === 0) return;

    const newBuildings: Building[] = [];
    const bW = 60;
    const gap = 4;
    
    for (let x = 0; x < dimensions.width; x += bW + gap) {
      const h = 40 + Math.random() * 80;
      const windows = [];
      const rows = Math.floor(h / 12);
      const cols = Math.floor(bW / 10);
      
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (Math.random() > 0.3) {
            windows.push({ x: 5 + c * 10, y: 5 + r * 12 });
          }
        }
      }

      newBuildings.push({
        id: x,
        x,
        width: bW,
        height: h,
        color: '#1e293b',
        windows,
        isHit: false
      });
    }
    setBuildings(newBuildings);
    buildingsRef.current = newBuildings;
  }, [dimensions]);

  // Handle window resize for the 75% container
  useEffect(() => {
    const updateDimensions = () => {
      if (containerRef.current) {
        setDimensions({
          width: containerRef.current.clientWidth,
          height: containerRef.current.clientHeight,
        });
      }
    };

    window.addEventListener('resize', updateDimensions);
    updateDimensions();

    return () => window.removeEventListener('resize', updateDimensions);
  }, []);

  const addEvent = useCallback((message: string, type: GameEvent['type']) => {
    const now = new Date();
    const timeStr = now.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const newEvent: GameEvent = {
      id: Math.random().toString(36).substr(2, 9),
      time: timeStr,
      message,
      type
    };
    setEvents(prev => [newEvent, ...prev].slice(0, 12));
  }, []);

  // Initialize Siren Audio with a highly reliable source
  useEffect(() => {
    // Switching back to a very reliable source to fix "No supported sources"
    const siren = new Audio('https://www.soundjay.com/buttons/sounds/beep-01a.mp3');
    siren.preload = "auto";
    siren.loop = true;
    
    // Error handling to help diagnose
    siren.onerror = (e) => {
      console.error("Audio failed to load:", e);
      addEvent("שגיאת טעינת אודיו - נסה שוב", 'system');
    };

    sirenRef.current = siren;
    siren.load(); // Explicitly start loading
    
    return () => {
      siren.pause();
      sirenRef.current = null;
    };
  }, [addEvent]);

  // Step 1: Unlock Audio
  const unlockAudioSystems = () => {
    if (sirenRef.current) {
      // Play and immediately pause to "unlock" audio context in browser
      sirenRef.current.play().then(() => {
        sirenRef.current?.pause();
        setIsAudioUnlocked(true);
        addEvent("מערכת שמע נדרכה בהצלחה", 'system');
      }).catch(err => {
        console.error("Audio unlock failed:", err);
        addEvent("שגיאה בדריכת שמע - נסה שוב", 'system');
      });
    }
  };

  // Toggle Alert
  const toggleAlert = useCallback(() => {
    const nextState = !isAlertActive;
    setIsAlertActive(nextState);
    
    if (nextState) {
      if (isAudioUnlocked && sirenRef.current) {
        sirenRef.current.play().catch(err => console.log("Auto-play blocked:", err));
      }
      addEvent("התרעת צבע אדום הופעלה", 'system');
    } else {
      if (sirenRef.current) {
        sirenRef.current.pause();
        sirenRef.current.currentTime = 0;
      }
      addEvent("התרעה בוטלה - חזרה לשגרה", 'system');
    }
  }, [isAlertActive, isAudioUnlocked, addEvent]);

  const spawnMissile = useCallback(() => {
    const startX = Math.random() * dimensions.width;
    const startY = -20;
    const targetX = Math.random() * dimensions.width;
    const targetY = dimensions.height;
    const angle = Math.atan2(targetY - startY, targetX - startX);
    const speed = 1.5 + Math.random() * 2;

    const newMissile: Missile = {
      id: Date.now() + Math.random(),
      x: startX,
      y: startY,
      speed,
      angle,
    };

    missilesRef.current.push(newMissile);
  }, [dimensions]);

  const launchInterceptor = useCallback((targetX: number, targetY: number) => {
    if (!isAlertActive) return;

    const startX = dimensions.width / 2;
    const startY = dimensions.height;
    const angle = Math.atan2(targetY - startY, targetX - startX);
    const speed = 12;
    const distanceToTarget = Math.sqrt(Math.pow(targetX - startX, 2) + Math.pow(targetY - startY, 2));

    const newInterceptor: Interceptor = {
      id: Date.now() + Math.random(),
      startX,
      startY,
      x: startX,
      y: startY,
      targetX,
      targetY,
      speed,
      angle,
      distanceToTarget,
    };

    interceptorsRef.current.push(newInterceptor);
  }, [dimensions, isAlertActive]);

  const createExplosion = useCallback((x: number, y: number, color: string = 'amber') => {
    const newExplosion: Explosion = {
      id: Date.now() + Math.random(),
      x,
      y,
      radius: 0,
      maxRadius: color === 'blue' ? 30 : 50,
      life: 1.0,
      color,
    };
    explosionsRef.current.push(newExplosion);
  }, []);

  // Game Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const animate = (time: number) => {
      canvas.width = dimensions.width;
      canvas.height = dimensions.height;

      // 1. Sky
      ctx.fillStyle = '#020617';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // 2. Stars
      ctx.fillStyle = 'white';
      ctx.globalAlpha = 0.2;
      for (let i = 0; i < 40; i++) {
        const x = (Math.sin(i * 123) * 0.5 + 0.5) * canvas.width;
        const y = (Math.cos(i * 456) * 0.5 + 0.5) * (canvas.height * 0.6);
        ctx.fillRect(x, y, 1, 1);
      }
      ctx.globalAlpha = 1.0;

      // 3. Missiles
      if (isAlertActive && time - lastSpawnTime.current > 2500) {
        spawnMissile();
        lastSpawnTime.current = time;
      }

      missilesRef.current = missilesRef.current.filter(m => {
        m.x += Math.cos(m.angle) * m.speed;
        m.y += Math.sin(m.angle) * m.speed;

        // Draw Missile Shape
        ctx.save();
        ctx.translate(m.x, m.y);
        ctx.rotate(m.angle);
        
        // Flame
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.moveTo(-15, 0);
        ctx.lineTo(-25 - Math.random() * 10, 0);
        ctx.lineTo(-15, 3);
        ctx.fill();

        // Body
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(-15, -3, 15, 6);
        
        // Nose Cone
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.moveTo(0, -3);
        ctx.lineTo(8, 0);
        ctx.lineTo(0, 3);
        ctx.fill();

        // Fins
        ctx.fillStyle = '#475569';
        ctx.beginPath();
        ctx.moveTo(-15, -3);
        ctx.lineTo(-18, -6);
        ctx.lineTo(-12, -3);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-15, 3);
        ctx.lineTo(-18, 6);
        ctx.lineTo(-12, 3);
        ctx.fill();

        ctx.restore();

        // Check building collision
        let hitBuilding = false;
        for (const b of buildingsRef.current) {
          if (m.x >= b.x && m.x <= b.x + b.width && m.y >= canvas.height - b.height) {
            createExplosion(m.x, m.y, 'amber');
            setHitMessage("העיר נפגעה!");
            addEvent("פגיעה ישירה - נזק למבנה", 'hit');
            setTimeout(() => setHitMessage(null), 2000);
            b.isHit = true; // Mark building as hit
            hitBuilding = true;
            break;
          }
        }

        if (hitBuilding) return false;

        if (m.y >= canvas.height - 5) {
          createExplosion(m.x, canvas.height - 5, 'amber');
          return false;
        }
        return true;
      });

      // 4. Interceptors
      interceptorsRef.current = interceptorsRef.current.filter(i => {
        i.x += Math.cos(i.angle) * i.speed;
        i.y += Math.sin(i.angle) * i.speed;

        // Draw Interceptor Trail
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.3)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(i.startX, i.startY);
        ctx.lineTo(i.x, i.y);
        ctx.stroke();

        // Draw Interceptor Shape
        ctx.save();
        ctx.translate(i.x, i.y);
        ctx.rotate(i.angle);

        // Flame
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.moveTo(-10, 0);
        ctx.lineTo(-15 - Math.random() * 5, 0);
        ctx.lineTo(-10, 2);
        ctx.fill();

        // Body
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(-10, -2, 10, 4);

        // Nose
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.moveTo(0, -2);
        ctx.lineTo(5, 0);
        ctx.lineTo(0, 2);
        ctx.fill();

        ctx.restore();

        let hit = false;
        missilesRef.current = missilesRef.current.filter(m => {
          const dist = Math.sqrt(Math.pow(m.x - i.x, 2) + Math.pow(m.y - i.y, 2));
          if (dist < 30) {
            createExplosion(m.x, m.y, 'orange');
            setScore(prev => prev + 1);
            addEvent("יירוט מוצלח - מטרה הושמדה", 'intercept');
            hit = true;
            return false;
          }
          return true;
        });

        if (hit) return false;

        const currentDist = Math.sqrt(Math.pow(i.x - i.startX, 2) + Math.pow(i.y - i.startY, 2));
        if (currentDist >= i.distanceToTarget) {
          createExplosion(i.x, i.y, 'blue');
          return false;
        }

        return i.y > -50;
      });

      // 5. Explosions
      explosionsRef.current = explosionsRef.current.filter(e => {
        e.radius += (e.maxRadius - e.radius) * 0.1;
        e.life -= 0.04;

        ctx.beginPath();
        ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2);
        const alpha = Math.max(0, e.life);
        
        if (e.color === 'orange') {
          ctx.fillStyle = `rgba(249, 115, 22, ${alpha})`;
        } else if (e.color === 'blue') {
          ctx.fillStyle = `rgba(56, 189, 248, ${alpha})`;
        } else {
          ctx.fillStyle = `rgba(239, 68, 68, ${alpha})`;
        }
        
        ctx.fill();
        return e.life > 0;
      });

      // 6. City Buildings
      buildingsRef.current.forEach(b => {
        // Building body
        ctx.fillStyle = b.isHit ? '#450a0a' : b.color; // Dark red if hit
        ctx.fillRect(b.x, canvas.height - b.height, b.width, b.height);
        
        // Roof detail
        ctx.fillStyle = b.isHit ? '#7f1d1d' : '#0f172a';
        ctx.fillRect(b.x - 2, canvas.height - b.height - 2, b.width + 4, 4);

        // Windows
        ctx.fillStyle = b.isHit ? '#000000' : '#fde047';
        ctx.globalAlpha = b.isHit ? 0.3 : 0.6;
        b.windows.forEach(w => {
          ctx.fillRect(b.x + w.x, canvas.height - b.height + w.y, 4, 4);
        });
        ctx.globalAlpha = 1.0;
      });

      requestRef.current = requestAnimationFrame(animate);
    };

    requestRef.current = requestAnimationFrame(animate);
    return () => {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, [dimensions, isAlertActive, spawnMissile, createExplosion, addEvent]);

  const handleCanvasClick = (e: React.MouseEvent) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (rect) {
      launchInterceptor(e.clientX - rect.left, e.clientY - rect.top);
    }
  };

  return (
    <div className="flex h-screen w-full bg-black overflow-hidden font-mono select-none">
      
      {/* 75% Game Canvas Area - CLEAN OF TEXT OVERLAYS */}
      <div 
        ref={containerRef}
        className="relative w-[75%] h-full bg-slate-950 cursor-crosshair border-r border-slate-800"
      >
        <canvas
          ref={canvasRef}
          onClick={handleCanvasClick}
          className="w-full h-full"
        />
        
        {/* Minimal status bar only */}
        <div className="absolute top-4 left-4 pointer-events-none">
          <div className="flex items-center gap-2 text-slate-700 text-[10px] uppercase tracking-[0.2em] font-bold">
            <Activity className="w-3 h-3" />
            Live Sector Feed // 07-TLV
          </div>
        </div>
      </div>

      {/* 25% Control Center (Sidebar) - ALL ALERTS HERE */}
      <div className="w-[25%] h-full bg-slate-900 flex flex-col p-6 text-slate-100 shadow-2xl z-30 border-l border-slate-800">
        
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-indigo-600 rounded-lg shadow-lg shadow-indigo-500/20">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h2 className="font-black text-lg tracking-tighter uppercase">War Room</h2>
          </div>
          <div className="text-[10px] text-slate-600 font-bold">SYS_V2.5</div>
        </div>

        {/* Status & Alerts Panel */}
        <div className="space-y-4 mb-8">
          {/* Main Status */}
          <div className={`p-4 rounded-xl border transition-all duration-500 ${
            isAlertActive 
              ? 'bg-red-950/40 border-red-600 shadow-[0_0_15px_rgba(220,38,38,0.2)]' 
              : 'bg-slate-800/50 border-slate-700'
          }`}>
            <div className="flex justify-between items-center mb-2">
              <span className="text-[10px] text-slate-500 uppercase tracking-widest font-bold">System Status</span>
              <div className={`w-2 h-2 rounded-full ${isAlertActive ? 'bg-red-500 animate-ping' : 'bg-emerald-500'}`} />
            </div>
            <div className={`text-xl font-black tracking-tight ${isAlertActive ? 'text-red-500' : 'text-emerald-500'}`}>
              {isAlertActive ? 'כוננות עליונה' : 'מצב שגרה'}
            </div>
          </div>

          {/* Red Alert Banner (Sidebar Only) */}
          <AnimatePresence>
            {isAlertActive && (
              <motion.div
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                className="p-5 bg-red-600 rounded-xl shadow-xl flex flex-col items-center justify-center gap-2 animate-pulse"
              >
                <AlertTriangle className="w-8 h-8 text-white" />
                <span className="text-3xl font-black tracking-tighter text-white italic">צבע אדום!</span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Hit Notification (Sidebar Only) */}
          <AnimatePresence>
            {hitMessage && (
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                className="p-4 bg-orange-600 rounded-xl text-white font-black text-center shadow-lg"
              >
                {hitMessage}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 gap-4 mb-8">
          <div className="p-4 bg-slate-800/80 rounded-xl border border-slate-700/50">
            <div className="text-[10px] text-slate-500 uppercase font-bold mb-1">יירוטים</div>
            <div className="text-3xl font-black text-sky-400 flex items-center gap-2">
              <Target className="w-5 h-5" />
              {score}
            </div>
          </div>
          <div className="p-4 bg-slate-800/80 rounded-xl border border-slate-700/50">
            <div className="text-[10px] text-slate-500 uppercase font-bold mb-1">סוללה</div>
            <div className="text-2xl font-black text-slate-300">Alpha-1</div>
          </div>
        </div>

        {/* Event Log */}
        <div className="flex-1 flex flex-col min-h-0 mb-8">
          <div className="flex items-center gap-2 text-[10px] text-slate-500 uppercase font-bold mb-3 tracking-widest">
            <History className="w-4 h-4" />
            יומן מבצעי
          </div>
          <div className="flex-1 overflow-y-auto space-y-2 pr-2 custom-scrollbar">
            {events.length === 0 && (
              <div className="text-[11px] text-slate-600 italic text-center py-4">ממתין לפעילות...</div>
            )}
            {events.map(event => (
              <div 
                key={event.id} 
                className={`text-[11px] p-2.5 rounded-lg border-l-4 bg-slate-800/40 ${
                  event.type === 'intercept' ? 'border-sky-500 text-sky-100' :
                  event.type === 'hit' ? 'border-red-500 text-red-100' :
                  'border-slate-600 text-slate-400'
                }`}
              >
                <div className="flex justify-between opacity-50 text-[9px] mb-1 font-bold">
                  <span>{event.time}</span>
                  <span className="uppercase">{event.type}</span>
                </div>
                {event.message}
              </div>
            ))}
          </div>
        </div>

        {/* Critical Controls */}
        <div className="space-y-4">
          {/* Step 1: Arm Audio System */}
          <motion.button 
            whileHover={{ scale: isAudioUnlocked ? 1 : 1.02 }}
            whileTap={{ scale: isAudioUnlocked ? 1 : 0.98 }}
            onClick={unlockAudioSystems}
            disabled={isAudioUnlocked}
            className={`w-full py-5 rounded-xl font-black text-sm flex flex-col items-center justify-center gap-1 transition-all shadow-lg ${
              isAudioUnlocked 
                ? 'bg-emerald-600 text-white cursor-default border-2 border-emerald-400' 
                : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-indigo-900/20'
            }`}
          >
            <div className="flex items-center gap-2">
              {isAudioUnlocked ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
              {isAudioUnlocked ? 'מערכת שמע דרוכה' : 'שלב 1: דריכת מערכת שמע'}
            </div>
            {!isAudioUnlocked && <span className="text-[9px] opacity-70 font-bold uppercase tracking-widest">לחץ כאן להפעלת סאונד</span>}
          </motion.button>

          {/* Step 2: Toggle Alert */}
          <button 
            onClick={toggleAlert}
            className={`w-full py-5 rounded-xl font-black text-xl flex items-center justify-center gap-3 transition-all border-b-4 active:border-b-0 active:translate-y-1 ${
              isAlertActive 
                ? 'bg-red-600 hover:bg-red-500 text-white border-red-800 shadow-lg shadow-red-900/30' 
                : 'bg-indigo-600 hover:bg-indigo-500 text-white border-indigo-800 shadow-lg shadow-indigo-900/20'
            }`}
          >
            {isAlertActive ? <X className="w-6 h-6" /> : <Radio className="w-6 h-6" />}
            {isAlertActive ? 'עצור אזעקה' : 'הפעל התרעה'}
          </button>

          <div className="flex justify-center items-center gap-4 text-slate-600">
            {isAudioUnlocked ? <Volume2 className="w-4 h-4 text-emerald-500" /> : <VolumeX className="w-4 h-4" />}
            <span className="text-[10px] uppercase tracking-[0.3em] font-bold">
              Audio {isAudioUnlocked ? 'Armed' : 'Locked'}
            </span>
          </div>
        </div>
      </div>

      <style dangerouslySetInnerHTML={{ __html: `
        .custom-scrollbar::-webkit-scrollbar {
          width: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #334155;
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #475569;
        }
      `}} />
    </div>
  );
}
