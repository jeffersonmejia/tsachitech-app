/// <reference types="google.maps" />
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  Map as GoogleMap,
  Pin,
  useMap,
  type MapMouseEvent,
} from '@vis.gl/react-google-maps';
import {
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Layers,
  MapPin,
  Radar,
} from 'lucide-react';
import {
  CORRIDOR_BOUNDS,
  CORRIDOR_CENTER,
  RIO_POVE_WAYPOINTS,
  type ShelterPoint,
} from '../data/santoDomingoData';
import { latLonToGrid, type TerrainModel } from '../sim/hydrology';
import type { EvacuationRouteResult } from '../sim/routing';
import type { SocavonPointDanger, SocavonRecord } from '../data/socavonesAndMaterials';
import type { BusSocavonTelemetry } from '../sim/busSocavonScenario';

interface GoogleMapsRadarPanelProps {
  open: boolean;
  onToggleOpen: () => void;
  terrain: TerrainModel;
  shelters: ShelterPoint[];
  selectedPoint: {
    row: number;
    col: number;
    lat: number;
    lon: number;
    label: string;
  };
  selectedPointSocavonDanger?: SocavonPointDanger;
  route: EvacuationRouteResult;
  riverRiseM: number;
  isFloodAlert?: boolean;
  onSelectCell: (row: number, col: number) => void;
  socavones?: SocavonRecord[];
  repairedSocavonIds?: string[];
  onSelectSocavon?: (socavon: SocavonRecord) => void;
  busScenario?: BusSocavonTelemetry | null;
}

const GOOGLE_MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) ?? '';

function RadarVectorOverlays({
  routeCoordsKey,
  routePathCoords,
  riverRiseM,
  isFloodAlert,
  isStartFlooded,
  selectedLat,
  selectedLon,
  recenterSignal,
}: {
  routeCoordsKey: string;
  routePathCoords: Array<{ lat: number; lng: number }>;
  riverRiseM: number;
  isFloodAlert: boolean;
  isStartFlooded: boolean;
  selectedLat: number;
  selectedLon: number;
  recenterSignal: number;
}) {
  const map = useMap('zaracay-radar-map');
  const floodBandPolylineRef = useRef<google.maps.Polyline | null>(null);
  const riverPolylineRef = useRef<google.maps.Polyline | null>(null);
  const routePolylineRef = useRef<google.maps.Polyline | null>(null);
  const boundsRectRef = useRef<google.maps.Rectangle | null>(null);
  const dangerCircleRef = useRef<google.maps.Circle | null>(null);
  const routeCoordsRef = useRef(routePathCoords);
  const firstPanSkippedRef = useRef(false);
  routeCoordsRef.current = routePathCoords;

  // Draw Río Pove flood band, channel & 3D corridor outline using imperative refs
  useEffect(() => {
    if (!map || typeof google === 'undefined' || !google.maps) return;

    const riverPath = RIO_POVE_WAYPOINTS.map(([lat, lng]) => ({ lat, lng }));

    if (!floodBandPolylineRef.current) {
      floodBandPolylineRef.current = new google.maps.Polyline({
        path: riverPath,
        geodesic: true,
        strokeColor: '#EF4444',
        strokeOpacity: 0,
        strokeWeight: 18,
        clickable: false,
        zIndex: 10,
        map,
      });
    } else {
      floodBandPolylineRef.current.setMap(map);
    }

    if (!riverPolylineRef.current) {
      riverPolylineRef.current = new google.maps.Polyline({
        path: riverPath,
        geodesic: true,
        strokeColor: '#0284C7',
        strokeOpacity: 0.9,
        strokeWeight: 4,
        clickable: false,
        zIndex: 15,
        map,
      });
    } else {
      riverPolylineRef.current.setMap(map);
    }

    if (!boundsRectRef.current) {
      boundsRectRef.current = new google.maps.Rectangle({
        bounds: {
          north: CORRIDOR_BOUNDS.latMax,
          south: CORRIDOR_BOUNDS.latMin,
          east: CORRIDOR_BOUNDS.lonMax,
          west: CORRIDOR_BOUNDS.lonMin,
        },
        strokeColor: '#155EEF',
        strokeOpacity: 0.5,
        strokeWeight: 1.5,
        fillColor: '#155EEF',
        fillOpacity: 0.03,
        clickable: false,
        map,
      });
    } else {
      boundsRectRef.current.setMap(map);
    }

    if (!dangerCircleRef.current) {
      dangerCircleRef.current = new google.maps.Circle({
        center: { lat: selectedLat, lng: selectedLon },
        radius: 36,
        strokeColor: '#DC2626',
        strokeOpacity: 0.85,
        strokeWeight: 1.5,
        fillColor: '#EF4444',
        fillOpacity: 0.25,
        clickable: false,
        visible: false,
        zIndex: 25,
        map,
      });
    } else {
      dangerCircleRef.current.setMap(map);
    }

    return () => {
      floodBandPolylineRef.current?.setMap(null);
      floodBandPolylineRef.current = null;
      riverPolylineRef.current?.setMap(null);
      riverPolylineRef.current = null;
      boundsRectRef.current?.setMap(null);
      boundsRectRef.current = null;
      dangerCircleRef.current?.setMap(null);
      dangerCircleRef.current = null;
    };
  }, [map]);

  // Turn Río Pove, flood buffer corridor & boundary RED when river is in flood/alert state
  useEffect(() => {
    const riverPoly = riverPolylineRef.current;
    const bandPoly = floodBandPolylineRef.current;
    const boundsRect = boundsRectRef.current;

    const isRed = isFloodAlert || riverRiseM >= 1.8;
    const isWarning = !isRed && riverRiseM >= 1.25;

    if (riverPoly) {
      riverPoly.setOptions({
        strokeWeight: isRed ? Math.min(11, 5.5 + riverRiseM * 1.4) : Math.min(7, 4 + riverRiseM * 0.9),
        strokeColor: isRed ? '#DC2626' : isWarning ? '#D97706' : '#0284C7',
        strokeOpacity: isRed ? 0.96 : 0.88,
      });
    }

    if (bandPoly) {
      bandPoly.setOptions({
        strokeColor: isRed ? '#EF4444' : '#F59E0B',
        strokeOpacity: isRed ? Math.min(0.46, 0.24 + riverRiseM * 0.06) : isWarning ? 0.2 : 0,
        strokeWeight: isRed ? Math.min(36, 16 + riverRiseM * 5.2) : 16,
      });
    }

    if (boundsRect) {
      boundsRect.setOptions({
        strokeColor: isRed ? '#DC2626' : '#155EEF',
        fillColor: isRed ? '#EF4444' : '#155EEF',
        fillOpacity: isRed ? 0.08 : 0.03,
      });
    }
  }, [riverRiseM, isFloodAlert]);

  // Show red danger ring around user marker if standing in flooded zone
  useEffect(() => {
    const circle = dangerCircleRef.current;
    if (!circle) return;
    circle.setCenter({ lat: selectedLat, lng: selectedLon });
    circle.setVisible(isStartFlooded);
  }, [selectedLat, selectedLon, isStartFlooded]);

  // Auto-pan radar smoothly whenever the user places/moves the marker (in 3D or on radar)
  useEffect(() => {
    if (!map) return;
    if (!firstPanSkippedRef.current) {
      firstPanSkippedRef.current = true;
      return;
    }
    map.panTo({ lat: selectedLat, lng: selectedLon });
  }, [map, selectedLat, selectedLon]);

  // Update active safe evacuation route polyline on Google Maps
  useEffect(() => {
    if (!map || typeof google === 'undefined' || !google.maps) return;
    const path = routeCoordsRef.current;
    if (path.length < 2) {
      routePolylineRef.current?.setMap(null);
      return;
    }
    if (!routePolylineRef.current) {
      routePolylineRef.current = new google.maps.Polyline({
        path,
        geodesic: true,
        strokeColor: '#059669',
        strokeOpacity: 0.95,
        strokeWeight: 4,
        clickable: false,
        zIndex: 20,
        map,
      });
    } else {
      routePolylineRef.current.setPath(path);
      routePolylineRef.current.setMap(map);
    }
    return () => {
      routePolylineRef.current?.setMap(null);
      routePolylineRef.current = null;
    };
  }, [map, routeCoordsKey]);

  // Manual recenter on marker / Barrio Zaracay when user clicks target button
  useEffect(() => {
    if (!map || recenterSignal === 0) return;
    map.panTo({ lat: selectedLat, lng: selectedLon });
    map.setZoom(16);
  }, [map, recenterSignal, selectedLat, selectedLon]);

  return null;
}

export function GoogleMapsRadarPanel({
  open,
  onToggleOpen,
  terrain,
  shelters,
  selectedPoint,
  selectedPointSocavonDanger,
  route,
  riverRiseM,
  isFloodAlert = false,
  onSelectCell,
  socavones = [],
  repairedSocavonIds = [],
  onSelectSocavon,
  busScenario = null,
}: GoogleMapsRadarPanelProps) {
  const [mapType, setMapType] = useState<'hybrid' | 'terrain' | 'roadmap'>('hybrid');
  const [recenterSignal, setRecenterSignal] = useState(0);

  const isPointDanger = Boolean(selectedPointSocavonDanger?.inDanger) || route.isStartFlooded;
  const isRedState = isFloodAlert || riverRiseM >= 1.8 || isPointDanger;

  const routePathCoords = useMemo(
    () => route.path.map((pt) => ({ lat: pt.lat, lng: pt.lon })),
    [route.path],
  );

  const routeCoordsKey = useMemo(() => {
    if (routePathCoords.length === 0) return 'empty';
    const first = routePathCoords[0];
    const last = routePathCoords[routePathCoords.length - 1];
    return `${routePathCoords.length}:${first.lat.toFixed(5)},${first.lng.toFixed(5)}-${last.lat.toFixed(5)},${last.lng.toFixed(5)}`;
  }, [routePathCoords]);

  const handleRadarMapClick = (ev: MapMouseEvent) => {
    const latLng = ev.detail.latLng;
    if (!latLng) return;
    const clampedLat = Math.max(
      terrain.bounds.latMin + 0.00005,
      Math.min(terrain.bounds.latMax - 0.00005, latLng.lat),
    );
    const clampedLon = Math.max(
      terrain.bounds.lonMin + 0.00005,
      Math.min(terrain.bounds.lonMax - 0.00005, latLng.lng),
    );
    const { row, col } = latLonToGrid(clampedLat, clampedLon, terrain.bounds);
    onSelectCell(row, col);
  };

  return (
    <aside
      aria-label="Radar circular Google Maps Barrio Zaracay"
      className="pointer-events-none absolute left-4 bottom-4 z-30 flex flex-col items-start gap-2"
    >
      {/* Expanded Circular Minimalist Obsidian Radar Minimap */}
      {open ? (
        <div className="pointer-events-auto relative flex flex-col items-center">
          {/* Circular Black Bezel — shifts to deep crimson accent on flood alert */}
          <div
            className={`relative w-[224px] h-[224px] sm:w-[248px] sm:h-[248px] rounded-full p-1.5 transition-all duration-300 ${
              isRedState
                ? 'bg-[#16070B]/95 border border-rose-500/75 ring-4 ring-rose-500/20 shadow-[0_22px_54px_-10px_rgba(225,29,72,0.52)]'
                : 'bg-[#090B10]/95 border border-white/15 shadow-[0_22px_54px_-12px_rgba(0,0,0,0.75)]'
            }`}
          >
            {/* Top Compass / Alert Indicator in Minimalist Black */}
            <span
              aria-hidden="true"
              className={`absolute -top-2.5 left-1/2 -translate-x-1/2 z-20 px-2.5 py-0.5 rounded-full text-[9.5px] font-semibold tracking-wide border shadow-md transition-colors ${
                isRedState
                  ? 'bg-rose-600 text-white border-rose-400/70'
                  : 'bg-[#090B10] text-white/90 border-white/18'
              }`}
            >
              {isRedState ? 'Alerta' : 'N'}
            </span>

            {/* Clipped Circular Live Google Map */}
            <div className="relative w-full h-full rounded-full overflow-hidden bg-[#0B0E14] ring-1 ring-white/10">
              {GOOGLE_MAPS_API_KEY ? (
                <APIProvider
                  apiKey={GOOGLE_MAPS_API_KEY}
                  language="es"
                  region="EC"
                  libraries={['marker']}
                >
                  <GoogleMap
                    id="zaracay-radar-map"
                    mapId="DEMO_MAP_ID"
                    internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                    defaultCenter={{ lat: CORRIDOR_CENTER.lat, lng: CORRIDOR_CENTER.lon }}
                    defaultZoom={15.6}
                    mapTypeId={mapType}
                    gestureHandling="greedy"
                    disableDefaultUI={true}
                    onClick={handleRadarMapClick}
                    style={{ width: '100%', height: '100%' }}
                  >
                    <RadarVectorOverlays
                      routeCoordsKey={routeCoordsKey}
                      routePathCoords={routePathCoords}
                      riverRiseM={riverRiseM}
                      isFloodAlert={isRedState}
                      isStartFlooded={isPointDanger}
                      selectedLat={selectedPoint.lat}
                      selectedLon={selectedPoint.lon}
                      recenterSignal={recenterSignal}
                    />

                    {/* Active User Point Marker — turns red when flooded OR on a socavón */}
                    <AdvancedMarker
                      position={{ lat: selectedPoint.lat, lng: selectedPoint.lon }}
                      title={`Tu ubicación: ${selectedPoint.label}`}
                      zIndex={40}
                    >
                      <Pin
                        background={isPointDanger || isRedState ? '#DC2626' : '#007AFF'}
                        borderColor="#FFFFFF"
                        glyphColor="#FFFFFF"
                        scale={0.98}
                      />
                    </AdvancedMarker>

                    {/* Mapped Sinkholes (Socavones) in Barrio Zaracay & Río Pove */}
                    {socavones.map((soc) => {
                      const isRepaired = repairedSocavonIds.includes(soc.id);
                      return (
                        <AdvancedMarker
                          key={soc.id}
                          position={{ lat: soc.lat, lng: soc.lon }}
                          title={`${soc.name} (${isRepaired ? 'Reparado' : `Socavón ${soc.depthM} m`})`}
                          zIndex={30}
                          onClick={() => onSelectSocavon?.(soc)}
                        >
                          <Pin
                            background={
                              isRepaired
                                ? '#059669'
                                : soc.severity === 'critico'
                                  ? '#DC2626'
                                  : '#D97706'
                            }
                            borderColor="#FFFFFF"
                            glyphColor="#FFFFFF"
                            scale={0.62}
                          />
                        </AdvancedMarker>
                      );
                    })}

                    {/* Safe High-Ground Shelters */}
                    {shelters.map((shelter) => {
                      const isTarget = route.targetShelter?.id === shelter.id;
                      return (
                        <AdvancedMarker
                          key={shelter.id}
                          position={{ lat: shelter.lat, lng: shelter.lon }}
                          title={shelter.name}
                          zIndex={isTarget ? 35 : 20}
                        >
                          <Pin
                            background={isTarget ? '#059669' : '#10B981'}
                            borderColor="#FFFFFF"
                            glyphColor="#FFFFFF"
                            scale={isTarget ? 0.85 : 0.65}
                          />
                        </AdvancedMarker>
                      );
                    })}

                    {/* Live Approaching / Braking Bus Marker during Sinkhole Prevention Scenario */}
                    {busScenario?.active && (
                      <AdvancedMarker
                        position={{ lat: busScenario.lat, lng: busScenario.lon }}
                        title={`Flota Imbabura (Disco 34 · IAA-2586) · ${Math.round(busScenario.speedKmh)} km/h (${busScenario.distanceToHoleM.toFixed(1)} m al socavón)`}
                        zIndex={55}
                      >
                        <Pin
                          background={
                            busScenario.phase === 'stopped_safe'
                              ? '#10B981'
                              : busScenario.phase === 'alert_braking' ||
                                  busScenario.phase === 'collapsing' ||
                                  busScenario.phase === 'fallen_in_hole'
                                ? '#EF4444'
                                : '#38BDF8'
                          }
                          borderColor="#FFFFFF"
                          glyphColor="#090B10"
                          scale={1.08}
                        />
                      </AdvancedMarker>
                    )}
                  </GoogleMap>
                </APIProvider>
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-5 text-center text-[11px] text-white/60 gap-1.5 bg-[#090B10]">
                  <MapPin className="w-4 h-4 text-sky-400" aria-hidden="true" />
                  <p className="font-semibold text-white">Radar Tierra</p>
                </div>
              )}
            </div>

            {/* Compact Minimalist Black Controls along the Right Bezel */}
            <div className="absolute -right-2.5 top-7 z-20 flex flex-col gap-1.5">
              <button
                type="button"
                onClick={onToggleOpen}
                title="Ocultar radar"
                aria-label="Ocultar radar Google Maps"
                className="w-7 h-7 rounded-full bg-[#090B10]/95 hover:bg-[#161B26] border border-white/15 shadow-lg flex items-center justify-center text-white/85 hover:text-white transition-all duration-150 active:scale-[0.94] cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setMapType((m) =>
                    m === 'hybrid' ? 'terrain' : m === 'terrain' ? 'roadmap' : 'hybrid',
                  )
                }
                title={
                  mapType === 'hybrid'
                    ? 'Modo Tierra · Cambiar a Relieve'
                    : mapType === 'terrain'
                      ? 'Modo Relieve · Cambiar a Calles'
                      : 'Modo Calles · Cambiar a Tierra'
                }
                aria-label="Cambiar tipo de mapa"
                className="w-7 h-7 rounded-full bg-[#090B10]/95 hover:bg-[#161B26] border border-white/15 shadow-lg flex items-center justify-center text-sky-400 hover:text-sky-300 transition-all duration-150 active:scale-[0.94] cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setRecenterSignal((n) => n + 1)}
                title="Centrar en tu marcador"
                aria-label="Centrar radar en tu marcador"
                className="w-7 h-7 rounded-full bg-[#090B10]/95 hover:bg-[#161B26] border border-white/15 shadow-lg flex items-center justify-center text-white/85 hover:text-white transition-all duration-150 active:scale-[0.94] cursor-pointer"
              >
                <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Slim Minimalist Black Street Tag tucked cleanly under the circular radar */}
          <div
            className={`mt-2 px-3 py-1 rounded-full border flex items-center gap-1.5 max-w-[232px] transition-all duration-200 ${
              isRedState
                ? 'bg-rose-600/95 border-rose-400/60 text-white shadow-lg'
                : 'bg-[#090B10]/95 border-white/14 text-white/90 shadow-lg'
            }`}
          >
            <MapPin
              className={`w-3 h-3 shrink-0 ${isRedState ? 'text-white' : 'text-sky-400'}`}
              aria-hidden="true"
            />
            <span className="text-[10.5px] font-medium truncate">{selectedPoint.label}</span>
          </div>
        </div>
      ) : (
        /* Collapsed Bottom-Left Black Pill Button */
        <button
          type="button"
          onClick={onToggleOpen}
          aria-expanded={open}
          className={`pointer-events-auto inline-flex items-center gap-2 px-3.5 py-2 border rounded-full text-[11.5px] font-semibold transition-all duration-150 active:scale-[0.97] cursor-pointer shadow-lg ${
            isRedState
              ? 'bg-rose-600/95 border-rose-400/60 text-white hover:bg-rose-600'
              : 'bg-[#090B10]/95 border-white/15 text-white hover:bg-[#141822]'
          }`}
        >
          <Radar
            className={`w-3.5 h-3.5 ${isRedState ? 'text-white' : 'text-sky-400'}`}
            aria-hidden="true"
          />
          <span>{isRedState ? 'Radar · Alerta' : 'Radar'}</span>
          <ChevronRight
            className={`w-3.5 h-3.5 ${isRedState ? 'text-rose-100' : 'text-white/55'}`}
            aria-hidden="true"
          />
        </button>
      )}
    </aside>
  );
}
