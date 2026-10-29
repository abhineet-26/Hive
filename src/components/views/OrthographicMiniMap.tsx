import React, { useRef, useEffect, useState, useCallback } from 'react';
import { DroneState, ObstacleObject } from '../../types/simulation';
import { simulationEngine } from '../../simulation/engine';
import { generateScenarioObstacles } from '../../simulation/scenarios';

interface OrthographicMiniMapProps {
  scenarioId: string;
  selectedDrone: DroneState | null;
  onSelectDrone: (id: number) => void;
  cameraPos?: { x: number; y: number; z: number };
  cameraTarget?: { x: number; y: number; z: number };
  onTeleportCameraTarget?: (pos: { x: number; z: number }) => void;
  className?: string;
}

export const OrthographicMiniMap: React.FC<OrthographicMiniMapProps> = ({
  scenarioId,
  selectedDrone,
  onSelectDrone,
  cameraPos,
  cameraTarget,
  onTeleportCameraTarget,
  className = ''
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [isMinimized, setIsMinimized] = useState(false);
  const [zoom, setZoom] = useState(0.24); // scale: pixels per meter (default covers ~1000m in 240px)
  const [isHovered, setIsHovered] = useState(false);

  // Recenter on swarm centroid
  const handleRecenter = useCallback(() => {
    setZoom(0.24);
  }, []);

  // Click on mini-map to select drone or shift camera target
  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    const centerX = canvas.width / 2;
    const centerY = canvas.height / 2;

    // Convert screen coordinates to world (X, Z)
    const worldX = (mouseX - centerX) / zoom;
    const worldZ = (mouseY - centerY) / zoom;

    // 1. Check if user clicked near any drone
    const drones = simulationEngine.drones;
    let closestDrone: DroneState | null = null;
    let minDist = 20 / zoom; // 20px hit tolerance

    for (const d of drones) {
      const dist = Math.hypot(d.position.x - worldX, d.position.z - worldZ);
      if (dist < minDist) {
        minDist = dist;
        closestDrone = d;
      }
    }

    if (closestDrone) {
      onSelectDrone(closestDrone.id);
    } else if (onTeleportCameraTarget) {
      onTeleportCameraTarget({ x: worldX, z: worldZ });
    }
  };

  // 60 FPS Render Loop
  useEffect(() => {
    let animId: number;

    const render = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const w = canvas.width;
      const h = canvas.height;
      if (w === 0 || h === 0) {
        animId = requestAnimationFrame(render);
        return;
      }

      const centerX = w / 2;
      const centerY = h / 2;

      // Coordinate converter helper: World -> Canvas Screen
      const toScreenX = (wx: number) => centerX + wx * zoom;
      const toScreenY = (wz: number) => centerY + wz * zoom;

      // 1. Dark tactical radar background
      ctx.fillStyle = '#0a1019';
      ctx.fillRect(0, 0, w, h);

      // Subtle tactical circular radar range rings
      const radii = [100, 250, 450];
      ctx.lineWidth = 1;
      radii.forEach((r) => {
        const rPx = r * zoom;
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.12)';
        ctx.beginPath();
        ctx.arc(centerX, centerY, rPx, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = 'rgba(56, 189, 248, 0.4)';
        ctx.font = '7px monospace';
        ctx.textAlign = 'left';
        ctx.fillText(`${r}m`, centerX + rPx + 2, centerY - 2);
      });

      // Axis crosshairs
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.beginPath();
      ctx.moveTo(centerX, 0); ctx.lineTo(centerX, h);
      ctx.moveTo(0, centerY); ctx.lineTo(w, centerY);
      ctx.stroke();

      const scId = scenarioId || 'GRID-07';
      const obstacles: ObstacleObject[] = generateScenarioObstacles(scId);

      // 2. City Environment Layer (GRID-07)
      if (scId === 'GRID-07') {
        const avenues = [-380, -200, -50, 130, 310, 470];
        const streets = [-390, -220, -60, 110, 270, 420];
        const streetWidth = 28 * zoom;

        // Dark asphalt road ribbons
        ctx.fillStyle = 'rgba(18, 28, 42, 0.9)';
        avenues.forEach((ax) => {
          const sx = toScreenX(ax);
          ctx.fillRect(sx - streetWidth / 2, 0, streetWidth, h);
        });
        streets.forEach((sz) => {
          const sy = toScreenY(sz);
          ctx.fillRect(0, sy - streetWidth / 2, w, streetWidth);
        });

        // Road Centerlines
        ctx.strokeStyle = 'rgba(245, 184, 75, 0.35)';
        ctx.lineWidth = 0.8;
        avenues.forEach((ax) => {
          const sx = toScreenX(ax);
          ctx.beginPath();
          ctx.moveTo(sx, 0); ctx.lineTo(sx, h);
          ctx.stroke();
        });
        streets.forEach((sz) => {
          const sy = toScreenY(sz);
          ctx.beginPath();
          ctx.moveTo(0, sy); ctx.lineTo(w, sy);
          ctx.stroke();
        });

        // Central Civic Park (X: -25 to 105, Z: -35 to 85)
        const parkLeft = toScreenX(-25);
        const parkTop = toScreenY(-35);
        const parkW = (105 - -25) * zoom;
        const parkH = (85 - -35) * zoom;

        ctx.fillStyle = '#0f291a';
        ctx.fillRect(parkLeft, parkTop, parkW, parkH);
        ctx.strokeStyle = '#22c55e';
        ctx.lineWidth = 1;
        ctx.strokeRect(parkLeft, parkTop, parkW, parkH);

        // Fountain pool
        const fountainX = toScreenX(40);
        const fountainY = toScreenY(25);
        ctx.fillStyle = '#0284c7';
        ctx.beginPath();
        ctx.arc(fountainX, fountainY, Math.max(2, 6 * zoom), 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. Obstacle Footprints & Buildings
      obstacles.forEach((obs) => {
        const sx = toScreenX(obs.position.x);
        const sy = toScreenY(obs.position.z);

        if (obs.type === 'cylinder' && obs.radius) {
          const rPx = Math.max(3, obs.radius * zoom);
          ctx.fillStyle = '#141e2c';
          ctx.beginPath();
          ctx.arc(sx, sy, rPx, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 1;
          ctx.stroke();
        } else {
          const bw = Math.max(4, obs.size.x * zoom);
          const bh = Math.max(4, obs.size.z * zoom);
          const bLeft = sx - bw / 2;
          const bTop = sy - bh / 2;

          ctx.fillStyle = '#141e2c';
          ctx.fillRect(bLeft, bTop, bw, bh);

          ctx.strokeStyle = obs.style?.includes('deco')
            ? '#f59e0b'
            : obs.style?.includes('glass')
            ? '#38bdf8'
            : obs.style?.includes('helipad')
            ? '#10b981'
            : '#64748b';
          ctx.lineWidth = 1;
          ctx.strokeRect(bLeft, bTop, bw, bh);

          // Helipad indicator
          if (obs.style?.includes('helipad') && bw > 10) {
            ctx.fillStyle = '#10b981';
            ctx.font = 'bold 7px monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('H', sx, sy);
          }
        }
      });

      // 4. Drone Swarm Distribution
      const drones = simulationEngine.drones;
      const count = drones.length;

      if (count > 0) {
        // Calculate centroid and dispersion
        let sumX = 0;
        let sumZ = 0;
        drones.forEach((d) => {
          sumX += d.position.x;
          sumZ += d.position.z;
        });
        const cX = sumX / count;
        const cZ = sumZ / count;

        const screenCentroidX = toScreenX(cX);
        const screenCentroidY = toScreenY(cZ);

        // Swarm Centroid Marker
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.7)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(screenCentroidX, screenCentroidY, 4, 0, Math.PI * 2);
        ctx.stroke();

        // P2P Inter-Drone Mesh Links (< 38m)
        ctx.lineWidth = 0.8;
        for (let i = 0; i < drones.length; i++) {
          const d1 = drones[i];
          const p1x = toScreenX(d1.position.x);
          const p1y = toScreenY(d1.position.z);

          for (let j = i + 1; j < drones.length; j++) {
            const d2 = drones[j];
            const dist = Math.hypot(d1.position.x - d2.position.x, d1.position.z - d2.position.z);
            if (dist < 38) {
              ctx.strokeStyle = 'rgba(34, 197, 94, 0.25)';
              ctx.beginPath();
              ctx.moveTo(p1x, p1y);
              ctx.lineTo(toScreenX(d2.position.x), toScreenY(d2.position.z));
              ctx.stroke();
            }
          }
        }

        // Draw individual drones
        drones.forEach((drone) => {
          const dx = toScreenX(drone.position.x);
          const dy = toScreenY(drone.position.z);
          const isSelected = selectedDrone?.id === drone.id;
          const isLeader = drone.role === 'LEADER';
          const isFault = drone.isFaulted;

          // Drone Heading Chevron
          const heading = drone.heading || Math.atan2(drone.velocity.z, drone.velocity.x) || 0;
          const size = isLeader ? 5.5 : 4;

          ctx.save();
          ctx.translate(dx, dy);
          ctx.rotate(heading + Math.PI / 2);

          ctx.beginPath();
          ctx.moveTo(0, -size * 1.3);
          ctx.lineTo(size, size);
          ctx.lineTo(0, size * 0.4);
          ctx.lineTo(-size, size);
          ctx.closePath();

          if (isFault) {
            ctx.fillStyle = '#ef4444';
            ctx.strokeStyle = '#fca5a5';
          } else if (isSelected) {
            ctx.fillStyle = '#22c55e';
            ctx.strokeStyle = '#ffffff';
          } else if (isLeader) {
            ctx.fillStyle = '#f59e0b';
            ctx.strokeStyle = '#fef08a';
          } else {
            ctx.fillStyle = '#38bdf8';
            ctx.strokeStyle = '#0284c7';
          }
          ctx.lineWidth = 1;
          ctx.fill();
          ctx.stroke();
          ctx.restore();

          // Selection highlight ring
          if (isSelected) {
            ctx.strokeStyle = '#22c55e';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(dx, dy, 8, 0, Math.PI * 2);
            ctx.stroke();
          }
        });
      }

      // 5. 3D Camera Frustum / View Cone Overlay
      if (cameraPos && cameraTarget) {
        const camX = toScreenX(cameraPos.x);
        const camY = toScreenY(cameraPos.z);
        const tgtX = toScreenX(cameraTarget.x);
        const tgtY = toScreenY(cameraTarget.z);

        // Camera heading angle in XZ plane
        const camAngle = Math.atan2(tgtY - camY, tgtX - camX);
        const fovSpread = 0.42; // ~48 deg viewing frustum
        const frustumLen = Math.min(80, Math.hypot(tgtX - camX, tgtY - camY));

        // Draw camera FOV cone
        ctx.fillStyle = 'rgba(56, 189, 248, 0.12)';
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(camX, camY);
        ctx.lineTo(
          camX + Math.cos(camAngle - fovSpread) * frustumLen,
          camY + Math.sin(camAngle - fovSpread) * frustumLen
        );
        ctx.arc(camX, camY, frustumLen, camAngle - fovSpread, camAngle + fovSpread);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Camera position eye marker
        ctx.fillStyle = '#eab308';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(camX, camY, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Label
        ctx.fillStyle = '#eab308';
        ctx.font = 'bold 7px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('CAM', camX, camY - 5);
      }

      // 6. Compass North Indicator
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 8px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('N', centerX, 11);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
      ctx.fillText('S', centerX, h - 3);
      ctx.fillText('W', 8, centerY + 3);
      ctx.fillText('E', w - 8, centerY + 3);

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, [scenarioId, selectedDrone?.id, zoom, cameraPos, cameraTarget]);

  return (
    <div
      ref={containerRef}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={`pointer-events-auto transition-all duration-300 font-mono select-none ${className}`}
    >
      {isMinimized ? (
        // Minimized floating radar pill
        <button
          onClick={() => setIsMinimized(false)}
          className="flex items-center gap-2 bg-[#0c131f]/90 backdrop-blur-md border border-sky-500/40 hover:border-sky-400 text-sky-400 hover:text-white px-3 py-1.5 rounded-xl shadow-2xl cursor-pointer text-[10px] font-bold"
        >
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
          <span>RADAR MINIMAP</span>
          <span className="material-symbols-outlined text-[14px]">open_in_full</span>
        </button>
      ) : (
        // Full Orthographic Mini-Map Chassis
        <div className="bg-[#0b121e]/90 backdrop-blur-xl border border-sky-500/30 hover:border-sky-500/50 rounded-2xl p-2.5 shadow-[0_8px_32px_rgba(0,0,0,0.6)] flex flex-col gap-2 w-60">
          {/* Header Bar */}
          <div className="flex items-center justify-between border-b border-white/10 pb-1.5 text-[9px]">
            <div className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span className="font-bold text-white tracking-wider">ORTHO RADAR</span>
              <span className="text-sky-400 text-[8px] bg-sky-500/10 px-1 py-0.2 rounded">
                TOP-DOWN
              </span>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setZoom((z) => Math.min(0.6, z * 1.3))}
                title="Zoom In"
                className="w-5 h-5 flex items-center justify-center rounded bg-white/5 hover:bg-white/15 text-slate-300 transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[12px]">add</span>
              </button>
              <button
                onClick={() => setZoom((z) => Math.max(0.12, z * 0.77))}
                title="Zoom Out"
                className="w-5 h-5 flex items-center justify-center rounded bg-white/5 hover:bg-white/15 text-slate-300 transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[12px]">remove</span>
              </button>
              <button
                onClick={handleRecenter}
                title="Recenter Scale"
                className="w-5 h-5 flex items-center justify-center rounded bg-white/5 hover:bg-white/15 text-slate-300 transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[12px]">center_focus_strong</span>
              </button>
              <button
                onClick={() => setIsMinimized(true)}
                title="Minimize Mini-Map"
                className="w-5 h-5 flex items-center justify-center rounded bg-white/5 hover:bg-white/15 text-slate-300 transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[12px]">close_fullscreen</span>
              </button>
            </div>
          </div>

          {/* Canvas Viewport */}
          <div className="relative w-full aspect-square rounded-xl overflow-hidden border border-white/5 bg-[#0a1019]">
            <canvas
              ref={canvasRef}
              width={220}
              height={220}
              onClick={handleCanvasClick}
              className="w-full h-full block cursor-crosshair"
            />

            {/* Sweep Line Animation Effect */}
            <div className="absolute inset-0 pointer-events-none rounded-xl overflow-hidden opacity-25">
              <div
                className="w-full h-full rounded-full"
                style={{
                  background: 'conic-gradient(from 0deg, transparent 0deg, rgba(56, 189, 248, 0.4) 300deg, rgba(56, 189, 248, 0.8) 360deg)',
                  animation: 'radarSweep 4s linear infinite',
                }}
              />
            </div>
          </div>

          {/* Mini-Map Footer Telemetry */}
          <div className="flex items-center justify-between text-[8px] text-slate-400 font-mono pt-0.5">
            <span className="truncate">SECTOR: <b className="text-white">{scenarioId || 'GRID-07'}</b></span>
            <span>UAVS: <b className="text-emerald-400">{simulationEngine.drones.length}</b></span>
            <span>SCALE: <b className="text-sky-300">{(1 / zoom).toFixed(0)}m</b></span>
          </div>
        </div>
      )}

      {/* Global CSS for radar sweep animation */}
      <style>{`
        @keyframes radarSweep {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
};
