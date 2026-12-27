import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Compass, Navigation, Search, X, ZoomIn, ZoomOut } from 'lucide-react';
import { WORLD_HALF_SIZE, WORLD_ZONES } from '../data/biomes';
import { MISSIONS } from '../data/missions';
import { BiomeId, WorldZone } from '../types/game';

interface Props {
  playerPos?: [number, number, number];
  onClose: () => void;
  onFastTravel: (zoneId: BiomeId) => void;
  onStartZoneRace: (zoneId: BiomeId) => void;
}

export const WorldMapModal: React.FC<Props> = ({
  playerPos = [0, 0, 0],
  onClose,
  onFastTravel,
  onStartZoneRace,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [zoom, setZoom] = useState(1.0);
  const [pan, setPan] = useState<[number, number]>([0, 0]);
  const [search, setSearch] = useState('');
  const [selectedZone, setSelectedZone] = useState<WorldZone>(WORLD_ZONES[0]);
  const [dragging, setDragging] = useState(false);
  const dragOrigin = useRef<[number, number]>([0, 0]);

  const filteredZones = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return WORLD_ZONES;
    return WORLD_ZONES.filter(
      (z) => z.name.toLowerCase().includes(q) || z.subtitle.toLowerCase().includes(q) || z.surface.includes(q)
    );
  }, [search]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d')!;
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);

    const worldToScreen = (wx: number, wz: number): [number, number] => {
      const scale = (Math.min(W, H) / (WORLD_HALF_SIZE * 2.15)) * zoom;
      return [W * 0.5 + (wx + pan[0]) * scale, H * 0.5 + (wz + pan[1]) * scale];
    };

    // Dark tactical map background
    ctx.fillStyle = '#07111f';
    ctx.fillRect(0, 0, W, H);

    // Subtle map grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
    ctx.lineWidth = 1;
    for (let g = -1800; g <= 1800; g += 300) {
      const [x1, y1] = worldToScreen(g, -2000);
      const [x2, y2] = worldToScreen(g, 2000);
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      const [hx1, hy1] = worldToScreen(-2000, g);
      const [hx2, hy2] = worldToScreen(2000, g);
      ctx.beginPath(); ctx.moveTo(hx1, hy1); ctx.lineTo(hx2, hy2); ctx.stroke();
    }

    // Coastal ocean tint in SE
    ctx.fillStyle = 'rgba(14, 165, 233, 0.18)';
    ctx.beginPath();
    const [oc1, oy1] = worldToScreen(2000, 450);
    const [oc2, oy2] = worldToScreen(450, 2000);
    const [oc3, oy3] = worldToScreen(2000, 2000);
    ctx.moveTo(oc1, oy1); ctx.lineTo(oc2, oy2); ctx.lineTo(oc3, oy3); ctx.closePath(); ctx.fill();

    // Winding River
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
    ctx.lineWidth = 5 * zoom;
    ctx.beginPath();
    for (let rx = -900; rx <= 1650; rx += 60) {
      const rz = 820 + Math.sin(rx * 0.0028) * 160;
      const [sx, sy] = worldToScreen(rx, rz);
      if (rx === -900) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
    }
    ctx.stroke();

    // Major cross-map asphalt highways & Orbital Ringway
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
    ctx.lineWidth = 2.5 * zoom;
    for (const c of [-1200, -600, 0, 600, 1200]) {
      const [a, b] = worldToScreen(c, -1950);
      const [c2, d2] = worldToScreen(c, 1950);
      ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c2, d2); ctx.stroke();
      const [e, f] = worldToScreen(-1950, c);
      const [g2, h2] = worldToScreen(1950, c);
      ctx.beginPath(); ctx.moveTo(e, f); ctx.lineTo(g2, h2); ctx.stroke();
    }
    const [rcx, rcy] = worldToScreen(0, 0);
    const ringR = 920 * (Math.min(W, H) / (WORLD_HALF_SIZE * 2.15)) * zoom;
    ctx.beginPath();
    ctx.arc(rcx, rcy, ringR, 0, Math.PI * 2);
    ctx.stroke();

    // Route navigation line from player to selected destination
    const [px, py] = worldToScreen(playerPos[0], playerPos[2]);
    const [dx, dy] = worldToScreen(selectedZone.center[0], selectedZone.center[1]);
    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(dx, dy); ctx.stroke();
    ctx.setLineDash([]);

    // Draw all 16 Biome Zones & Markers
    for (const z of WORLD_ZONES) {
      const [zx, zy] = worldToScreen(z.center[0], z.center[1]);
      const zr = z.radius * (Math.min(W, H) / (WORLD_HALF_SIZE * 2.15)) * zoom * 0.45;
      const isSel = z.id === selectedZone.id;

      ctx.fillStyle = `${z.color}28`;
      ctx.beginPath();
      ctx.arc(zx, zy, zr, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = isSel ? '#f59e0b' : z.color;
      ctx.beginPath();
      ctx.arc(zx, zy, isSel ? 8 : 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = isSel ? 2.5 : 1.2;
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.font = isSel ? 'bold 12px sans-serif' : '11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(z.name, zx, zy - 12);
    }

    // Player live marker
    ctx.fillStyle = '#22d3ee';
    ctx.beginPath();
    ctx.arc(px, py, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
  }, [zoom, pan, selectedZone, playerPos]);

  const zoneMissions = MISSIONS.filter((m) => m.zoneId === selectedZone.id).length;

  return (
    <div className="modal-backdrop">
      <div className="worldmap-modal glass-panel">
        <header className="worldmap-header">
          <div className="row-gap">
            <Compass size={18} className="text-amber" />
            <h2>INTERACTIVE OPEN-WORLD MAP (16 BIOMES • 16 KM²)</h2>
          </div>
          <div className="row-gap">
            <button className="icon-btn" onClick={() => setZoom((z) => Math.min(2.8, z + 0.3))} title="Zoom In"><ZoomIn size={16} /></button>
            <button className="icon-btn" onClick={() => setZoom((z) => Math.max(0.7, z - 0.3))} title="Zoom Out"><ZoomOut size={16} /></button>
            <button className="icon-btn" onClick={onClose} title="Close"><X size={18} /></button>
          </div>
        </header>

        <div className="worldmap-body">
          <div className="worldmap-sidebar">
            <div className="search-input">
              <Search size={14} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search city, mountain, snow, village..."
              />
            </div>
            <div className="zone-list">
              {filteredZones.map((z) => (
                <button
                  key={z.id}
                  className={`zone-item ${selectedZone.id === z.id ? 'active' : ''}`}
                  onClick={() => {
                    setSelectedZone(z);
                    setPan([-z.center[0] * 0.4, -z.center[1] * 0.4]);
                  }}
                >
                  <span className="zone-dot" style={{ background: z.color }} />
                  <div>
                    <strong>{z.name}</strong>
                    <span>{z.subtitle}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="worldmap-canvas-wrap">
            <canvas
              ref={canvasRef}
              width={760}
              height={520}
              className="worldmap-canvas"
              onPointerDown={(e) => { setDragging(true); dragOrigin.current = [e.clientX, e.clientY]; }}
              onPointerMove={(e) => {
                if (!dragging) return;
                const dx = (e.clientX - dragOrigin.current[0]) * 3.5 / zoom;
                const dy = (e.clientY - dragOrigin.current[1]) * 3.5 / zoom;
                dragOrigin.current = [e.clientX, e.clientY];
                setPan(([px, py]) => [px + dx, py + dy]);
              }}
              onPointerUp={() => setDragging(false)}
              onPointerLeave={() => setDragging(false)}
            />

            <div className="worldmap-footer glass-panel">
              <div>
                <h3>{selectedZone.name}</h3>
                <p className="muted-sm">
                  {selectedZone.subtitle} • Surface: <strong>{selectedZone.surface.toUpperCase()}</strong> •{' '}
                  {zoneMissions} Missions • {selectedZone.hasGarage ? 'Garage Available' : 'Wilderness Sector'}
                </p>
              </div>
              <div className="row-gap">
                <button className="btn btn-cyan" onClick={() => onFastTravel(selectedZone.id)}>
                  <Navigation size={15} /> FAST TRAVEL / FREE DRIVE
                </button>
                <button className="btn btn-amber" onClick={() => onStartZoneRace(selectedZone.id)}>
                  START ZONE RACE
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
