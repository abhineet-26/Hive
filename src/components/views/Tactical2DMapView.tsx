import React, { useRef, useEffect, useState, useCallback } from 'react';
import { DroneState, ObstacleObject, SimulationControlState } from '../../types/simulation';
import { simulationEngine } from '../../simulation/engine';
import { generateScenarioObstacles } from '../../simulation/scenarios';

interface Tactical2DMapViewProps {
  controls: SimulationControlState;
  selectedDrone: DroneState | null;
  onSelectDrone: (id: number) => void;
  onUpdateControls?: (updates: Partial<SimulationControlState>) => void;
}

export const Tactical2DMapView: React.FC<Tactical2DMapViewProps> = ({
  controls,
  selectedDrone,
  onSelectDrone,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Viewport pan & zoom state
  const [zoom, setZoom] = useState<number>(1.15); // pixels per world meter
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [cursorWorld, setCursorWorld] = useState<{ x: number; z: number }>({ x: 0, z: 0 });

  // Tactical layer visibility toggles
  const [showBuildings, setShowBuildings] = useState(true);
  const [showMeshLinks, setShowMeshLinks] = useState(true);
  const [showRangeRings, setShowRangeRings] = useState(true);
  const [showVelocityVectors, setShowVelocityVectors] = useState(true);
  const [followSwarm, setFollowSwarm] = useState(false);

  // Re-center on swarm centroid
  const handleRecenter = useCallback(() => {
    const drones = simulationEngine.drones;
    if (drones.length > 0) {
      let sumX = 0;
      let sumZ = 0;
      drones.forEach((d) => {
        sumX += d.position.x;
        sumZ += d.position.z;
      });
      setPan({ x: -sumX / drones.length, y: -sumZ / drones.length });
    } else {
      setPan({ x: 0, y: 0 });
    }
    setZoom(1.15);
  }, []);

  // Mouse wheel zoom
  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.15 : 0.87;
    setZoom((prev) => Math.max(0.35, Math.min(3.8, prev * factor)));
  };

  // Mouse pan handlers
  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (e.button === 0) {
      setIsDragging(true);
      setDragStart({ x: e.clientX, y: e.clientY });
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    // Convert mouse pixels to world coordinates
    const centerX = canvas.width / 2;
    const centerY = canvas.height / 2;
    const worldX = (mouseX - centerX) / zoom - pan.x;
    const worldZ = (mouseY - centerY) / zoom - pan.y;
    setCursorWorld({ x: Math.round(worldX * 10) / 10, z: Math.round(worldZ * 10) / 10 });

    if (isDragging) {
      const dx = (e.clientX - dragStart.x) / zoom;
      const dy = (e.clientY - dragStart.y) / zoom;
      setPan((prev) => ({ x: prev.x + dx, y: prev.y + dy }));
      setDragStart({ x: e.clientX, y: e.clientY });
      setFollowSwarm(false);
    }
  };

  const handleMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDragging) return;
    setIsDragging(false);

    // If mouse didn't drag significantly, treat as click to select drone
    const dist = Math.hypot(e.clientX - dragStart.x, e.clientY - dragStart.y);
    if (dist < 5) {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;
      const centerX = canvas.width / 2;
      const centerY = canvas.height / 2;

      const clickWorldX = (mouseX - centerX) / zoom - pan.x;
      const clickWorldZ = (mouseY - centerY) / zoom - pan.y;

      const drones = simulationEngine.drones;
      let closestDrone: DroneState | null = null;
      let minDistance = 25 / zoom; // 25px click radius

      for (const d of drones) {
        const dDist = Math.hypot(d.position.x - clickWorldX, d.position.z - clickWorldZ);
        if (dDist < minDistance) {
          minDistance = dDist;
          closestDrone = d;
        }
      }

      if (closestDrone) {
        onSelectDrone(closestDrone.id);
      }
    }
  };

  // 60 FPS Canvas Render Loop
  useEffect(() => {
    let animId: number;

    const render = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const container = containerRef.current;
      if (container) {
        const width = container.clientWidth;
        const height = container.clientHeight;
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width;
          canvas.height = height;
        }
      }

      const w = canvas.width;
      const h = canvas.height;
      if (w === 0 || h === 0) {
        animId = requestAnimationFrame(render);
        return;
      }

      const centerX = w / 2;
      const centerY = h / 2;

      // Coordinate converter helper: World -> Canvas Screen
      const toScreenX = (wx: number) => centerX + (wx + pan.x) * zoom;
      const toScreenY = (wz: number) => centerY + (wz + pan.y) * zoom;

      // 1. Background
      ctx.fillStyle = '#080d15';
      ctx.fillRect(0, 0, w, h);

      // Subtle tactical background grid
      const gridSpacingMeters = 50;
      const gridPx = gridSpacingMeters * zoom;
      if (gridPx > 14) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
        ctx.lineWidth = 1;

        const startX = ((centerX + pan.x * zoom) % gridPx + gridPx) % gridPx;
        for (let x = startX; x < w; x += gridPx) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, h);
          ctx.stroke();
        }

        const startY = ((centerY + pan.y * zoom) % gridPx + gridPx) % gridPx;
        for (let y = startY; y < h; y += gridPx) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(w, y);
          ctx.stroke();
        }
      }

      const scId = controls.activeScenarioId || 'GRID-07';
      const obstacles: ObstacleObject[] = generateScenarioObstacles(scId);

      // 2. Scenario-Specific Map Elements
      if (scId === 'GRID-07') {
        // Avenues and Cross-Streets
        const avenues = [-380, -200, -50, 130, 310, 470];
        const streets = [-390, -220, -60, 110, 270, 420];
        const streetWidth = 28;
        const sidewalkWidth = 6;

        // Sidewalk ribbons
        ctx.fillStyle = '#1e293b';
        avenues.forEach((ax) => {
          const sx = toScreenX(ax - streetWidth / 2 - sidewalkWidth);
          const sw = (streetWidth + sidewalkWidth * 2) * zoom;
          ctx.fillRect(sx, 0, sw, h);
        });
        streets.forEach((sz) => {
          const sy = toScreenY(sz - streetWidth / 2 - sidewalkWidth);
          const sh = (streetWidth + sidewalkWidth * 2) * zoom;
          ctx.fillRect(0, sy, w, sh);
        });

        // Asphalt road corridors
        ctx.fillStyle = '#111823';
        avenues.forEach((ax) => {
          const sx = toScreenX(ax - streetWidth / 2);
          const sw = streetWidth * zoom;
          ctx.fillRect(sx, 0, sw, h);
        });
        streets.forEach((sz) => {
          const sy = toScreenY(sz - streetWidth / 2);
          const sh = streetWidth * zoom;
          ctx.fillRect(0, sy, w, sh);
        });

        // Double yellow centerlines
        ctx.strokeStyle = 'rgba(245, 184, 75, 0.7)';
        ctx.lineWidth = Math.max(1, 1.2 * zoom);
        avenues.forEach((ax) => {
          const sx = toScreenX(ax);
          ctx.beginPath();
          ctx.moveTo(sx, 0);
          ctx.lineTo(sx, h);
          ctx.stroke();
        });
        streets.forEach((sz) => {
          const sy = toScreenY(sz);
          ctx.beginPath();
          ctx.moveTo(0, sy);
          ctx.lineTo(w, sy);
          ctx.stroke();
        });

        // Central City Park & Civic Plaza (X: -25 to 105, Z: -35 to 85)
        const parkX = toScreenX(-25);
        const parkY = toScreenY(-35);
        const parkW = (105 - -25) * zoom;
        const parkH = (85 - -35) * zoom;

        ctx.fillStyle = '#113320';
        ctx.fillRect(parkX, parkY, parkW, parkH);
        ctx.strokeStyle = '#22c55e';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(parkX, parkY, parkW, parkH);

        // Park Pathways & Fountain
        const fountainX = toScreenX(40);
        const fountainY = toScreenY(25);
        ctx.fillStyle = '#0284c7';
        ctx.beginPath();
        ctx.arc(fountainX, fountainY, Math.max(4, 10 * zoom), 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#38bdf8';
        ctx.stroke();

        // Park Label
        if (zoom > 0.8) {
          ctx.fillStyle = 'rgba(81, 222, 163, 0.85)';
          ctx.font = 'bold 10px monospace';
          ctx.textAlign = 'center';
          ctx.fillText('CENTRAL CIVIC PARK', fountainX, fountainY - 14 * zoom);
        }
      }

      // 3. Building Obstacles Footprints (Inside Blocks)
      if (showBuildings && obstacles.length > 0) {
        obstacles.forEach((obs) => {
          const sx = toScreenX(obs.position.x);
          const sy = toScreenY(obs.position.z);

          if (obs.type === 'cylinder' && obs.radius) {
            const rPx = obs.radius * zoom;
            ctx.fillStyle = '#131e2e';
            ctx.beginPath();
            ctx.arc(sx, sy, rPx, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 1.5;
            ctx.stroke();

            // Concentric roof detail
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
            ctx.beginPath();
            ctx.arc(sx, sy, rPx * 0.6, 0, Math.PI * 2);
            ctx.stroke();

            // Label
            if (zoom > 0.75) {
              ctx.fillStyle = '#e2e8f0';
              ctx.font = 'bold 9px monospace';
              ctx.textAlign = 'center';
              ctx.fillText(`${obs.name}`, sx, sy);
              ctx.fillStyle = '#38bdf8';
              ctx.font = '8px monospace';
              ctx.fillText(`H: ${obs.size.y}m`, sx, sy + 11);
            }
          } else {
            const bw = obs.size.x * zoom;
            const bh = obs.size.z * zoom;
            const bLeft = sx - bw / 2;
            const bTop = sy - bh / 2;

            // Building base block
            ctx.fillStyle = '#131e2e';
            ctx.fillRect(bLeft, bTop, bw, bh);

            // Tech border outline
            ctx.strokeStyle = obs.style?.includes('deco')
              ? '#f59e0b'
              : obs.style?.includes('glass')
              ? '#38bdf8'
              : obs.style?.includes('helipad')
              ? '#10b981'
              : '#60a5fa';
            ctx.lineWidth = 1.5;
            ctx.strokeRect(bLeft, bTop, bw, bh);

            // Helipad 'H' indicator
            if (obs.style?.includes('helipad') && bw > 20 && bh > 20) {
              ctx.strokeStyle = 'rgba(16, 185, 129, 0.8)';
              ctx.lineWidth = 1.5;
              ctx.beginPath();
              ctx.arc(sx, sy, Math.min(bw, bh) * 0.28, 0, Math.PI * 2);
              ctx.stroke();

              ctx.fillStyle = '#10b981';
              ctx.font = 'bold 10px sans-serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText('H', sx, sy);
            }

            // Building text label
            if (zoom > 0.7) {
              ctx.fillStyle = '#f8fafc';
              ctx.font = 'bold 9px monospace';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(obs.name.split(' ')[0], sx, sy - 5);

              ctx.fillStyle = 'rgba(203, 213, 225, 0.8)';
              ctx.font = '8px monospace';
              ctx.fillText(`${obs.size.y}m`, sx, sy + 7);
            }
          }
        });
      }

      // 4. Live Drones Swarm Telemetry
      const drones = simulationEngine.drones;
      const activeCount = drones.length;

      if (activeCount > 0) {
        // Calculate swarm centroid
        let sumX = 0;
        let sumZ = 0;
        drones.forEach((d) => {
          sumX += d.position.x;
          sumZ += d.position.z;
        });
        const centroidX = sumX / activeCount;
        const centroidZ = sumZ / activeCount;

        // Auto follow swarm if enabled
        if (followSwarm) {
          setPan({ x: -centroidX, y: -centroidZ });
        }

        const screenCentroidX = toScreenX(centroidX);
        const screenCentroidY = toScreenY(centroidZ);

        // Radar Range Rings around Swarm Centroid
        if (showRangeRings) {
          const ringRadii = [30, 60, 120, 250];
          ringRadii.forEach((rMeters) => {
            const rPx = rMeters * zoom;
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.18)';
            ctx.lineWidth = 1;
            ctx.setLineDash([4, 6]);
            ctx.beginPath();
            ctx.arc(screenCentroidX, screenCentroidY, rPx, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);

            // Distance label on ring
            ctx.fillStyle = 'rgba(56, 189, 248, 0.5)';
            ctx.font = '8px monospace';
            ctx.textAlign = 'left';
            ctx.fillText(`${rMeters}m`, screenCentroidX + rPx + 4, screenCentroidY);
          });

          // Swarm Centroid Crosshair
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.6)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(screenCentroidX - 10, screenCentroidY);
          ctx.lineTo(screenCentroidX + 10, screenCentroidY);
          ctx.moveTo(screenCentroidX, screenCentroidY - 10);
          ctx.lineTo(screenCentroidX, screenCentroidY + 10);
          ctx.stroke();
        }

        // P2P Swarm Mesh Links (inter-drone radio links < 36m)
        if (showMeshLinks) {
          ctx.lineWidth = 1;
          for (let i = 0; i < drones.length; i++) {
            const d1 = drones[i];
            const p1x = toScreenX(d1.position.x);
            const p1y = toScreenY(d1.position.z);

            for (let j = i + 1; j < drones.length; j++) {
              const d2 = drones[j];
              const dist = Math.hypot(d1.position.x - d2.position.x, d1.position.z - d2.position.z);
              if (dist < 38) {
                const alpha = Math.max(0.1, 1 - dist / 38) * 0.45;
                ctx.strokeStyle = `rgba(34, 197, 94, ${alpha})`;
                ctx.beginPath();
                ctx.moveTo(p1x, p1y);
                ctx.lineTo(toScreenX(d2.position.x), toScreenY(d2.position.z));
                ctx.stroke();
              }
            }
          }
        }

        // Draw individual drones
        drones.forEach((drone) => {
          const dx = toScreenX(drone.position.x);
          const dy = toScreenY(drone.position.z);
          const isSelected = selectedDrone?.id === drone.id;
          const isLeader = drone.role === 'LEADER';

          // Velocity vector line
          if (showVelocityVectors) {
            const spd = Math.hypot(drone.velocity.x, drone.velocity.z);
            if (spd > 0.2) {
              const vx = drone.velocity.x * zoom * 2.2;
              const vy = drone.velocity.z * zoom * 2.2;
              ctx.strokeStyle = isLeader ? '#f59e0b' : 'rgba(56, 189, 248, 0.6)';
              ctx.lineWidth = 1.2;
              ctx.beginPath();
              ctx.moveTo(dx, dy);
              ctx.lineTo(dx + vx, dy + vy);
              ctx.stroke();
            }
          }

          // Directional Heading Chevron / Triangle
          const headingAngle = drone.heading || Math.atan2(drone.velocity.z, drone.velocity.x) || 0;
          const droneSize = isLeader ? 9 : 7;

          ctx.save();
          ctx.translate(dx, dy);
          ctx.rotate(headingAngle + Math.PI / 2); // standard heading where 0 is north/up

          // Chevron polygon
          ctx.beginPath();
          ctx.moveTo(0, -droneSize * 1.3);
          ctx.lineTo(droneSize, droneSize);
          ctx.lineTo(0, droneSize * 0.5);
          ctx.lineTo(-droneSize, droneSize);
          ctx.closePath();

          if (isSelected) {
            ctx.fillStyle = '#22c55e';
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2;
          } else if (isLeader) {
            ctx.fillStyle = '#f59e0b';
            ctx.strokeStyle = '#fef08a';
            ctx.lineWidth = 1.5;
          } else {
            ctx.fillStyle = '#38bdf8';
            ctx.strokeStyle = '#0284c7';
            ctx.lineWidth = 1;
          }
          ctx.fill();
          ctx.stroke();
          ctx.restore();

          // Target acquisition ring for selected drone
          if (isSelected) {
            const pulse = 14 + Math.sin(Date.now() * 0.008) * 3;
            ctx.strokeStyle = '#22c55e';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.arc(dx, dy, pulse, 0, Math.PI * 2);
            ctx.stroke();

            // Tactical bracket corners
            const bLen = 6;
            ctx.beginPath();
            // Top-left
            ctx.moveTo(dx - pulse - 2, dy - pulse + bLen);
            ctx.lineTo(dx - pulse - 2, dy - pulse - 2);
            ctx.lineTo(dx - pulse + bLen, dy - pulse - 2);
            // Top-right
            ctx.moveTo(dx + pulse - bLen, dy - pulse - 2);
            ctx.lineTo(dx + pulse + 2, dy - pulse - 2);
            ctx.lineTo(dx + pulse + 2, dy - pulse + bLen);
            // Bottom-left
            ctx.moveTo(dx - pulse - 2, dy + pulse - bLen);
            ctx.lineTo(dx - pulse - 2, dy + pulse + 2);
            ctx.lineTo(dx - pulse + bLen, dy + pulse + 2);
            // Bottom-right
            ctx.moveTo(dx + pulse - bLen, dy + pulse + 2);
            ctx.lineTo(dx + pulse + 2, dy + pulse + 2);
            ctx.lineTo(dx + pulse + 2, dy + pulse - bLen);
            ctx.stroke();

            // Telemetry callout tag
            ctx.fillStyle = 'rgba(11, 19, 30, 0.9)';
            ctx.strokeStyle = '#22c55e';
            ctx.lineWidth = 1;
            ctx.fillRect(dx + 16, dy - 22, 90, 42);
            ctx.strokeRect(dx + 16, dy - 22, 90, 42);

            ctx.fillStyle = '#51dea3';
            ctx.font = 'bold 9px monospace';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'top';
            ctx.fillText(`UAV-${String(drone.id).padStart(2, '0')} [LOCKED]`, dx + 20, dy - 18);
            ctx.fillStyle = '#ffffff';
            ctx.fillText(`ALT: ${drone.position.y.toFixed(1)}m`, dx + 20, dy - 7);
            ctx.fillText(`SPD: ${Math.hypot(drone.velocity.x, drone.velocity.z).toFixed(1)} m/s`, dx + 20, dy + 4);
          } else if (zoom > 1.2 || isLeader) {
            // Mini ID tag
            ctx.fillStyle = isLeader ? '#f59e0b' : '#94a3b8';
            ctx.font = '8px monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'bottom';
            ctx.fillText(
              isLeader ? `LEADER` : `${String(drone.id).padStart(2, '0')}`,
              dx,
              dy - droneSize - 2
            );
          }
        });
      }

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, [
    zoom,
    pan,
    controls.activeScenarioId,
    selectedDrone?.id,
    showBuildings,
    showMeshLinks,
    showRangeRings,
    showVelocityVectors,
    followSwarm,
  ]);

  return (
    <div ref={containerRef} className="relative w-full h-full bg-[#080d15] select-none overflow-hidden font-mono">
      {/* 2D Canvas Viewport */}
      <canvas
        ref={canvasRef}
        role="img"
        aria-label="Interactive 2D tactical swarm radar map"
        onWheel={handleWheel}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        className="w-full h-full block cursor-crosshair"
      />

      {/* Top Tactical Sector & Telemetry Badge */}
      <div className="absolute top-4 left-4 flex flex-col gap-1.5 pointer-events-auto bg-[#0f1724]/90 backdrop-blur-md border border-white/10 rounded-xl p-2.5 shadow-xl text-[10px]">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-[#38bdf8]" />
          <span className="font-bold text-white tracking-wider">
            TACTICAL 2D DIGITAL TWIN
          </span>
          <span className="px-1.5 py-0.5 rounded bg-[#38bdf8]/20 text-[#38bdf8] font-bold text-[9px]">
            {controls.activeScenarioId || 'GRID-07'}
          </span>
        </div>
        <div className="text-slate-400 flex items-center justify-between gap-4 text-[9px]">
          <span>DRONES: <b className="text-[#51dea3]">{simulationEngine.drones.length} ACTIVE</b></span>
          <span>SCALE: <b className="text-white">{(1 / zoom).toFixed(2)} m/px</b></span>
        </div>
      </div>

      {/* Top-Right Map Controls Toolbar */}
      <div className="absolute top-4 right-4 flex items-center gap-1.5 pointer-events-auto bg-[#0f1724]/90 backdrop-blur-md border border-white/10 rounded-xl p-1.5 shadow-xl">
        <button
          onClick={() => setZoom((z) => Math.min(3.8, z * 1.25))}
          title="Zoom In"
          className="w-7 h-7 flex items-center justify-center rounded-lg bg-white/5 hover:bg-white/15 text-slate-200 transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-[16px]">add</span>
        </button>
        <button
          onClick={() => setZoom((z) => Math.max(0.35, z * 0.8))}
          title="Zoom Out"
          className="w-7 h-7 flex items-center justify-center rounded-lg bg-white/5 hover:bg-white/15 text-slate-200 transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-[16px]">remove</span>
        </button>
        <div className="w-[1px] h-5 bg-white/10 mx-0.5" />
        <button
          onClick={handleRecenter}
          title="Center on Swarm"
          className="h-7 px-2 flex items-center gap-1 rounded-lg bg-white/5 hover:bg-white/15 text-slate-200 text-[10px] font-bold transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-[14px]">center_focus_strong</span>
          <span>RECENTER</span>
        </button>
        <button
          onClick={() => setFollowSwarm((f) => !f)}
          title="Auto Follow Swarm Centroid"
          className={`h-7 px-2 flex items-center gap-1 rounded-lg text-[10px] font-bold transition-colors cursor-pointer ${
            followSwarm
              ? 'bg-[#38bdf8]/20 text-[#38bdf8] border border-[#38bdf8]/50'
              : 'bg-white/5 hover:bg-white/15 text-slate-300'
          }`}
        >
          <span className="material-symbols-outlined text-[14px]">my_location</span>
          <span>FOLLOW</span>
        </button>
      </div>

      {/* Tactical Layer Quick Toggles (Floating Right Side) */}
      <div className="absolute top-16 right-4 flex flex-col gap-1 pointer-events-auto bg-[#0f1724]/90 backdrop-blur-md border border-white/10 rounded-xl p-1.5 shadow-xl text-[9px]">
        <button
          onClick={() => setShowBuildings((v) => !v)}
          className={`px-2 py-1 rounded-lg flex items-center justify-between gap-2 transition-colors cursor-pointer ${
            showBuildings ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          <span>BUILDINGS</span>
          <span className={`w-1.5 h-1.5 rounded-full ${showBuildings ? 'bg-[#38bdf8]' : 'bg-slate-600'}`} />
        </button>
        <button
          onClick={() => setShowMeshLinks((v) => !v)}
          className={`px-2 py-1 rounded-lg flex items-center justify-between gap-2 transition-colors cursor-pointer ${
            showMeshLinks ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          <span>MESH LINKS</span>
          <span className={`w-1.5 h-1.5 rounded-full ${showMeshLinks ? 'bg-[#22c55e]' : 'bg-slate-600'}`} />
        </button>
        <button
          onClick={() => setShowRangeRings((v) => !v)}
          className={`px-2 py-1 rounded-lg flex items-center justify-between gap-2 transition-colors cursor-pointer ${
            showRangeRings ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          <span>RADAR RINGS</span>
          <span className={`w-1.5 h-1.5 rounded-full ${showRangeRings ? 'bg-[#38bdf8]' : 'bg-slate-600'}`} />
        </button>
        <button
          onClick={() => setShowVelocityVectors((v) => !v)}
          className={`px-2 py-1 rounded-lg flex items-center justify-between gap-2 transition-colors cursor-pointer ${
            showVelocityVectors ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          <span>VECTORS</span>
          <span className={`w-1.5 h-1.5 rounded-full ${showVelocityVectors ? 'bg-[#f59e0b]' : 'bg-slate-600'}`} />
        </button>
      </div>

      {/* Bottom Coordinates & Scale Bar */}
      <div className="absolute bottom-3 left-4 flex items-center gap-3 pointer-events-none text-[9px] text-slate-400">
        <div className="bg-[#0f1724]/90 backdrop-blur-md border border-white/10 rounded-lg px-2.5 py-1">
          CURSOR: <span className="text-white font-mono">X: {cursorWorld.x > 0 ? `+${cursorWorld.x}` : cursorWorld.x}m</span> | <span className="text-white font-mono">Z: {cursorWorld.z > 0 ? `+${cursorWorld.z}` : cursorWorld.z}m</span>
        </div>
        <div className="bg-[#0f1724]/90 backdrop-blur-md border border-white/10 rounded-lg px-2.5 py-1 flex items-center gap-1.5">
          <div className="w-12 h-[2px] bg-[#38bdf8]" />
          <span>{(50 * (1 / zoom)).toFixed(0)}m</span>
        </div>
      </div>
    </div>
  );
};
