import { UrbanBuildingSpec } from './waterSceneMath';

export interface DetailedUrbanHouseSpec extends UrbanBuildingSpec {
  roofStyle: 'gabled' | 'terrace';
  hasWaterTank: boolean;
  hasBalconyBand: boolean;
}

interface NeighborhoodBlockSeed {
  latMin: number;
  latMax: number;
  lonMin: number;
  lonMax: number;
  stepLat: number;
  stepLon: number;
  yawRad: number;
  zone: 'zaracay_sur' | 'zaracay_centro' | 'zaracay_norte';
}

// Real built-up urban blocks across Barrio Zaracay Sur, Este, and Norte visible on the satellite orthophoto
// Replacing flat Google Maps roof imagery with genuine 3D Ecuadorian houses & low-rise buildings
const ZARACAY_INFILL_BLOCKS: NeighborhoodBlockSeed[] = [
  // Barrio Zaracay Sur — residential blocks between Río Pove & Calle Luis Alberto Valencia (East of Av. Río Toachi)
  {
    latMin: -0.25625,
    latMax: -0.25465,
    lonMin: -79.16455,
    lonMax: -79.16135,
    stepLat: 0.00034,
    stepLon: 0.00038,
    yawRad: 0.05,
    zone: 'zaracay_sur',
  },
  // Barrio Zaracay Sur — dense neighborhood blocks between Calle Luis Alberto Valencia, San Miguel & 6 de Noviembre
  {
    latMin: -0.25802,
    latMax: -0.25638,
    lonMin: -79.16455,
    lonMax: -79.16135,
    stepLat: 0.00033,
    stepLon: 0.00038,
    yawRad: 0.04,
    zone: 'zaracay_sur',
  },
  // South-West Zaracay (south of Río Pove between Calle Chigüilpe, Redondel Pío XII & Calle 6 de Noviembre)
  {
    latMin: -0.25805,
    latMax: -0.25635,
    lonMin: -79.16985,
    lonMax: -79.16505,
    stepLat: 0.00035,
    stepLon: 0.00040,
    yawRad: -0.04,
    zone: 'zaracay_sur',
  },
  // Centro Zaracay — blocks South of Av. Quito & West of Calle Chigüilpe
  {
    latMin: -0.25615,
    latMax: -0.25525,
    lonMin: -79.16985,
    lonMax: -79.16805,
    stepLat: 0.00034,
    stepLon: 0.00038,
    yawRad: 0.02,
    zone: 'zaracay_centro',
  },
  // Barrio Zaracay Norte — blocks between Av. 29 de Mayo, Calle Ambato, Calle Latacunga & Av. Río Toachi
  {
    latMin: -0.25375,
    latMax: -0.25155,
    lonMin: -79.16985,
    lonMax: -79.16535,
    stepLat: 0.00036,
    stepLon: 0.00040,
    yawRad: 0.02,
    zone: 'zaracay_norte',
  },
  // North-East terrace (Calle Río Blanco & Av. Calazacón North residential/commercial blocks)
  {
    latMin: -0.25345,
    latMax: -0.25155,
    lonMin: -79.16475,
    lonMax: -79.16145,
    stepLat: 0.00038,
    stepLon: 0.00042,
    yawRad: 0.08,
    zone: 'zaracay_norte',
  },
];

// Authentic Santo Domingo residential & commercial stucco/brick palettes
const ECUADOR_RES_WALLS = [
  0xf2e8d9, // warm cream stucco
  0xe7c8b0, // terracotta peach
  0xd5e4ef, // coastal sky blue
  0xd8e8dc, // soft tropical mint
  0xefe1ba, // warm ochre yellow
  0xe4e2dc, // concrete plaster light grey
  0xdcb5a2, // salmon clay brick
  0xebe6df, // whitewashed lime
];

const ECUADOR_COMM_WALLS = [
  0xe8ecef,
  0xdfe6ee,
  0xeee8dc,
  0xd8e2ea,
  0xf0e6d6,
];

const ECUADOR_GABLED_ROOFS = [
  0xa44d3a, // classic red-terracotta zinc/teja
  0x8c4435, // deep clay tile
  0x6b7785, // corrugated galvanized zinc
  0x3b607a, // painted blue-slate duratecho
  0x7c513e, // weathered rust-brown tile
  0x5a6b5f, // muted green duratecho
];

const ECUADOR_TERRACE_ROOFS = [
  0xb9bec2, // raw concrete slab terrace
  0xc6c9cc, // light weathered concrete
  0xa8afb5, // medium slab grey
  0xbec2b8, // warm concrete terrace
];

function detHash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Upgrades base OSM buildings with roof style / rooftop water tank / balcony metadata
 * and appends realistic procedural 3D Santo Domingo neighborhood houses covering
 * all residential & commercial blocks that previously showed only flat satellite imagery.
 */
export function buildDetailedNeighborhoodHouses(
  baseBuildings: readonly UrbanBuildingSpec[],
): DetailedUrbanHouseSpec[] {
  const out: DetailedUrbanHouseSpec[] = baseBuildings.map((b, idx) => {
    const h = detHash(idx * 17.3 + 3.1);
    const roofStyle: 'gabled' | 'terrace' =
      b.style === 'modern' || h > 0.56 ? 'terrace' : 'gabled';
    return {
      ...b,
      roofStyle,
      hasWaterTank: roofStyle === 'terrace' && detHash(idx * 29.1 + 5.7) > 0.35,
      hasBalconyBand: b.floors >= 2 && detHash(idx * 41.7 + 1.9) > 0.45,
    };
  });

  let seedIdx = 500;
  for (const block of ZARACAY_INFILL_BLOCKS) {
    for (let lat = block.latMin; lat <= block.latMax; lat += block.stepLat) {
      for (let lon = block.lonMin; lon <= block.lonMax; lon += block.stepLon) {
        seedIdx++;
        const r1 = detHash(seedIdx * 13.7 + 1.1);
        const r2 = detHash(seedIdx * 23.3 + 4.7);
        const r3 = detHash(seedIdx * 37.9 + 8.3);
        const r4 = detHash(seedIdx * 53.1 + 2.9);

        // Leave organic backyard / patio breathing gaps (~18% open yards) so blocks look like real Santo Domingo
        if (r1 < 0.16) continue;

        const jLat = (r2 - 0.5) * block.stepLat * 0.36;
        const jLon = (r3 - 0.5) * block.stepLon * 0.36;
        const hLat = lat + jLat;
        const hLon = lon + jLon;

        const isCentro = block.zone === 'zaracay_centro';
        const isSur = block.zone === 'zaracay_sur';

        const style: 'commercial' | 'residential' | 'modern' = isCentro
          ? r4 > 0.45
            ? 'commercial'
            : 'modern'
          : isSur
            ? r4 > 0.86
              ? 'commercial'
              : 'residential'
            : r4 > 0.72
              ? 'commercial'
              : 'residential';

        const floors = isCentro
          ? r1 > 0.65
            ? 3
            : 2
          : isSur
            ? r1 > 0.82
              ? 2
              : 1
            : r1 > 0.74
              ? 2
              : 1;

        const widthScale = 0.42 + r2 * 0.30;
        const depthScale = 0.36 + r3 * 0.26;
        const roofStyle: 'gabled' | 'terrace' =
          style === 'modern' || (floors >= 2 && r4 > 0.42) || r1 > 0.66
            ? 'terrace'
            : 'gabled';

        const wallPalette = style === 'residential' ? ECUADOR_RES_WALLS : ECUADOR_COMM_WALLS;
        const wallHex = wallPalette[Math.floor(r2 * wallPalette.length) % wallPalette.length];
        const roofPalette = roofStyle === 'gabled' ? ECUADOR_GABLED_ROOFS : ECUADOR_TERRACE_ROOFS;
        const roofHex = roofPalette[Math.floor(r3 * roofPalette.length) % roofPalette.length];

        out.push({
          lat: hLat,
          lon: hLon,
          floors,
          widthScale,
          depthScale,
          roofHex,
          wallHex,
          style,
          yawRad: block.yawRad + (r4 - 0.5) * 0.1,
          roofStyle,
          hasWaterTank: roofStyle === 'terrace' && r1 > 0.38,
          hasBalconyBand: floors >= 2 && r3 > 0.44,
        });
      }
    }
  }

  return out;
}
