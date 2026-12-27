import * as THREE from 'three';
import type { TextureLibrary } from './textures';
import type { BoxCollider } from './wastesAndArena';
import { bakeVerticalAO } from './vertexAO';
import {
  TILE_METERS,
  applyTriplanarWorldUVs,
  applyWorldBoxUVs,
  applyWorldCylinderUVs,
  applyWorldPlaneUVs,
} from './uvTiling';

export type WallEdge = 'n' | 's' | 'e' | 'w' | 'nw' | 'ne' | 'sw' | 'se';

export interface DenseBuildingSpec {
  x: number;
  z: number;
  w: number;
  h: number;
  d: number;
  tint?: number;
  domes?: number;
  upperTier?: boolean;
  tierHeight?: number;
  tierAlign?: 'c' | 'n' | 's' | 'e' | 'w';
  wallEdge?: WallEdge;
  awnings?: boolean;
  banner?: boolean;
  roofDetail?: 'tank' | 'solar' | 'chimney' | 'antenna' | 'mixed';
  archDoors?: boolean;
}

const ADOBE_PALETTE = [
  0xede0cf, // sun-baked pale sandstone
  0xe0ceb8, // warm desert sandstone
  0xf5ede2, // bleached sandstone plaster
  0xeae0d1, // light weathered clay
  0xd8c4ad, // toasted sandstone masonry
  0xe4d5c0, // dusty cream sandstone
] as const;

const AWNING_PALETTE = [
  0xb24f20, // burnt rust
  0xd98a3c, // sun-faded amber
  0x3b635c, // desert teal
] as const;

/**
 * Dense perimeter rowhouses, stepped mud-brick bastions, warehouse clusters,
 * and inner-quarter infill compounds packing Mos Eisley tightly up against all
 * four outer city walls (West x=-87.8, East x=89.8, North z=-22.9, South z=103.4).
 *
 * Every footprint is kept clear of orthogonal roads, diagonal spokes, plazas,
 * elevated decks, stair ramps, docking bays, patrol routes, and landmarks.
 */
export const DENSE_MOS_EISLEY_BUILDINGS: DenseBuildingSpec[] = [
  // =========================================================================
  // 1. NORTH OUTER WALL — WEST & MID-NW (flush against inner face z = -22.9)
  // =========================================================================
  // NW wall strip clearing tNW (-89,-24 r=4) & mast0 (-79.5,-18.5)
  { x: -83.4, z: -20.2, w: 3.4, h: 9.8, d: 3.2, tint: 0xd8c4ad, domes: 1, wallEdge: 'n', roofDetail: 'chimney' },
  { x: -73.0, z: -20.4, w: 10.6, h: 8.6, d: 4.8, tint: 0xe0ceb8, domes: 2, upperTier: true, tierHeight: 2.6, tierAlign: 'n', wallEdge: 'n', awnings: true, roofDetail: 'tank', archDoors: true },
  { x: -62.2, z: -21.0, w: 10.8, h: 9.2, d: 3.6, tint: 0xede0cf, domes: 2, upperTier: true, tierHeight: 2.2, tierAlign: 'c', wallEdge: 'n', awnings: true, roofDetail: 'solar', archDoors: true },
  // Tucked cleanly north of al0 (-57.5,-15.5, d=6.8 => z=-18.9)
  { x: -53.6, z: -20.9, w: 6.4, h: 7.8, d: 3.6, tint: 0xf5ede2, domes: 1, wallEdge: 'n', banner: true, roofDetail: 'chimney' },
  // Mid-NW North Wall directly behind arcadeSpecs[3] (z = -22.9..-17.2)
  { x: -36.0, z: -20.1, w: 10.6, h: 8.8, d: 5.5, tint: 0xd8c4ad, domes: 2, upperTier: true, tierHeight: 2.8, tierAlign: 'n', wallEdge: 'n', roofDetail: 'solar', banner: true },
  // Small NW bastion tucked beside West Market Street
  { x: -27.8, z: -21.2, w: 5.4, h: 7.6, d: 3.2, tint: 0xeae0d1, domes: 1, wallEdge: 'n', roofDetail: 'tank' },

  // =========================================================================
  // 2. NORTH OUTER WALL — EAST WING (flush against inner face z = -22.9)
  // =========================================================================
  { x: 56.2, z: -21.3, w: 11.4, h: 8.4, d: 3.0, tint: 0xede0cf, domes: 1, wallEdge: 'n', banner: true, roofDetail: 'tank' },
  { x: 67.2, z: -20.2, w: 10.4, h: 9.6, d: 5.2, tint: 0xe0ceb8, domes: 2, upperTier: true, tierHeight: 2.6, tierAlign: 'c', wallEdge: 'n', awnings: true, roofDetail: 'mixed', archDoors: true },
  { x: 76.6, z: -20.2, w: 8.0, h: 8.2, d: 5.2, tint: 0xf5ede2, domes: 1, upperTier: true, tierHeight: 2.2, tierAlign: 'n', wallEdge: 'n', roofDetail: 'solar', archDoors: true },
  // NE corner bastion clearing tNE (91,-24 r=4) & mast1 (82.5,-17.5)
  { x: 87.2, z: -18.8, w: 5.0, h: 10.4, d: 2.6, tint: 0xd8c4ad, domes: 1, upperTier: true, tierHeight: 2.6, tierAlign: 'e', wallEdge: 'e', roofDetail: 'antenna' },
  { x: 82.6, z: -21.2, w: 3.6, h: 7.8, d: 3.0, tint: 0xe4d5c0, domes: 0, wallEdge: 'n', roofDetail: 'chimney' },

  // =========================================================================
  // 3. WEST OUTER WALL — NORTH-WEST QUARTER (flush against x = -87.8)
  // =========================================================================
  { x: -84.2, z: -12.8, w: 7.2, h: 9.0, d: 10.4, tint: 0xe4d5c0, domes: 2, upperTier: true, tierHeight: 2.6, tierAlign: 'w', wallEdge: 'w', awnings: true, roofDetail: 'mixed', archDoors: true },
  { x: -85.8, z: -2.0, w: 4.0, h: 8.0, d: 11.2, tint: 0xd8c4ad, domes: 1, wallEdge: 'w', roofDetail: 'chimney' },
  // Dense stepped warehouses directly behind the Jawa Sandcrawler (-87.8..-76.5)
  { x: -83.4, z: 8.8, w: 8.8, h: 10.0, d: 9.6, tint: 0xe0ceb8, domes: 2, upperTier: true, tierHeight: 3.2, tierAlign: 'w', wallEdge: 'w', roofDetail: 'tank', banner: true },
  { x: -85.0, z: 19.0, w: 5.6, h: 8.6, d: 10.2, tint: 0xede0cf, domes: 1, upperTier: true, tierHeight: 2.4, tierAlign: 'c', wallEdge: 'w', roofDetail: 'solar' },
  { x: -85.2, z: 27.2, w: 5.2, h: 7.2, d: 5.6, tint: 0xf5ede2, domes: 1, wallEdge: 'w', roofDetail: 'chimney' },

  // =========================================================================
  // 4. NW INTERIOR BLOCK INFILL (between West Wall, Sandcrawler & West Market St)
  // =========================================================================
  { x: -78.2, z: -12.6, w: 4.4, h: 7.6, d: 8.0, tint: 0xf5ede2, domes: 1, awnings: true, roofDetail: 'solar', archDoors: true },
  // Narrow NW West Market Street frontage (clear of al0, cr_a, al2)
  { x: -51.8, z: -15.6, w: 3.0, h: 8.0, d: 4.8, tint: 0xe0ceb8, domes: 1, roofDetail: 'antenna' },
  { x: -57.2, z: 4.8, w: 6.2, h: 6.6, d: 4.8, tint: 0xede0cf, domes: 1, awnings: true, roofDetail: 'tank', archDoors: true },
  { x: -52.0, z: 2.4, w: 3.2, h: 8.2, d: 6.2, tint: 0xd8c4ad, domes: 1, upperTier: true, tierHeight: 2.0, awnings: true, roofDetail: 'mixed', archDoors: true },
  { x: -51.8, z: -3.2, w: 2.6, h: 7.2, d: 4.4, tint: 0xe4d5c0, domes: 0, roofDetail: 'chimney' },
  // Corner townhouse lining West Market St south of Sandcrawler (z = 28.4..30.5, clear of ft3)
  { x: -79.4, z: 29.8, w: 5.4, h: 6.2, d: 1.5, tint: 0xeae0d1, domes: 0, roofDetail: 'tank' },
  { x: -67.8, z: 29.4, w: 14.0, h: 6.4, d: 2.4, tint: 0xe0ceb8, domes: 1, awnings: true, roofDetail: 'chimney', archDoors: true },
  { x: -53.2, z: 28.6, w: 4.4, h: 6.8, d: 3.6, tint: 0xede0cf, domes: 1, awnings: true, roofDetail: 'tank' },
  { x: -52.0, z: 10.6, w: 3.2, h: 7.4, d: 4.6, tint: 0xf5ede2, domes: 1, roofDetail: 'chimney' },
  // Tucked alley house west of cityBlocks[0] (-68.5,-11.5) & south of North Wall rowhouse
  { x: -64.4, z: -17.6, w: 4.2, h: 7.0, d: 1.4, tint: 0xe4d5c0, domes: 0, roofDetail: 'chimney' },

  // =========================================================================
  // 5. MID-WEST OUTER WALL & BLOCK INFILL (z = 39.6..61.4, x = -87.8..-50.4)
  // =========================================================================
  // Flush along West Wall (wrapping around existing alley house -82, 54.5!)
  { x: -84.2, z: 45.0, w: 7.2, h: 9.4, d: 10.2, tint: 0xede0cf, domes: 2, upperTier: true, tierHeight: 2.8, tierAlign: 'w', wallEdge: 'w', awnings: true, roofDetail: 'mixed', archDoors: true },
  { x: -84.4, z: 60.0, w: 6.8, h: 8.6, d: 2.8, tint: 0xd8c4ad, domes: 0, wallEdge: 'w', roofDetail: 'chimney' },
  // West Wall strip behind cityBlocks[1]
  { x: -79.4, z: 46.8, w: 2.4, h: 7.2, d: 6.8, tint: 0xe4d5c0, domes: 1, roofDetail: 'tank' },
  // South flank of cityBlocks[1] along Freighter Row north sidewalk
  { x: -67.8, z: 59.8, w: 12.2, h: 7.2, d: 3.0, tint: 0xe4d5c0, domes: 2, awnings: true, banner: true, roofDetail: 'chimney', archDoors: true },
  // Along West Market St edge (strictly clear of cs1, vap0, tr2, st9, cr_d, cr_f)
  { x: -55.8, z: 50.4, w: 5.0, h: 6.8, d: 3.8, tint: 0xeae0d1, domes: 1, awnings: true, roofDetail: 'tank', archDoors: true },
  { x: -58.8, z: 59.4, w: 3.6, h: 6.4, d: 3.4, tint: 0xede0cf, domes: 1, awnings: true, roofDetail: 'chimney' },
  { x: -51.8, z: 46.2, w: 2.8, h: 7.6, d: 4.2, tint: 0xd8c4ad, domes: 1, roofDetail: 'chimney' },

  // =========================================================================
  // 6. SOUTH-WEST OUTER WALL & BLOCK INFILL (z = 70.6..87.8, x = -87.8..-50.4)
  // =========================================================================
  // Flush along West Wall wrapping around existing alley houses (-82,74) & (-81.8,86.5)
  { x: -84.4, z: 80.5, w: 6.8, h: 9.6, d: 5.4, tint: 0xe0ceb8, domes: 1, upperTier: true, tierHeight: 2.8, tierAlign: 'w', wallEdge: 'w', awnings: true, roofDetail: 'antenna', archDoors: true },
  // North rim along Freighter Row south sidewalk
  { x: -69.5, z: 71.5, w: 15.2, h: 6.8, d: 2.2, tint: 0xeae0d1, domes: 1, awnings: true, roofDetail: 'chimney', archDoors: true },
  // South rim above Rim Blvd
  { x: -69.6, z: 86.6, w: 16.0, h: 7.2, d: 2.4, tint: 0xede0cf, domes: 2, awnings: true, banner: true, roofDetail: 'solar', archDoors: true },
  // Along West Market St edge (clear of cr_h at -54.5, 77.2)
  { x: -58.4, z: 79.6, w: 4.8, h: 7.4, d: 5.2, tint: 0xf5ede2, domes: 1, upperTier: true, tierHeight: 2.2, awnings: true, roofDetail: 'mixed', archDoors: true },
  { x: -52.2, z: 72.8, w: 3.4, h: 7.2, d: 4.8, tint: 0xd8c4ad, domes: 1, roofDetail: 'tank' },
  { x: -52.2, z: 84.8, w: 3.4, h: 7.8, d: 4.8, tint: 0xe0ceb8, domes: 1, roofDetail: 'chimney' },

  // =========================================================================
  // 7. EAST OUTER WALL — NORTH-EAST QUARTER (flush against x = +89.8)
  // =========================================================================
  { x: 86.4, z: -2.0, w: 6.8, h: 9.8, d: 11.4, tint: 0xede0cf, domes: 2, upperTier: true, tierHeight: 2.8, tierAlign: 'e', wallEdge: 'e', awnings: true, roofDetail: 'mixed', archDoors: true },
  { x: 86.4, z: 9.4, w: 6.8, h: 8.8, d: 10.6, tint: 0xe0ceb8, domes: 1, upperTier: true, tierHeight: 2.4, tierAlign: 'e', wallEdge: 'e', roofDetail: 'tank', banner: true },
  { x: 86.4, z: 18.0, w: 6.8, h: 7.6, d: 6.0, tint: 0xeae0d1, domes: 1, wallEdge: 'e', roofDetail: 'solar' },
  { x: 86.4, z: 29.3, w: 6.8, h: 8.0, d: 2.4, tint: 0xd8c4ad, domes: 0, wallEdge: 'e', roofDetail: 'chimney' },

  // =========================================================================
  // 8. NE INTERIOR BLOCK INFILL (between Bay 94, East Starport Rd & Grand Bazaar)
  // =========================================================================
  // Tucked cleanly east of pipe rack pr1 (68.5,-8.5) & north of Bay 94
  { x: 78.6, z: -14.8, w: 3.0, h: 8.2, d: 4.6, tint: 0xf5ede2, domes: 1, roofDetail: 'chimney' },
  // Flanking East Starport Road north of crane cr0 (54,-7.5) & clear of cr_k & vap1
  { x: 51.6, z: -13.0, w: 2.2, h: 7.0, d: 1.6, tint: 0xeae0d1, domes: 0, roofDetail: 'tank' },
  { x: 64.6, z: -15.2, w: 5.0, h: 7.6, d: 4.4, tint: 0xe4d5c0, domes: 1, awnings: true, roofDetail: 'solar' },
  // Rowhouses south of Bay 94 along Grand Bazaar Ave north sidewalk
  { x: 57.8, z: 28.6, w: 7.2, h: 6.8, d: 3.6, tint: 0xe0ceb8, domes: 1, awnings: true, banner: true, roofDetail: 'tank', archDoors: true },
  { x: 73.6, z: 29.0, w: 10.6, h: 6.6, d: 2.8, tint: 0xede0cf, domes: 1, awnings: true, roofDetail: 'solar', archDoors: true },
  { x: 55.2, z: 24.4, w: 2.4, h: 7.4, d: 1.8, tint: 0xd8c4ad, domes: 0, roofDetail: 'chimney' },

  // =========================================================================
  // 9. MID-EAST OUTER WALL & BLOCK INFILL (z = 39.6..61.4, x = 50.4..89.8)
  //    Wrapping densely around the Dowager Queen Wreck (69, 47 r=6.6)
  // =========================================================================
  // Flush along East Wall (clearing bay95 ring at 72,66 r=12.8!)
  { x: 85.8, z: 45.2, w: 8.0, h: 10.0, d: 10.8, tint: 0xe0ceb8, domes: 2, upperTier: true, tierHeight: 3.0, tierAlign: 'e', wallEdge: 'e', awnings: true, roofDetail: 'antenna', archDoors: true },
  { x: 86.4, z: 54.6, w: 6.8, h: 8.6, d: 7.6, tint: 0xf5ede2, domes: 1, upperTier: true, tierHeight: 2.4, tierAlign: 'e', wallEdge: 'e', awnings: true, roofDetail: 'mixed', archDoors: true },
  { x: 88.2, z: 60.0, w: 3.2, h: 9.2, d: 2.8, tint: 0xd8c4ad, domes: 0, wallEdge: 'e', roofDetail: 'chimney' },
  // Flanking Grand Bazaar Ave south sidewalk (east of East Starport Rd & clear of pr2 + wreck)
  { x: 52.8, z: 41.2, w: 4.4, h: 7.2, d: 3.2, tint: 0xede0cf, domes: 1, awnings: true, banner: true, roofDetail: 'tank' },
  { x: 61.6, z: 40.6, w: 4.4, h: 6.8, d: 2.0, tint: 0xeae0d1, domes: 1, awnings: true, roofDetail: 'chimney' },
  { x: 78.8, z: 44.6, w: 5.4, h: 8.2, d: 9.6, tint: 0xe4d5c0, domes: 1, upperTier: true, tierHeight: 2.2, awnings: true, roofDetail: 'solar', archDoors: true },
  // East Starport Road edge (south of pr2, north of st10/dw1)
  { x: 52.6, z: 50.6, w: 4.0, h: 7.8, d: 6.4, tint: 0xeae0d1, domes: 1, upperTier: true, tierHeight: 2.0, awnings: true, roofDetail: 'chimney', archDoors: true },

  // =========================================================================
  // 10. SOUTH-EAST OUTER WALL & BLOCK INFILL (z = 70.6..87.8, x = 50.4..89.8)
  // =========================================================================
  // Flush along East Wall (clearing bay95 ring & existing alley house 83, 81.5 & fl4)
  { x: 87.2, z: 73.2, w: 5.2, h: 9.0, d: 5.0, tint: 0xd8c4ad, domes: 1, upperTier: true, tierHeight: 2.6, tierAlign: 'e', wallEdge: 'e', roofDetail: 'tank', banner: true },
  { x: 86.2, z: 86.6, w: 7.2, h: 8.4, d: 2.6, tint: 0xeae0d1, domes: 0, wallEdge: 'e', roofDetail: 'chimney' },
  // Along East Starport Road edge (clear of cr1, vap2, sk1, al11, cr_q)
  { x: 51.8, z: 81.6, w: 2.6, h: 7.8, d: 4.0, tint: 0xf5ede2, domes: 0, awnings: true, roofDetail: 'solar' },
  { x: 56.2, z: 87.0, w: 8.2, h: 6.6, d: 1.6, tint: 0xe0ceb8, domes: 0, roofDetail: 'chimney' },
  // Extra SE block edge house north of bh3 (63..76, 87..90) & south of cb4 (z=85.5)
  { x: 69.5, z: 86.1, w: 6.4, h: 7.0, d: 1.0, tint: 0xe4d5c0, domes: 0, roofDetail: 'tank' },

  // =========================================================================
  // 11. SOUTH OUTER WALL — FULL PERIMETER PACK (flush against z = 103.4)
  //     Fills EVERY corner & gap around existing cityBlocks[9..12]
  // =========================================================================
  // Far SW Corner (clearing tSW -89,104.5 r=4 & mast2 -80,96)
  { x: -82.0, z: 100.4, w: 5.4, h: 10.6, d: 6.0, tint: 0xd8c4ad, domes: 1, upperTier: true, tierHeight: 3.0, tierAlign: 's', wallEdge: 's', roofDetail: 'antenna', archDoors: true },
  { x: -86.2, z: 98.2, w: 3.2, h: 9.2, d: 3.6, tint: 0xe0ceb8, domes: 1, wallEdge: 'w', roofDetail: 'chimney' },
  // Gap between cityBlocks[9] (-79..-60) and West Market St (-50.1)
  { x: -55.1, z: 100.0, w: 9.2, h: 8.6, d: 6.8, tint: 0xeae0d1, domes: 1, upperTier: true, tierHeight: 2.4, tierAlign: 's', wallEdge: 's', awnings: true, roofDetail: 'tank', archDoors: true },
  // Between West Market St (-41.9) and cityBlocks[10] (-34.5) (clearing cs3 at -38, 97.6)
  { x: -38.2, z: 101.2, w: 6.8, h: 9.0, d: 4.4, tint: 0xe0ceb8, domes: 1, upperTier: true, tierHeight: 2.6, tierAlign: 'w', wallEdge: 's', banner: true, roofDetail: 'chimney' },
  // Between cityBlocks[10] (-14.5) and South Gate West (-5.6) (clearing gb2 at -8.8, 97.5)
  { x: -10.2, z: 101.4, w: 8.2, h: 9.4, d: 4.0, tint: 0xede0cf, domes: 1, upperTier: true, tierHeight: 2.6, tierAlign: 's', wallEdge: 's', awnings: true, roofDetail: 'solar', archDoors: true },
  // Between South Gate East (+5.6) and cityBlocks[11] (+14.5) (clearing gb3 at 8.8, 97.5)
  { x: 10.2, z: 101.4, w: 8.2, h: 9.2, d: 4.0, tint: 0xe4d5c0, domes: 1, upperTier: true, tierHeight: 2.4, tierAlign: 's', wallEdge: 's', awnings: true, roofDetail: 'tank', archDoors: true },
  // Between cityBlocks[11] (+34.5) and East Starport Rd (+41.9) (clearing cs4 at 38, 97.6)
  { x: 38.2, z: 101.2, w: 6.8, h: 8.8, d: 4.4, tint: 0xf5ede2, domes: 1, upperTier: true, tierHeight: 2.6, tierAlign: 'e', wallEdge: 's', banner: true, roofDetail: 'mixed' },
  // Between East Starport Rd (+50.1) and cityBlocks[12] (+60)
  { x: 55.1, z: 100.0, w: 9.2, h: 8.8, d: 6.8, tint: 0xe0ceb8, domes: 2, upperTier: true, tierHeight: 2.4, tierAlign: 's', wallEdge: 's', awnings: true, roofDetail: 'chimney', archDoors: true },
  // Far SE Corner (clearing tSE 91,104.5 r=4 & mast3 82,96)
  { x: 82.6, z: 100.4, w: 6.8, h: 10.8, d: 6.0, tint: 0xd8c4ad, domes: 2, upperTier: true, tierHeight: 3.2, tierAlign: 's', wallEdge: 's', roofDetail: 'antenna', archDoors: true },
  { x: 88.0, z: 98.2, w: 3.4, h: 9.4, d: 3.6, tint: 0xe0ceb8, domes: 1, wallEdge: 'e', roofDetail: 'chimney' },

  // =========================================================================
  // 12. INNER QUARTER INFILL (strictly clear of streets, spokes, decks & landmarks)
  // =========================================================================
  // East of Krayt's Luck Casino & West of East Starport Rd (clear of bay7 & sp0 35.5,8.2)
  { x: 36.2, z: 12.8, w: 9.2, h: 7.8, d: 4.8, tint: 0xede0cf, domes: 1, upperTier: true, tierHeight: 2.4, awnings: true, banner: true, roofDetail: 'mixed', archDoors: true },
  { x: 39.8, z: 7.6, w: 3.6, h: 8.6, d: 5.2, tint: 0xd8c4ad, domes: 1, roofDetail: 'antenna' },
  // Inner SW/SE corner shops strictly clear of diagonal spokes, st7/8, p4/5, al10/13
  { x: -22.2, z: 86.2, w: 3.8, h: 6.6, d: 2.8, tint: 0xede0cf, domes: 0, awnings: true, roofDetail: 'chimney' },
  { x: 22.2, z: 86.2, w: 3.8, h: 6.8, d: 2.8, tint: 0xe0ceb8, domes: 0, awnings: true, roofDetail: 'chimney' },
  // NW inner corner between West Market St & Grand Bazaar Ave
  { x: -35.8, z: 29.0, w: 7.2, h: 6.2, d: 2.4, tint: 0xf5ede2, domes: 1, awnings: true, roofDetail: 'chimney' },
  // NE inner corner behind eastDeckBlock
  { x: 39.8, z: 28.8, w: 3.2, h: 6.4, d: 2.6, tint: 0xede0cf, domes: 0, awnings: true, roofDetail: 'tank' },
  // Mid-East corner strictly east of Control Tower & SE of NE Starport Spoke
  { x: 39.4, z: 60.0, w: 3.4, h: 7.8, d: 3.0, tint: 0xd8c4ad, domes: 0, roofDetail: 'tank' },
  // Extra dense wall-hugging compound along West of East Starport Rd
  { x: 40.2, z: 2.6, w: 2.8, h: 8.8, d: 4.2, tint: 0xd8c4ad, domes: 0, roofDetail: 'antenna' },
  // Extra outer South-Wall buttress towers hugging far SE & SW corners
  { x: -64.4, z: 96.8, w: 4.0, h: 6.4, d: 1.2, tint: 0xe4d5c0, domes: 0, awnings: true, roofDetail: 'chimney' },
  { x: 64.4, z: 96.8, w: 4.0, h: 6.6, d: 1.2, tint: 0xede0cf, domes: 0, awnings: true, roofDetail: 'chimney' },
];

function edgeHas(edge: WallEdge | undefined, side: 'n' | 's' | 'e' | 'w'): boolean {
  if (!edge) return false;
  return edge.includes(side);
}

/**
 * Populates a dedicated batchable Group with densely packed, composite
 * Tatooine adobe buildings, towers, domes, awnings, and rooftop details
 * using a small shared material pool so staticBatcher collapses them into
 * minimal draw calls per 64m spatial cell.
 */
export function buildDenseMosEisleyBuildings(
  spaceportGroup: THREE.Group,
  tex: TextureLibrary,
  spaceBoxes: BoxCollider[]
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'mos_eisley_dense_wall_infill';
  spaceportGroup.add(group);

  // Shared material pool — keeps batched draw calls ultra-low even with 75+ buildings!
  const wallMats = new Map<number, THREE.MeshLambertMaterial>();
  const getWallMat = (hex: number): THREE.MeshLambertMaterial => {
    let m = wallMats.get(hex);
    if (!m) {
      m = new THREE.MeshLambertMaterial({
        map: tex.stoneWallArcade,
        color: hex,
        vertexColors: true,
      });
      wallMats.set(hex, m);
    }
    return m;
  };
  const trimMat = getWallMat(0xf6efe5);
  const darkArchMat = new THREE.MeshBasicMaterial({ color: 0x16100b });
  const metalMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: 0xb2bac2,
    specular: 0xcbd5e1,
    shininess: 36,
  });
  const solarMat = new THREE.MeshPhongMaterial({
    color: 0x22384f,
    specular: 0x94a3b8,
    shininess: 64,
  });
  const winMat = new THREE.MeshPhongMaterial({
    map: tex.stainedLatticeWindow,
    emissiveMap: tex.stainedLatticeEmissive,
    emissive: 0xffaa44,
    emissiveIntensity: 0.85,
    shininess: 46,
  });
  const awningMats = AWNING_PALETTE.map(
    (col) =>
      new THREE.MeshLambertMaterial({
        map: tex.tarpStriped,
        color: col,
        side: THREE.DoubleSide,
      })
  );
  const bannerMat = new THREE.MeshLambertMaterial({
    map: tex.tapestryBanner,
    side: THREE.DoubleSide,
  });

  // Reusable small detail geometries (cloned cleanly by staticBatcher when merging)
  const scupperGeo = new THREE.BoxGeometry(0.18, 0.14, 0.65);
  const tankGeo = new THREE.CylinderGeometry(0.46, 0.5, 1.35, 8);
  const chimneyGeo = new THREE.CylinderGeometry(0.28, 0.4, 1.65, 7);
  const solarGeo = new THREE.BoxGeometry(2.0, 0.12, 1.2);
  const mastGeo = new THREE.CylinderGeometry(0.06, 0.11, 3.6, 5);
  const dishGeo = new THREE.CylinderGeometry(0.75, 0.2, 0.24, 8);

  const addFacadeDetails = (
    b: DenseBuildingSpec,
    bGroup: THREE.Group,
    faceLen: number,
    faceDist: number,
    rotY: number,
    idx: number,
    awnMat: THREE.MeshLambertMaterial
  ) => {
    if (faceLen < 2.2) return;
    const fg = new THREE.Group();
    fg.rotation.y = rotY;
    bGroup.add(fg);

    const bayCount = Math.max(1, Math.floor((faceLen - 0.8) / 3.4));
    const spacing = (faceLen - 0.6) / bayCount;

    for (let i = 0; i < bayCount; i++) {
      const bx = -(faceLen - 0.6) * 0.5 + (i + 0.5) * spacing;
      const hash = (idx * 7 + i * 13 + Math.round(rotY * 3)) & 255;

      // Ground-level recessed doorway arch or shuttered window
      if (b.archDoors && i === Math.floor(bayCount * 0.5) && b.h >= 5.2 && spacing >= 2.0) {
        const doorW = Math.min(1.35, spacing * 0.55);
        const doorH = Math.min(2.45, b.h * 0.42);
        const doorRecess = new THREE.Mesh(new THREE.PlaneGeometry(doorW, doorH), darkArchMat);
        doorRecess.position.set(bx, doorH * 0.5 + 0.08, faceDist + 0.03);
        fg.add(doorRecess);

        const lintel = new THREE.Mesh(
          applyWorldBoxUVs(
            bakeVerticalAO(new THREE.BoxGeometry(doorW + 0.44, 0.34, 0.34), -0.17, 0.17, 0.72, 1.02),
            doorW + 0.44,
            0.34,
            0.34,
            TILE_METERS.STONE_WALL
          ),
          trimMat
        );
        lintel.position.set(bx, doorH + 0.25, faceDist + 0.14);
        fg.add(lintel);
      } else if (hash % 3 !== 0 && spacing >= 1.8) {
        const win = new THREE.Mesh(
          new THREE.PlaneGeometry(Math.min(1.15, spacing * 0.44), 1.45),
          winMat
        );
        win.position.set(bx, Math.min(2.35, b.h * 0.42), faceDist + 0.03);
        fg.add(win);
      }

      // Upper-story narrow Tatooine desert slit windows
      if (b.h >= 6.6 && hash % 2 === 0) {
        const slit = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 1.15), winMat);
        slit.position.set(bx, b.h - 1.9, faceDist + 0.03);
        fg.add(slit);
      }

      // Sloped striped sun awning over alternate ground bays
      if (b.awnings && (i + idx) % 2 === 0 && faceLen >= 3.6 && b.h >= 5.2) {
        const awW = Math.min(2.6, spacing * 0.82);
        const awD = 1.05;
        const awning = new THREE.Mesh(
          applyWorldPlaneUVs(new THREE.PlaneGeometry(awW, awD), awW, awD, TILE_METERS.CANOPY),
          awnMat
        );
        awning.position.set(bx, 3.15, faceDist + 0.56);
        awning.rotation.x = -0.98;
        fg.add(awning);
      }

      // Projecting Tatooine scupper rain-spouts near parapet rim
      if (b.h >= 5.8 && hash % 4 === 1) {
        const scup = new THREE.Mesh(scupperGeo, metalMat);
        scup.position.set(bx, b.h - 0.12, faceDist + 0.24);
        fg.add(scup);
      }
    }
  };

  DENSE_MOS_EISLEY_BUILDINGS.forEach((b, idx) => {
    const bGroup = new THREE.Group();
    bGroup.position.set(b.x, 0, b.z);
    group.add(bGroup);

    const tint = b.tint ?? ADOBE_PALETTE[idx % ADOBE_PALETTE.length];
    const wMat = getWallMat(tint);
    const awnMat = awningMats[idx % awningMats.length];

    // Main adobe block
    const body = new THREE.Mesh(
      applyWorldBoxUVs(
        bakeVerticalAO(new THREE.BoxGeometry(b.w, b.h, b.d), -b.h * 0.5, b.h * 0.5, 0.56, 1.04),
        b.w,
        b.h,
        b.d,
        TILE_METERS.STONE_WALL
      ),
      wMat
    );
    body.position.y = b.h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    bGroup.add(body);

    // Thick battered base foundation plinth
    const plinthH = 0.68;
    const plinth = new THREE.Mesh(
      applyWorldBoxUVs(
        bakeVerticalAO(
          new THREE.BoxGeometry(b.w + 0.36, plinthH, b.d + 0.36),
          -plinthH * 0.5,
          plinthH * 0.5,
          0.5,
          0.95
        ),
        b.w + 0.36,
        plinthH,
        b.d + 0.36,
        TILE_METERS.STONE_WALL
      ),
      trimMat
    );
    plinth.position.y = plinthH * 0.5;
    plinth.receiveShadow = true;
    bGroup.add(plinth);

    // Rounded adobe corner buttresses on larger compounds
    if (b.w >= 5.2 && b.d >= 4.0) {
      const bRadTop = 0.32;
      const bRadBot = 0.5;
      const buttGeo = applyWorldCylinderUVs(
        bakeVerticalAO(new THREE.CylinderGeometry(bRadTop, bRadBot, b.h, 7), -b.h * 0.5, b.h * 0.5, 0.55, 1.03),
        0.42,
        b.h,
        TILE_METERS.STONE_WALL
      );
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          // Skip buttresses sticking into outer city wall face
          if ((sx < 0 && edgeHas(b.wallEdge, 'w')) || (sx > 0 && edgeHas(b.wallEdge, 'e'))) continue;
          if ((sz < 0 && edgeHas(b.wallEdge, 'n')) || (sz > 0 && edgeHas(b.wallEdge, 's'))) continue;
          const but = new THREE.Mesh(buttGeo, trimMat);
          but.position.set(sx * (b.w * 0.5 - 0.08), b.h * 0.5, sz * (b.d * 0.5 - 0.08));
          but.castShadow = true;
          bGroup.add(but);
        }
      }
    }

    // Stepped rooftop parapet rim
    const rimH = 0.46;
    const parapet = new THREE.Mesh(
      applyWorldBoxUVs(
        bakeVerticalAO(
          new THREE.BoxGeometry(b.w + 0.24, rimH, b.d + 0.24),
          -rimH * 0.5,
          rimH * 0.5,
          0.76,
          1.05
        ),
        b.w + 0.24,
        rimH,
        b.d + 0.24,
        TILE_METERS.STONE_WALL
      ),
      trimMat
    );
    parapet.position.y = b.h + rimH * 0.5;
    parapet.castShadow = true;
    bGroup.add(parapet);

    // Optional stepped upper adobe tier (creates rich Tatooine multi-story skyline!)
    let roofY = b.h + rimH;
    let domeAnchorX = 0;
    let domeAnchorZ = 0;
    let tierW = b.w;
    let tierD = b.d;
    if (b.upperTier && b.w >= 3.2 && b.d >= 3.2) {
      const th = b.tierHeight ?? 2.4;
      tierW = b.w * 0.58;
      tierD = b.d * 0.62;
      const align = b.tierAlign ?? 'c';
      if (align === 'n') domeAnchorZ = -(b.d - tierD) * 0.36;
      else if (align === 's') domeAnchorZ = (b.d - tierD) * 0.36;
      else if (align === 'w') domeAnchorX = -(b.w - tierW) * 0.36;
      else if (align === 'e') domeAnchorX = (b.w - tierW) * 0.36;

      const tier = new THREE.Mesh(
        applyWorldBoxUVs(
          bakeVerticalAO(new THREE.BoxGeometry(tierW, th, tierD), -th * 0.5, th * 0.5, 0.66, 1.05),
          tierW,
          th,
          tierD,
          TILE_METERS.STONE_WALL
        ),
        getWallMat(ADOBE_PALETTE[(idx + 2) % ADOBE_PALETTE.length])
      );
      tier.position.set(domeAnchorX, roofY + th * 0.5, domeAnchorZ);
      tier.castShadow = true;
      tier.receiveShadow = true;
      bGroup.add(tier);

      const tierRim = new THREE.Mesh(
        applyWorldBoxUVs(
          new THREE.BoxGeometry(tierW + 0.18, 0.28, tierD + 0.18),
          tierW + 0.18,
          0.28,
          tierD + 0.18,
          TILE_METERS.STONE_WALL
        ),
        trimMat
      );
      tierRim.position.set(domeAnchorX, roofY + th + 0.14, domeAnchorZ);
      bGroup.add(tierRim);

      roofY += th + 0.28;
    }

    // Bulbous Mos Eisley mud-plaster domes
    const domeCount = b.domes ?? 0;
    for (let i = 0; i < domeCount; i++) {
      const spanAxisX = tierW >= tierD;
      const spanLen = spanAxisX ? tierW : tierD;
      const minDim = Math.min(tierW, tierD);
      const r = Math.min(2.6, Math.max(0.85, minDim * (domeCount === 1 ? 0.36 : 0.28)));
      const offset = domeCount === 1 ? 0 : (i === 0 ? -spanLen * 0.24 : spanLen * 0.24);
      const dx = domeAnchorX + (spanAxisX ? offset : 0);
      const dz = domeAnchorZ + (spanAxisX ? 0 : offset);

      const collar = new THREE.Mesh(
        applyWorldCylinderUVs(
          new THREE.CylinderGeometry(r * 1.03, r * 1.08, 0.32, 11),
          r * 1.05,
          0.32,
          TILE_METERS.STONE_WALL
        ),
        trimMat
      );
      collar.position.set(dx, roofY + 0.14, dz);
      bGroup.add(collar);

      const dome = new THREE.Mesh(
        applyTriplanarWorldUVs(
          bakeVerticalAO(new THREE.SphereGeometry(r, 11, 8, 0, Math.PI * 2, 0, Math.PI * 0.54), 0, r, 0.78, 1.06),
          TILE_METERS.STONE_WALL
        ),
        wMat
      );
      dome.scale.set(1, 0.82, 1);
      dome.position.set(dx, roofY + 0.24, dz);
      dome.castShadow = true;
      bGroup.add(dome);
    }

    // Rooftop utility details (tanks, chimneys, solar fins, comms antennae)
    const detail = b.roofDetail ?? 'mixed';
    const dBaseY = b.h + rimH;
    const cornerX = b.w * 0.32 * (idx % 2 === 0 ? 1 : -1);
    const cornerZ = b.d * 0.26 * (idx % 3 === 0 ? -1 : 1);
    if (detail === 'tank' || (detail === 'mixed' && idx % 2 === 0)) {
      const tank = new THREE.Mesh(tankGeo, metalMat);
      tank.position.set(cornerX, dBaseY + 0.68, cornerZ);
      bGroup.add(tank);
    }
    if (detail === 'chimney' || detail === 'mixed') {
      const chim = new THREE.Mesh(chimneyGeo, trimMat);
      chim.position.set(-cornerX * 0.75, dBaseY + 0.78, -cornerZ * 0.7);
      bGroup.add(chim);
    }
    if (detail === 'solar' && b.w >= 3.8 && b.d >= 3.4) {
      const panel = new THREE.Mesh(solarGeo, solarMat);
      panel.position.set(-cornerX * 0.5, dBaseY + 0.42, cornerZ * 0.5);
      panel.rotation.set(0.42, (idx % 4) * 0.7, 0);
      bGroup.add(panel);
    }
    if (detail === 'antenna') {
      const mast = new THREE.Mesh(mastGeo, metalMat);
      mast.position.set(domeAnchorX + tierW * 0.28, roofY + 1.8, domeAnchorZ - tierD * 0.2);
      bGroup.add(mast);
      const dish = new THREE.Mesh(dishGeo, metalMat);
      dish.position.set(domeAnchorX - tierW * 0.22, roofY + 0.38, domeAnchorZ + tierD * 0.2);
      dish.rotation.set(0.58, idx * 1.1, 0);
      bGroup.add(dish);
    }

    // Facade windows, doors, scuppers & sloped striped awnings (skipping sides flush against city wall!)
    if (!edgeHas(b.wallEdge, 's')) {
      addFacadeDetails(b, bGroup, b.w, b.d * 0.5, 0, idx, awnMat);
    }
    if (!edgeHas(b.wallEdge, 'n')) {
      addFacadeDetails(b, bGroup, b.w, b.d * 0.5, Math.PI, idx + 1, awnMat);
    }
    if (!edgeHas(b.wallEdge, 'e')) {
      addFacadeDetails(b, bGroup, b.d, b.w * 0.5, Math.PI * 0.5, idx + 2, awnMat);
    }
    if (!edgeHas(b.wallEdge, 'w')) {
      addFacadeDetails(b, bGroup, b.d, b.w * 0.5, -Math.PI * 0.5, idx + 3, awnMat);
    }

    // Optional hanging tapestry banner on a visible face
    if (b.banner) {
      const banFaceZ = !edgeHas(b.wallEdge, 's') ? b.d * 0.5 + 0.22 : -(b.d * 0.5 + 0.22);
      const ban = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 2.2), bannerMat);
      ban.position.set(-b.w * 0.26, Math.min(4.6, b.h * 0.6), banFaceZ);
      if (banFaceZ < 0) ban.rotation.y = Math.PI;
      bGroup.add(ban);
    }

    // Exact tight bounding-box collision matching the main adobe footprint
    spaceBoxes.push({
      minX: b.x - b.w * 0.5,
      maxX: b.x + b.w * 0.5,
      minZ: b.z - b.d * 0.5,
      maxZ: b.z + b.d * 0.5,
    });
  });

  return group;
}
