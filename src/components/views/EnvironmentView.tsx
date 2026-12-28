import React, { useState } from 'react';
import { SCENARIO_CATALOG } from '../../simulation/scenarios';
import { simulationEngine } from '../../simulation/engine';
import { ScenarioId, SimulationControlState, WeatherCondition } from '../../types/simulation';

interface EnvironmentViewProps {
  activeScenarioId: ScenarioId;
  onSelectScenario: (id: ScenarioId) => void;
  controls?: SimulationControlState;
  onUpdateControls?: (updates: Partial<SimulationControlState>) => void;
}

export const EnvironmentView: React.FC<EnvironmentViewProps> = ({
  activeScenarioId,
  onSelectScenario,
  controls,
  onUpdateControls,
}) => {
  const current = SCENARIO_CATALOG[activeScenarioId] || SCENARIO_CATALOG['GRID-07'];

  const currentWeather: WeatherCondition = controls?.weather || 'clear';

  const [windSpeed, setWindSpeed] = useState(current.windSpeed);
  const [windBearing, setWindBearing] = useState(current.windBearing);
  const [gustTurbulence, setGustTurbulence] = useState(3.8);
  const [solarLux, setSolarLux] = useState(current.ambientLux);
  const [thermalConvection, setThermalConvection] = useState(true);
  const [deploySuccess, setDeploySuccess] = useState(false);

  const handleSelectWeather = (w: WeatherCondition) => {
    onUpdateControls?.({ weather: w });
  };

  const handleDeployToEngine = () => {
    simulationEngine.initScenario(activeScenarioId);
    simulationEngine.addEvent(
      'INFO',
      'SIM-CORE',
      'HOST-DAEMON',
      `Environment parameters deployed: Wind ${windSpeed} m/s @ ${windBearing}°, Weather condition ${currentWeather.toUpperCase()}.`
    );
    setDeploySuccess(true);
    setTimeout(() => setDeploySuccess(false), 2000);
  };

  return (
    <div className="flex flex-col w-full h-[calc(100vh-3.5rem)] overflow-y-auto bg-[#0e141c] text-[#EAF1F8] p-4 gap-3 select-none">
      {/* Top Banner & Technical Constants */}
      <div className="p-3 bg-[#151F2D] rounded border border-[#2A384A] flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-md">
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#51dea3]"></span>
            <span className="font-mono text-[11px] text-[#51dea3] font-bold">C++ SIMENGINE AUTHORITATIVE</span>
            <span className="font-mono text-[12px] text-[#EAF1F8] font-semibold">
              MISSION BOUNDS: 1,000m × 1,000m × 250m CEILING
            </span>
          </div>
          <div className="flex items-center gap-3 font-mono text-[10px] text-[#9BAABD]">
            <span>COORDINATE REF: <strong className="text-[#8ad2ff]">WGS84 [GRID-07: 37.7749°N, -122.4194°W]</strong></span>
            <span>GRAVITY (g): <strong className="text-[#EAF1F8]">9.80665 m/s²</strong></span>
            <span>INTEGRATION: <strong className="text-[#51dea3]">dt = 0.005s (200Hz)</strong></span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              setWindSpeed(8.4);
              setWindBearing(45);
              setGustTurbulence(3.8);
            }}
            className="px-2.5 py-1.5 bg-[#101925] border border-[#2A384A] hover:border-[#8ad2ff]/40 text-[#9BAABD] rounded font-mono text-[10px] transition-colors"
          >
            RESET DEFAULTS
          </button>
          <button
            onClick={handleDeployToEngine}
            className={`px-3.5 py-1.5 rounded font-mono text-[10px] font-bold shadow-md transition-all flex items-center gap-1.5 ${
              deploySuccess ? 'bg-[#51dea3] text-[#003824]' : 'bg-[#45b9f4] text-[#00344b] hover:brightness-110'
            }`}
          >
            <span className="material-symbols-outlined text-[14px]">
              {deploySuccess ? 'check_circle' : 'rocket_launch'}
            </span>
            {deploySuccess ? 'DEPLOYED TO ENGINE' : 'DEPLOY ENVIRONMENT TO ENGINE'}
          </button>
        </div>
      </div>

      {/* Main Grid: Left Catalog, Right Environmental Physics */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        {/* Left: Scenario Archetype Catalog (5 cols) */}
        <div className="lg:col-span-5 flex flex-col gap-2.5">
          <div className="flex items-center justify-between pb-1 border-b border-[#2A384A]">
            <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold text-[#EAF1F8]">
              <span className="material-symbols-outlined text-[16px] text-[#8ad2ff]">map</span>
              Scenario Archetype Catalog
            </div>
            <span className="font-mono text-[9px] text-[#51dea3] bg-[#51dea3]/10 px-1.5 py-0.5 rounded border border-[#51dea3]/30">
              C++ ENVIRONMENT (LIVE)
            </span>
          </div>
          <p className="font-mono text-[9.5px] text-[#9BAABD]">
            Selecting a scenario updates the authoritative C++ Environment &amp; obstacles when connected in LIVE mode.
          </p>

          <div className="flex flex-col gap-2">
            {Object.values(SCENARIO_CATALOG).map((sc) => {
              const isActive = activeScenarioId === sc.id;
              return (
                <div
                  key={sc.id}
                  onClick={() => onSelectScenario(sc.id)}
                  className={`p-3 rounded border cursor-pointer transition-all flex flex-col gap-1.5 ${
                    isActive
                      ? 'bg-[#1B2838] border-[#8ad2ff] shadow-md'
                      : 'bg-[#151F2D] border-[#2A384A] hover:border-[#8ad2ff]/40'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[12px] font-bold text-[#EAF1F8]">
                      {sc.name}
                    </span>
                    {isActive ? (
                      <span className="px-1.5 py-0.5 rounded bg-[#51dea3]/20 text-[#51dea3] font-mono text-[9px] font-bold border border-[#51dea3]/40">
                        CURRENT LIVE MISSION
                      </span>
                    ) : (
                      <span className="px-1.5 py-0.5 rounded bg-[#101925] text-[#9BAABD] font-mono text-[9px]">
                        READY
                      </span>
                    )}
                  </div>

                  <p className="font-sans text-[11px] text-[#9BAABD] leading-snug">
                    {sc.description}
                  </p>

                  <div className="flex items-center justify-between pt-1 border-t border-[#2A384A]/60 font-mono text-[9px] text-[#9BAABD]">
                    <span>OBSTACLES: <strong className="text-[#8ad2ff]">{sc.obstaclesCount} Hulls</strong></span>
                    <span>DIFFICULTY: <strong className="text-[#F5B84B]">{sc.difficulty}</strong></span>
                    <span>RF QUALITY: <strong className="text-[#51dea3]">{sc.rfQuality}</strong></span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Dynamics & Constraints (7 cols) */}
        <div className="lg:col-span-7 flex flex-col gap-3">
          {/* Atmospheric & Aerodynamic Dynamics */}
          <div className="p-3 bg-[#151F2D] rounded border border-[#2A384A] flex flex-col gap-2.5">
            <div className="flex items-center justify-between pb-1.5 border-b border-[#2A384A]">
              <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold text-[#EAF1F8]">
                <span className="material-symbols-outlined text-[16px] text-[#8ad2ff]">air</span>
                Atmospheric & Aerodynamic Dynamics
              </div>
              <span className="font-mono text-[9px] text-[#51dea3] bg-[#51dea3]/10 px-1.5 py-0.5 rounded">
                NAVIER-STOKES 2.5D
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
              {/* Wind Bearing Compass Dial (4 cols) */}
              <div className="md:col-span-4 flex flex-col items-center justify-center p-2 bg-[#101925] rounded border border-[#2A384A]">
                <div className="relative w-24 h-24 flex items-center justify-center">
                  <div className="absolute inset-0 rounded-full border border-[#2A384A] flex items-center justify-center">
                    <span className="absolute top-1 text-[8px] font-mono text-[#9BAABD]">N</span>
                    <span className="absolute right-1 text-[8px] font-mono text-[#9BAABD]">E</span>
                    <span className="absolute bottom-1 text-[8px] font-mono text-[#9BAABD]">S</span>
                    <span className="absolute left-1 text-[8px] font-mono text-[#9BAABD]">W</span>
                  </div>
                  {/* Rotating needle */}
                  <div
                    className="w-1 h-16 bg-[#8ad2ff] rounded transition-transform duration-300"
                    style={{ transform: `rotate(${windBearing}deg)` }}
                  ></div>
                  <div className="w-2.5 h-2.5 rounded-full bg-[#8ad2ff] z-10"></div>
                </div>
                <span className="font-mono text-[10px] text-[#8ad2ff] font-bold mt-1">
                  BEARING: {String(windBearing).padStart(3, '0')}° ({windBearing > 0 && windBearing < 90 ? 'NE' : windBearing < 180 ? 'SE' : windBearing < 270 ? 'SW' : 'NW'})
                </span>
              </div>

              {/* Wind Sliders (8 cols) */}
              <div className="md:col-span-8 flex flex-col gap-2">
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between font-mono text-[10px]">
                    <span className="text-[#9BAABD]">MEAN WIND VELOCITY</span>
                    <span className="text-[#8ad2ff] font-bold">{windSpeed.toFixed(1)} m/s (~{(windSpeed * 1.94).toFixed(1)} kts)</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="25"
                    step="0.5"
                    value={windSpeed}
                    onChange={(e) => setWindSpeed(parseFloat(e.target.value))}
                    className="accent-[#8ad2ff] bg-[#101925] h-1.5 rounded cursor-pointer"
                  />
                  <div className="flex justify-between font-mono text-[8px] text-[#9BAABD]">
                    <span>0 (CALM)</span>
                    <span>10 (MODERATE)</span>
                    <span>20 (GALE FORCE)</span>
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between font-mono text-[10px]">
                    <span className="text-[#9BAABD]">GUST TURBULENCE (DRYDEN MODEL)</span>
                    <span className="text-[#F5B84B] font-bold">±{gustTurbulence.toFixed(1)} m/s variance</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="10"
                    step="0.2"
                    value={gustTurbulence}
                    onChange={(e) => setGustTurbulence(parseFloat(e.target.value))}
                    className="accent-[#F5B84B] bg-[#101925] h-1.5 rounded cursor-pointer"
                  />
                </div>

                <div className="flex items-center justify-between pt-1 font-mono text-[9px] text-[#9BAABD]">
                  <span>AIR DENSITY: <strong className="text-[#EAF1F8]">1.225 kg/m³ STD ISA</strong></span>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={thermalConvection}
                      onChange={(e) => setThermalConvection(e.target.checked)}
                      className="accent-[#51dea3]"
                    />
                    <span className="text-[#EAF1F8]">THERMAL CONVECTION (+3.2 m/s Plumes)</span>
                  </label>
                </div>
              </div>
            </div>
          </div>

          {/* Dynamic Weather System Layer (VISUAL ONLY — Three.js) */}
          <div className="p-3 bg-[#151F2D] rounded border border-[#2A384A] flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-1 border-b border-[#2A384A]">
              <span className="font-mono text-[11px] font-bold text-[#EAF1F8] flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px] text-[#38bdf8]">cloud_sync</span>
                Dynamic 3D Weather Overlay
              </span>
              <span className="font-mono text-[9px] text-[#F5B84B] bg-[#F5B84B]/10 px-1.5 py-0.5 rounded border border-[#F5B84B]/40 font-bold">
                VISUAL ONLY — Three.js
              </span>
            </div>
            <p className="font-mono text-[9.5px] text-[#9BAABD]">
              Client-side rendering preset only. Does not alter C++ aerodynamic physics, sensor noise, or drone dynamics.
            </p>

            {/* Weather Selector Buttons */}
            <div className="grid grid-cols-3 gap-2" role="group" aria-label="Visual weather preset selector (Three.js visual only)">
              {[
                {
                  id: 'clear' as const,
                  label: 'CLEAR SKY',
                  icon: 'wb_sunny',
                  desc: 'Crisp night skyline, dry asphalt, 12km visibility',
                  color: '#f59e0b',
                },
                {
                  id: 'rainy' as const,
                  label: 'RAIN & WET',
                  icon: 'rainy',
                  desc: 'Downpour streaks, slick puddle PBR reflections, lightning',
                  color: '#38bdf8',
                },
                {
                  id: 'foggy' as const,
                  label: 'FOGGY HAZE',
                  icon: 'cloud',
                  desc: 'Volumetric ground mist, diffuse haze, low visibility',
                  color: '#94a3b8',
                },
              ].map((w) => {
                const isSelected = currentWeather === w.id;
                return (
                  <button
                    key={w.id}
                    onClick={() => handleSelectWeather(w.id)}
                    aria-label={`${w.label} (visual only Three.js preset)`}
                    aria-pressed={isSelected}
                    className={`p-2.5 rounded border text-left flex flex-col gap-1 transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#182638] border-[#38bdf8]'
                        : 'bg-[#101925] border-[#2A384A] hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[11px] font-bold flex items-center gap-1 text-white">
                        <span className="material-symbols-outlined text-[14px]" style={{ color: w.color }}>
                          {w.icon}
                        </span>
                        {w.label}
                      </span>
                      {isSelected && (
                        <span className="w-2 h-2 rounded-full bg-[#51dea3]"></span>
                      )}
                    </div>
                    <span className="font-mono text-[8.5px] text-[#9BAABD] leading-snug">
                      {w.desc}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Dynamic Atmospheric Physics Telemetry Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-white/[0.08] font-mono">
              <div className="flex flex-col">
                <span className="text-[9px] text-[#64748b]">Optical Visibility</span>
                <span className="text-[12px] font-bold text-[#e2e8f0]">
                  {currentWeather === 'clear' ? '12.0 km' : currentWeather === 'rainy' ? '1.8 km' : '450 m'}
                </span>
                <span className="text-[8px] text-[#38bdf8]">
                  {currentWeather === 'foggy' ? 'CAT III IFR' : 'VFR UNRESTRICTED'}
                </span>
              </div>

              <div className="flex flex-col">
                <span className="text-[9px] text-[#64748b]">Surface Wetness</span>
                <span className="text-[12px] font-bold text-[#e2e8f0]">
                  {currentWeather === 'rainy' ? '100% SLICK' : currentWeather === 'foggy' ? '45% DAMP' : '0% DRY'}
                </span>
                <span className="text-[8px] text-[#f59e0b]">
                  {currentWeather === 'rainy' ? 'ROUGHNESS 0.22' : 'ROUGHNESS 0.85'}
                </span>
              </div>

              <div className="flex flex-col">
                <span className="text-[9px] text-[#64748b]">Precipitation Rate</span>
                <span className="text-[12px] font-bold text-[#e2e8f0]">
                  {currentWeather === 'rainy' ? '24.8 mm/h' : currentWeather === 'foggy' ? '0.4 mm/h' : '0.0 mm/h'}
                </span>
                <span className="text-[8px] text-[#51dea3]">
                  {currentWeather === 'rainy' ? 'ACTIVE PARTICLES' : 'NO DROPLETS'}
                </span>
              </div>

              <div className="flex flex-col">
                <span className="text-[9px] text-[#64748b]">Relative Humidity</span>
                <span className="text-[12px] font-bold text-[#e2e8f0]">
                  {currentWeather === 'rainy' ? '98 %' : currentWeather === 'foggy' ? '95 %' : '42 %'}
                </span>
                <span className="text-[8px] text-[#a855f7]">DEW POINT 14°C</span>
              </div>
            </div>
          </div>

          {/* Spatial Collision Geometry & Geofencing Table */}
          <div className="p-3 bg-[#151F2D] rounded border border-[#2A384A] flex flex-col gap-2">
            <div className="flex items-center justify-between pb-1 border-b border-[#2A384A]">
              <span className="font-mono text-[11px] font-bold text-[#EAF1F8] flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px] text-[#8ad2ff]">grid_guides</span>
                Spatial Collision Geometry & Geofencing Table
              </span>
              <span className="font-mono text-[9px] text-[#51dea3] bg-[#51dea3]/10 px-1.5 py-0.5 rounded">
                BVH TREE ACTIVE
              </span>
            </div>

            <div className="overflow-x-auto max-h-44">
              <table className="w-full text-left font-mono text-[10px] border-collapse">
                <thead className="bg-[#101925] text-[#9BAABD] text-[9px]">
                  <tr>
                    <th className="p-1.5">HULL ID</th>
                    <th className="p-1.5">TYPE</th>
                    <th className="p-1.5">BOUNDS (X, Y, Z)</th>
                    <th className="p-1.5">AVOID BUFFER</th>
                    <th className="p-1.5 text-right">STATE</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2A384A]/40 text-[#EAF1F8]">
                  <tr>
                    <td className="p-1.5 font-bold text-[#F06B72]">NFZ-CYL-ALPHA</td>
                    <td className="p-1.5 text-[#9BAABD]">Cylindrical NFZ (Hospital)</td>
                    <td className="p-1.5">R: 85m | H: 250m</td>
                    <td className="p-1.5 text-[#8ad2ff]">25.0m Repulsion</td>
                    <td className="p-1.5 text-right font-bold text-[#F06B72]">HARD CEILING</td>
                  </tr>
                  <tr>
                    <td className="p-1.5 font-bold text-[#8ad2ff]">BLD-CAN-TOWER-08</td>
                    <td className="p-1.5 text-[#9BAABD]">Extruded Convex Prism</td>
                    <td className="p-1.5">45m × 40m × 165m</td>
                    <td className="p-1.5 text-[#8ad2ff]">12.0m Dynamic</td>
                    <td className="p-1.5 text-right font-semibold text-[#51dea3]">COLLIDABLE</td>
                  </tr>
                  <tr>
                    <td className="p-1.5 font-bold text-[#8ad2ff]">BLD-CAN-CORE-02</td>
                    <td className="p-1.5 text-[#9BAABD]">High-Rise Concrete Mass</td>
                    <td className="p-1.5">60m × 55m × 210m</td>
                    <td className="p-1.5 text-[#8ad2ff]">15.0m Dynamic</td>
                    <td className="p-1.5 text-right font-semibold text-[#51dea3]">COLLIDABLE</td>
                  </tr>
                  <tr>
                    <td className="p-1.5 font-bold text-[#F5B84B]">CRANE-JIB-ROTARY</td>
                    <td className="p-1.5 text-[#9BAABD]">Kinetic Mast & Boom</td>
                    <td className="p-1.5">8m × 65m × 180m</td>
                    <td className="p-1.5 text-[#F5B84B]">20.0m Sweep</td>
                    <td className="p-1.5 text-right font-semibold text-[#F5B84B]">DYNAMIC</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
