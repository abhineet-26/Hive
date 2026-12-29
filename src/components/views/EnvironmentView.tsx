import React, { useEffect, useRef, useState } from 'react';
import { SCENARIO_CATALOG } from '../../simulation/scenarios';
import { simulationEngine } from '../../simulation/engine';
import { hiveBridgeClient } from '../../transport/hiveBridgeClient';
import { BridgeDataMode } from '../../types/protocol';
import { ScenarioId, SimulationControlState, WeatherCondition } from '../../types/simulation';

interface EnvironmentViewProps {
  activeScenarioId: ScenarioId;
  onSelectScenario: (id: ScenarioId) => void;
  controls?: SimulationControlState;
  dataMode?: BridgeDataMode;
  onUpdateControls?: (updates: Partial<SimulationControlState>) => void;
}

export const EnvironmentView: React.FC<EnvironmentViewProps> = ({
  activeScenarioId,
  onSelectScenario,
  controls,
  dataMode = 'MOCK',
  onUpdateControls,
}) => {
  const currentWeather: WeatherCondition = controls?.weather || simulationEngine.weatherState.condition || 'clear';
  const authWeather = simulationEngine.weatherState;
  const authSensors = simulationEngine.sensorConfig;
  const isLive = dataMode === 'LIVE';

  const [windX, setWindX] = useState(authWeather.wind[0]);
  const [windY, setWindY] = useState(authWeather.wind[1]);
  const [windZ, setWindZ] = useState(authWeather.wind[2]);
  const [isNight, setIsNight] = useState(authWeather.isNight);
  const [weatherStatusMsg, setWeatherStatusMsg] = useState<string | null>(null);

  const authWindX = authWeather.wind[0];
  const authWindY = authWeather.wind[1];
  const authWindZ = authWeather.wind[2];
  const lastAuthWeatherKeyRef = useRef(
    `${authWeather.condition}:${authWindX}:${authWindY}:${authWindZ}:${authWeather.isNight}`
  );
  useEffect(() => {
    const nextKey = `${authWeather.condition}:${authWindX}:${authWindY}:${authWindZ}:${authWeather.isNight}`;
    if (nextKey !== lastAuthWeatherKeyRef.current) {
      lastAuthWeatherKeyRef.current = nextKey;
      setWindX(authWindX);
      setWindY(authWindY);
      setWindZ(authWindZ);
      setIsNight(authWeather.isNight);
    }
  }, [authWeather.condition, authWindX, authWindY, authWindZ, authWeather.isNight]);

  const [gpsNoise, setGpsNoise] = useState(authSensors.gpsNoise);
  const [imuNoise, setImuNoise] = useState(authSensors.imuNoise);
  const [compassNoise, setCompassNoise] = useState(authSensors.compassNoise);
  const [barometerNoise, setBarometerNoise] = useState(authSensors.barometerNoise);
  const [lidarRange, setLidarRange] = useState(authSensors.lidarRange);
  const [cameraRange, setCameraRange] = useState(authSensors.cameraRange);
  const [sensorStatusMsg, setSensorStatusMsg] = useState<string | null>(null);

  const [deploySuccess, setDeploySuccess] = useState(false);

  const windSpeed = Math.sqrt(windX * windX + windY * windY + windZ * windZ);
  const windBearing = Math.round(((Math.atan2(windX, windY) * 180) / Math.PI + 360) % 360);

  const sendWeatherUpdate = async (
    condition: WeatherCondition,
    nextWindX: number,
    nextWindY: number,
    nextWindZ: number,
    nextIsNight: boolean
  ) => {
    if (isLive) {
      const res = await hiveBridgeClient.sendCommand('set_weather', {
        condition,
        windX: nextWindX,
        windY: nextWindY,
        windZ: nextWindZ,
        isNight: nextIsNight,
      });
      setWeatherStatusMsg(
        res.status === 'accepted'
          ? `ACCEPTED (${res.requestId}): set_weather ${condition}`
          : `REJECTED: ${res.error?.message || res.error?.code}`
      );
      return;
    }
    simulationEngine.weatherState = {
      ...simulationEngine.weatherState,
      condition,
      wind: [nextWindX, nextWindY, nextWindZ],
      isNight: nextIsNight,
    };
    simulationEngine.notify();
    setWeatherStatusMsg(`[MOCK] Applied weather ${condition.toUpperCase()} locally.`);
  };

  const handleSelectWeather = (w: WeatherCondition) => {
    onUpdateControls?.({ weather: w });
    if (!isLive) {
      const presetWind: [number, number, number] =
        w === 'rainy' ? [3, -1, 0] : w === 'foggy' ? [1, 0, 0] : [0, 0, 0];
      simulationEngine.weatherState = {
        ...simulationEngine.weatherState,
        condition: w,
        wind: presetWind,
      };
      setWindX(presetWind[0]);
      setWindY(presetWind[1]);
      setWindZ(presetWind[2]);
      setWeatherStatusMsg(`[MOCK] Weather set to ${w.toUpperCase()}.`);
    } else {
      setWeatherStatusMsg(`Sending set_weather (${w})...`);
    }
  };

  const handleToggleNight = () => {
    const nextNight = !isNight;
    setIsNight(nextNight);
    void sendWeatherUpdate(currentWeather, windX, windY, windZ, nextNight);
  };

  const handleApplyWeather = () => {
    void sendWeatherUpdate(currentWeather, windX, windY, windZ, isNight);
  };

  const handleApplySensors = async () => {
    const payload = {
      gpsNoise,
      imuNoise,
      compassNoise,
      barometerNoise,
      lidarRange,
      cameraRange,
    };
    if (isLive) {
      const res = await hiveBridgeClient.sendCommand('set_sensor_config', payload);
      setSensorStatusMsg(
        res.status === 'accepted'
          ? `ACCEPTED (${res.requestId}): set_sensor_config`
          : `REJECTED: ${res.error?.message || res.error?.code}`
      );
      return;
    }
    simulationEngine.sensorConfig = { ...payload };
    simulationEngine.notify();
    setSensorStatusMsg('[MOCK] Applied sensor config locally.');
  };

  const handleDeployToEngine = async () => {
    await sendWeatherUpdate(currentWeather, windX, windY, windZ, isNight);
    if (!isLive) {
      simulationEngine.initScenario(activeScenarioId);
    }
    simulationEngine.addEvent(
      'INFO',
      'SIM-CORE',
      'HOST-DAEMON',
      `Environment parameters deployed: Wind (${windX.toFixed(1)}, ${windY.toFixed(1)}, ${windZ.toFixed(1)}) m/s, Weather ${currentWeather.toUpperCase()}, ${isNight ? 'NIGHT' : 'DAY'}.`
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
              setWindX(0);
              setWindY(0);
              setWindZ(0);
              setIsNight(false);
            }}
            className="px-2.5 py-1.5 bg-[#101925] border border-[#2A384A] hover:border-[#8ad2ff]/40 text-[#9BAABD] rounded font-mono text-[10px] transition-colors cursor-pointer"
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
                  BEARING: {String(windBearing).padStart(3, '0')}° ({
                    ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round((((windBearing % 360) + 360) % 360) / 45) % 8]
                  })
                </span>
              </div>

              {/* Wind Vector Sliders (8 cols) */}
              <div className="md:col-span-8 flex flex-col gap-2">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {[
                    { label: 'WIND X (m/s)', value: windX, set: setWindX },
                    { label: 'WIND Y (m/s)', value: windY, set: setWindY },
                    { label: 'WIND Z (m/s)', value: windZ, set: setWindZ },
                  ].map(({ label, value, set }) => (
                    <div key={label} className="flex flex-col gap-1">
                      <div className="flex items-center justify-between font-mono text-[9.5px]">
                        <span className="text-[#9BAABD]">{label}</span>
                        <span className="text-[#8ad2ff] font-bold">{value.toFixed(1)}</span>
                      </div>
                      <input
                        type="range"
                        min="-30"
                        max="30"
                        step="0.5"
                        value={value}
                        onChange={(e) => set(parseFloat(e.target.value))}
                        className="accent-[#8ad2ff] bg-[#101925] h-1.5 rounded cursor-pointer"
                      />
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 font-mono text-[9px] text-[#9BAABD]">
                  <span>MAGNITUDE: <strong className="text-[#8ad2ff]">{windSpeed.toFixed(1)} m/s</strong> ({(windSpeed * 1.94).toFixed(1)} kts)</span>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleToggleNight}
                      aria-pressed={isNight}
                      className={`px-2 py-1 rounded border font-mono text-[9.5px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                        isNight
                          ? 'bg-[#182638] border-[#a855f7] text-[#e9d5ff]'
                          : 'bg-[#101925] border-[#2A384A] text-[#f59e0b]'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[13px]">
                        {isNight ? 'dark_mode' : 'light_mode'}
                      </span>
                      {isNight ? 'NIGHT' : 'DAY'}
                    </button>
                    <button
                      onClick={handleApplyWeather}
                      className="px-2.5 py-1 rounded bg-[#101925] border border-[#51dea3]/50 hover:bg-[#51dea3]/10 text-[#51dea3] font-mono text-[9.5px] font-bold cursor-pointer transition-colors"
                    >
                      APPLY WEATHER
                    </button>
                  </div>
                </div>
                {weatherStatusMsg && (
                  <div className="font-mono text-[9px] text-[#8ad2ff]">{weatherStatusMsg}</div>
                )}
              </div>
            </div>
          </div>

          {/* Dynamic Weather System Layer */}
          <div className="p-3 bg-[#151F2D] rounded border border-[#2A384A] flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-1 border-b border-[#2A384A]">
              <span className="font-mono text-[11px] font-bold text-[#EAF1F8] flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px] text-[#38bdf8]">cloud_sync</span>
                Weather &amp; Atmospheric Physics
              </span>
              <span className={`font-mono text-[9px] px-1.5 py-0.5 rounded border font-bold ${
                isLive
                  ? 'text-[#51dea3] bg-[#51dea3]/10 border-[#51dea3]/40'
                  : 'text-[#F5B84B] bg-[#F5B84B]/10 border-[#F5B84B]/40'
              }`}>
                {isLive ? 'C++ AUTHORITATIVE' : 'MOCK LOCAL'}
              </span>
            </div>
            <p className="font-mono text-[9.5px] text-[#9BAABD]">
              Condition, wind vector, and day/night state dispatch <code className="text-[#8ad2ff]">set_weather</code> to the C++ SimEngine in LIVE mode. Surface wetness roughness and rain droplet particles remain <span className="text-[#F5B84B]">VISUAL ONLY — Three.js</span>.
            </p>

            {/* Weather Selector Buttons */}
            <div className="grid grid-cols-3 gap-2" role="group" aria-label="Weather condition selector">
              {[
                {
                  id: 'clear' as const,
                  label: 'CLEAR SKY',
                  icon: 'wb_sunny',
                  desc: 'Nominal drag & visibility, baseline battery draw',
                  color: '#f59e0b',
                },
                {
                  id: 'rainy' as const,
                  label: 'RAIN & WET',
                  icon: 'rainy',
                  desc: 'Increased drag/battery draw; Three.js wet PBR overlay',
                  color: '#38bdf8',
                },
                {
                  id: 'foggy' as const,
                  label: 'FOGGY HAZE',
                  icon: 'cloud',
                  desc: 'Reduced visibility & sensor range; Three.js mist overlay',
                  color: '#94a3b8',
                },
              ].map((w) => {
                const isSelected = currentWeather === w.id;
                return (
                  <button
                    key={w.id}
                    onClick={() => handleSelectWeather(w.id)}
                    aria-label={`${w.label} weather condition`}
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

            {/* Authoritative Atmospheric Physics Telemetry Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-white/[0.08] font-mono">
              <div className="flex flex-col">
                <span className="text-[9px] text-[#64748b]">Visibility ({isLive ? 'C++' : 'MOCK'})</span>
                <span className="text-[12px] font-bold text-[#e2e8f0]">
                  {authWeather.visibilityMeters.toFixed(0)} m
                </span>
                <span className="text-[8px] text-[#38bdf8]">
                  {authWeather.isNight ? 'NIGHT LIGHTING' : 'DAYLIGHT'}
                </span>
              </div>

              <div className="flex flex-col">
                <span className="text-[9px] text-[#64748b]">Drag Multiplier</span>
                <span className="text-[12px] font-bold text-[#e2e8f0]">
                  {authWeather.dragMultiplier.toFixed(2)}x
                </span>
                <span className="text-[8px] text-[#51dea3]">
                  {isLive ? 'C++ PHYSICS' : 'LOCAL DEFAULT'}
                </span>
              </div>

              <div className="flex flex-col">
                <span className="text-[9px] text-[#64748b]">Battery Multiplier</span>
                <span className="text-[12px] font-bold text-[#e2e8f0]">
                  {authWeather.batteryMultiplier.toFixed(2)}x
                </span>
                <span className="text-[8px] text-[#f59e0b]">
                  WIND [{authWeather.wind[0].toFixed(1)}, {authWeather.wind[1].toFixed(1)}, {authWeather.wind[2].toFixed(1)}]
                </span>
              </div>

              <div className="flex flex-col">
                <span className="text-[9px] text-[#64748b]">Surface Wetness</span>
                <span className="text-[12px] font-bold text-[#e2e8f0]">
                  {currentWeather === 'rainy' ? '100% SLICK' : currentWeather === 'foggy' ? '45% DAMP' : '0% DRY'}
                </span>
                <span className="text-[8px] text-[#F5B84B]">VISUAL ONLY — Three.js</span>
              </div>
            </div>
          </div>

          {/* Sensor & Perception Config (Phase 9) */}
          <div className="p-3 bg-[#151F2D] rounded border border-[#2A384A] flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-1 border-b border-[#2A384A]">
              <span className="font-mono text-[11px] font-bold text-[#EAF1F8] flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px] text-[#51dea3]">sensors</span>
                Sensor &amp; Perception Config (Phase 9)
              </span>
              <span className={`font-mono text-[9px] px-1.5 py-0.5 rounded border font-bold ${
                isLive
                  ? 'text-[#51dea3] bg-[#51dea3]/10 border-[#51dea3]/40'
                  : 'text-[#F5B84B] bg-[#F5B84B]/10 border-[#F5B84B]/40'
              }`}>
                {isLive ? 'C++ AUTHORITATIVE' : 'MOCK LOCAL'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 font-mono text-[9.5px]">
              {[
                { label: 'GPS Noise (m)', value: gpsNoise, auth: authSensors.gpsNoise, min: 0, max: 50, step: 0.5, set: setGpsNoise },
                { label: 'IMU Noise', value: imuNoise, auth: authSensors.imuNoise, min: 0, max: 10, step: 0.1, set: setImuNoise },
                { label: 'Compass Noise (rad)', value: compassNoise, auth: authSensors.compassNoise, min: 0, max: 1.5, step: 0.05, set: setCompassNoise },
                { label: 'Barometer Noise (m)', value: barometerNoise, auth: authSensors.barometerNoise, min: 0, max: 20, step: 0.5, set: setBarometerNoise },
                { label: 'LiDAR Range (m)', value: lidarRange, auth: authSensors.lidarRange, min: 5, max: 500, step: 5, set: setLidarRange },
                { label: 'Camera Range (m)', value: cameraRange, auth: authSensors.cameraRange, min: 5, max: 500, step: 5, set: setCameraRange },
              ].map((s) => (
                <div key={s.label} className="p-2 bg-[#101925] rounded border border-[#2A384A] flex flex-col gap-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[#9BAABD]">{s.label}</span>
                    <span className="text-[#8ad2ff] font-bold">{s.value}</span>
                  </div>
                  <input
                    type="range"
                    min={s.min}
                    max={s.max}
                    step={s.step}
                    value={s.value}
                    onChange={(e) => s.set(parseFloat(e.target.value))}
                    className="accent-[#51dea3] bg-[#0e141c] h-1.5 rounded cursor-pointer"
                  />
                  <span className="text-[8px] text-[#64748b]">Active: {s.auth}</span>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="font-mono text-[9px] text-[#8ad2ff]">{sensorStatusMsg || ''}</span>
              <button
                onClick={handleApplySensors}
                className="px-3 py-1.5 rounded bg-[#101925] border border-[#51dea3]/50 hover:bg-[#51dea3]/10 text-[#51dea3] font-mono text-[10px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <span className="material-symbols-outlined text-[13px]">tune</span>
                Apply Sensors
              </button>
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
