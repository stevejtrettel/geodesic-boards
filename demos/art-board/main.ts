/**
 * art-board — a geodesic board as a carved wooden object, path traced.
 *
 * The surface is the top of a solid wooden slab (flat bottom, straight sides);
 * a family of geodesics is cut into it — as inlaid metal strips, as carved
 * grooves, or as half-sunk cords. Wood is a procedural ring texture mapped by
 * each point's distance from a "log axis" running along the board under it, so
 * a curved top cuts through the rings the way a real carving does (arches on
 * the slopes, end grain on the ends).
 *
 * Surfaces, geodesic integration and the two seeding schemes are the repo's own:
 *   GraphGeometry (src/code/diffgeo) — the surface z = f(x, y) and its geodesic ODE;
 *   GeodesicStripes (src/code/geodesics) — a parallel family shot from one edge,
 *     its start directions parallel-transported along the edge;
 *   GeodesicSpray — a fan of geodesics from one point.
 * Only their seeding is borrowed from the two families (their own constructors
 * would also build preview tube meshes, which this page does not want).
 * Presets are the boards in demos/set and demos/momath-display.
 *
 * Page shell from the shared art kit (math-art-kit).
 */
import * as THREE from 'three'

import { createArtPage } from 'math-art-kit/art3d'
import { sanitize } from 'math-art-kit/clip'
import { type LCH, colorControls, oklchHex } from 'math-art-kit/color'
import { chips, foldLast } from 'math-art-kit/render-panel'

import GraphGeometry from '@/code/diffgeo/GraphGeometry.js'
import GeodesicSpray from '@/code/geodesics/GeodesicSpray.js'
import GeodesicStripes from '@/code/geodesics/GeodesicStripes.js'
import NumericalTubeGeometry from '@/code/geometries/NumericalTubeGeometry.js'

// ── the repo's surfaces, typed at the boundary ──────────────────────────────
interface TV {
  pos: THREE.Vector2
  vel: THREE.Vector2
}
interface Surface {
  domain: [[number, number], [number, number]]
  f(x: number, y: number): number
  surfaceNormal(x: number, y: number): THREE.Vector3
  integrateGeodesic(tv: TV, steps?: number): number[][]
}
type SurfaceCtor = new (eqn: string, domain: [[number, number], [number, number]], params: Record<string, number>) => Surface
const Graph = GraphGeometry as unknown as SurfaceCtor

/** What GeodesicArray's seeding methods read and write on `this`. */
interface FamilyHost {
  surface: Surface
  N: number
  properties: { pos: number | THREE.Vector2; angle: number; spread: number; radius: number }
  ini: TV[]
}
interface Seeder {
  _initialize(this: FamilyHost): void
  setIni(this: FamilyHost): void
}
const STRIPES = GeodesicStripes.prototype as unknown as Seeder
const SPRAY = GeodesicSpray.prototype as unknown as Seeder
const Tube = NumericalTubeGeometry as unknown as new (pts: number[][], radius: number, closed: boolean, tubular: number, radial: number) => THREE.BufferGeometry

/** Every board in the repo uses this footprint. */
const DOMAIN: [[number, number], [number, number]] = [[-3.125, 3.125], [-6.125, 6.125]]
const [[X0, X1], [Y0, Y1]] = DOMAIN
const EDGE = X1 - X0

// ── presets: the repo's boards ──────────────────────────────────────────────
interface ParamSlider {
  key: string
  label: string
  min: number
  max: number
  step: number
}
interface Preset {
  label: string
  eqn: string
  params: Record<string, number>
  sliders: ParamSlider[]
  /** GeodesicStripes settings from the repo's board: count, pos, angle (rad), spread. */
  stripes: { count: number; where: number; angle: number; spread: number }
}
const BUMP = `a*exp(-b*((x-c)*(x-c) + y*y)) - a/2`
const bumpSliders = (lo: number, hi: number, heightLabel: string): ParamSlider[] => [
  { key: 'a', label: heightLabel, min: lo, max: hi, step: 0.01 },
  { key: 'b', label: 'Tightness', min: 0.05, max: 2, step: 0.01 },
  { key: 'c', label: 'Shift sideways', min: -2.5, max: 2.5, step: 0.01 },
]
const PRESETS: Record<string, Preset> = {
  hollow: {
    label: 'Hollow',
    eqn: BUMP,
    params: { a: -1.4, b: 0.5, c: 0 },
    sliders: bumpSliders(-2.5, 0, 'Depth of the hollow'),
    stripes: { count: 12, where: 0.5, angle: 0, spread: 1 },
  },
  sideHollow: {
    label: 'Off-centre hollow',
    eqn: BUMP,
    params: { a: -1.4, b: 0.5, c: -2 },
    sliders: bumpSliders(-2.5, 0, 'Depth of the hollow'),
    stripes: { count: 18, where: 0.555, angle: 0, spread: 0.6 },
  },
  tallBump: {
    label: 'Tall bump',
    eqn: BUMP,
    params: { a: 2.5, b: 1.51, c: 0 },
    sliders: bumpSliders(0, 3, 'Height of the bump'),
    stripes: { count: 8, where: 0.67, angle: 0, spread: 0.22 },
  },
  twoBumps: {
    label: 'Bump and hollow',
    eqn: `a*exp(-b*((x-c)*(x-c) + y*y)) - a*exp(-b*((x+c)*(x+c) + y*y))`,
    params: { a: 1.2, b: 1, c: 1 },
    sliders: [
      { key: 'a', label: 'Height', min: 0, max: 2.5, step: 0.01 },
      { key: 'b', label: 'Tightness', min: 0.05, max: 2, step: 0.01 },
      { key: 'c', label: 'Separation', min: 0, max: 2.5, step: 0.01 },
    ],
    stripes: { count: 9, where: 0.5, angle: 0, spread: 0.66 },
  },
  eggCarton: {
    label: 'Egg carton',
    eqn: `a*(sin(b*pi*x/3) + sin(b*pi*y/3))`,
    params: { a: 0.375, b: 2.5 },
    sliders: [
      { key: 'a', label: 'Height', min: 0, max: 1, step: 0.005 },
      { key: 'b', label: 'Frequency', min: 0.5, max: 4, step: 0.01 },
    ],
    stripes: { count: 12, where: 0.46, angle: -0.26, spread: 0.75 },
  },
  waves: {
    label: 'Waves',
    eqn: `a*sin(b*(x+y))`,
    params: { a: 0.5, b: 1.3 },
    sliders: [
      { key: 'a', label: 'Height', min: 0, max: 1.2, step: 0.005 },
      { key: 'b', label: 'Frequency', min: 0.2, max: 2.5, step: 0.01 },
    ],
    stripes: { count: 10, where: 0.52, angle: -0.05, spread: 0.86 },
  },
}
type PresetKey = keyof typeof PRESETS
type Family = 'edge' | 'point'
type Style = 'inlay' | 'groove' | 'cord'

const state = {
  preset: 'hollow' as PresetKey,
  params: { ...PRESETS.hollow!.params } as Record<string, number>,
  family: 'edge' as Family,
  count: 12,
  /** Edge family: distance between neighbouring start points along the edge (board units). */
  spacing: EDGE / 12,
  /** Edge family: centre of the family along the starting edge, 0–1. */
  where: 0.5,
  /** Degrees; 0 = straight along the board, for both families. */
  direction: 0,
  /** Point family: degrees between neighbouring geodesics, and the start point (fractions across / along). */
  fanStep: 14,
  across: 0.5,
  along: 0.12,
  style: 'inlay' as Style,
  width: 0.11,
  depth: 0.09,
  thickness: 0.7,
  /** Cords: how far the tube's centre sits below the surface, as a fraction of its radius. */
  sink: 0.35,
  /** Grid cells per board unit. */
  detail: 44,
  wood: [0.43, 0.065, 52] as LCH,
  grainContrast: 0.55,
  /** Growth rings per board unit. */
  grain: 4,
  /** The log's axis: sideways offset and depth below the board's bottom. */
  pithSide: 1.4,
  pithDepth: 2.5,
  finish: { roughness: 0.5, clearcoat: 0.25, clearcoatRoughness: 0.25 },
  inlay: [0.8, 0.12, 84] as LCH,
  inlayMetal: 1,
  inlayRoughness: 0.22,
}

const page = createArtPage({
  title: 'Geodesic board',
  fileName: () => `geodesic-board-${state.preset}-${state.family}-${state.count}`,
})
/** Built in the repo's coordinates (z up, board long along y) and stood up: y → world x, z → world y. */
const content = new THREE.Group()
content.rotation.set(-Math.PI / 2, 0, -Math.PI / 2)
content.scale.setScalar(1 / 6)
page.stage.add(content)

const woodMat = new THREE.MeshPhysicalMaterial()
const inlayMat = new THREE.MeshPhysicalMaterial()

// ── wood ────────────────────────────────────────────────────────────────────
/** Texture tile size: full for tracing, half while adjusting. */
const texSize = () => (page.quality() === 'final' ? 1024 : 512)
const RINGS = 12 // growth rings across one tile of the texture

function mulberry(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const rgb = (c: LCH): [number, number, number] => {
  const h = oklchHex(c)
  return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
}
const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/**
 * Seamless wood tile. u (columns) = distance from the log's axis: RINGS growth
 * rings of varied width, light earlywood darkening into latewood with a sharp
 * edge to the next ring. v (rows) = along the grain: the rings wander a little,
 * and fine pore streaks run lengthwise.
 */
function woodTexture(): THREE.CanvasTexture {
  const TEX = texSize()
  const px = TEX / 1024
  const rand = mulberry(11)
  const widths = Array.from({ length: RINGS }, () => 0.55 + 0.9 * rand())
  const total = widths.reduce((a, b) => a + b, 0)
  const late = new Float32Array(TEX) // latewood weight per column
  let edge = 0
  for (let k = 0; k < RINGS; k++) {
    const w = (widths[k]! / total) * TEX
    const tone = 0.75 + 0.4 * rand()
    for (let x = Math.floor(edge); x < Math.min(TEX, Math.floor(edge + w)); x++) {
      const p = (x - edge) / w
      late[x] = tone * Math.pow(smooth(0.42, 0.97, p), 1.4)
    }
    edge += w
  }
  // pore streaks: periodic smoothed noise across, broken up along the grain
  const raw = Array.from({ length: TEX }, () => rand())
  const streak = new Float32Array(TEX)
  const phase = new Float32Array(TEX)
  for (let x = 0; x < TEX; x++) {
    let s = 0
    for (let d = -2; d <= 2; d++) s += raw[(x + d + TEX) % TEX]!
    streak[x] = Math.max(0, s / 5 - 0.45) * 2.2
    phase[x] = rand() * Math.PI * 2
  }
  const wob = [rand() * 6.3, rand() * 6.3, rand() * 6.3]
  const wobble = new Float32Array(TEX)
  for (let y = 0; y < TEX; y++) {
    const v = (2 * Math.PI * y) / TEX
    wobble[y] = px * (22 * Math.sin(2 * v + wob[0]!) + 9 * Math.sin(5 * v + wob[1]!) + 3 * Math.sin(13 * v + wob[2]!))
  }

  const k = state.grainContrast
  const [L, C, H] = state.wood
  const early = rgb(state.wood)
  const lateC = rgb([Math.max(0, L - 0.2 * k), C + 0.03 * k, H - 8])
  const c = document.createElement('canvas')
  c.width = c.height = TEX
  const ctx = c.getContext('2d')!
  const img = ctx.createImageData(TEX, TEX)
  const d = img.data
  for (let y = 0; y < TEX; y++) {
    const v = (2 * Math.PI * y) / TEX
    for (let x = 0; x < TEX; x++) {
      let u = x + wobble[y]!
      u = ((u % TEX) + TEX) % TEX
      const i0 = Math.floor(u), f = u - i0, i1 = (i0 + 1) % TEX
      const lw = late[i0]! * (1 - f) + late[i1]! * f
      const pore = streak[i0]! * (0.5 + 0.5 * Math.sin(3 * v + phase[i0]!))
      const shade = (1 - 0.1 * k * pore) * (1 + 0.035 * Math.sin((2 * Math.PI * u) / TEX * 3 + v))
      const o = 4 * (y * TEX + x)
      for (let ch = 0; ch < 3; ch++) d[o + ch] = Math.max(0, Math.min(255, (early[ch]! * (1 - lw) + lateC[ch]! * lw) * shade))
      d[o + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.anisotropy = 8
  return tex
}

/** Texture coordinates of a point of the solid: rings round an axis along y, under the board. */
let pithZ = 0
function woodUV(x: number, y: number, z: number, out: number[]): void {
  const px = x - (state.pithSide + 0.06 * y)
  const pz = z - pithZ
  const r = Math.hypot(px, pz)
  out.push((r * state.grain) / RINGS, (y * state.grain) / (RINGS * 3))
}

function restyle(): void {
  woodMat.roughness = state.finish.roughness
  woodMat.clearcoat = state.finish.clearcoat
  woodMat.clearcoatRoughness = state.finish.clearcoatRoughness
  woodMat.needsUpdate = true
  inlayMat.color.set(oklchHex(state.inlay))
  inlayMat.metalness = state.inlayMetal
  inlayMat.roughness = state.inlayRoughness
  inlayMat.needsUpdate = true
  page.changed()
}
function retexture(): void {
  woodMat.map?.dispose()
  woodMat.map = woodTexture()
  restyle()
}

// ── geodesics, from the repo ────────────────────────────────────────────────
let cached: { key: string; surf: Surface; stripes: FamilyHost } | null = null
function surface(): { surf: Surface; stripes: FamilyHost } {
  const p = PRESETS[state.preset]!
  const key = p.eqn + JSON.stringify(state.params)
  if (cached?.key !== key) {
    const surf = new Graph(p.eqn, DOMAIN, { ...state.params })
    const stripes: FamilyHost = { surface: surf, N: 1, properties: { pos: 0.5, angle: 0, spread: 1, radius: 0 }, ini: [] }
    STRIPES._initialize.call(stripes) // parallel transport along the starting edge, once per surface
    cached = { key, surf, stripes }
  }
  return cached
}

const outside = (x: number, y: number) => x < X0 || x > X1 || y < Y0 || y > Y1

function geodesics(surf: Surface, stripes: FamilyHost): number[][][] {
  const N = Math.round(state.count)
  let host: FamilyHost
  if (state.family === 'edge') {
    const spread = Math.min(1, (state.spacing * N) / EDGE)
    const pos = Math.min(1 - spread / 2, Math.max(spread / 2, state.where))
    host = stripes
    host.N = N
    host.properties = { pos, angle: (state.direction * Math.PI) / 180, spread, radius: 0 }
    host.ini = []
    STRIPES.setIni.call(host)
  } else {
    const fan = (state.fanStep * N * Math.PI) / 180
    const at = new THREE.Vector2(X0 + state.across * (X1 - X0), Y0 + state.along * (Y1 - Y0))
    // GeodesicSpray fans from angle - spread/2; centre the fan on the chosen direction
    const angle = Math.PI / 2 + (state.direction * Math.PI) / 180 + fan / (2 * N)
    host = { surface: surf, N, properties: { pos: at, angle, spread: fan, radius: 0 }, ini: [] }
    SPRAY.setIni.call(host)
  }
  const lines: number[][][] = []
  for (const tv of host.ini) {
    if (!tv || outside(tv.pos.x, tv.pos.y)) continue
    const pts = surf.integrateGeodesic(tv, 2000)
    if (pts.length < 3) continue
    extendToEdge(surf, pts)
    // draft: same paths, every third sample (the ends kept)
    lines.push(page.quality() === 'final' ? pts : pts.filter((_, k) => k % 3 === 0 || k === pts.length - 1))
  }
  return lines
}

/** The integrator stops at the last step inside the board: carry the line on to the edge. */
function extendToEdge(surf: Surface, pts: number[][]): void {
  const n = pts.length
  const [ax, ay] = pts[n - 2]!, [bx, by] = pts[n - 1]!
  const dx = bx! - ax!, dy = by! - ay!
  let s = Infinity
  if (dx > 0) s = Math.min(s, (X1 - bx!) / dx)
  if (dx < 0) s = Math.min(s, (X0 - bx!) / dx)
  if (dy > 0) s = Math.min(s, (Y1 - by!) / dy)
  if (dy < 0) s = Math.min(s, (Y0 - by!) / dy)
  if (!(s > 1e-6 && s < 3)) return
  const x = Math.min(X1, Math.max(X0, bx! + s * dx)), y = Math.min(Y1, Math.max(Y0, by! + s * dy))
  pts.push([x, y, surf.f(x, y)])
}

// ── the solid ───────────────────────────────────────────────────────────────
function geometry(pos: number[], nor: number[], uv: number[], index: number[], outward?: THREE.Vector3): THREE.BufferGeometry {
  if (outward && index.length >= 3) {
    // wind the faces to face `outward`
    const p = (k: number) => new THREE.Vector3(pos[3 * k]!, pos[3 * k + 1]!, pos[3 * k + 2]!)
    let flip = 0
    for (let t = 0; t < index.length; t += 3) {
      const a = p(index[t]!), b = p(index[t + 1]!), c = p(index[t + 2]!)
      const n = b.sub(a).cross(c.sub(a))
      if (n.lengthSq() > 1e-16) {
        flip = n.dot(outward) < 0 ? 1 : 0
        break
      }
    }
    if (flip) for (let t = 0; t < index.length; t += 3) [index[t + 1], index[t + 2]] = [index[t + 2]!, index[t + 1]!]
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  if (nor.length) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  if (!nor.length) g.computeVertexNormals()
  return sanitize(g)
}

/** Quad grid of (rows+1) × (cols+1) vertices, row-major. */
function gridIndex(rows: number, cols: number, out: number[], base = 0): void {
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const a = base + j * (cols + 1) + i, b = a + 1, c = a + cols + 1, d = c + 1
      out.push(a, b, d, a, d, c)
    }
}

function segDist(px: number, py: number, pz: number, a: number[], b: number[]): number {
  const ux = b[0]! - a[0]!, uy = b[1]! - a[1]!, uz = b[2]! - a[2]!
  const wx = px - a[0]!, wy = py - a[1]!, wz = pz - a[2]!
  const L = ux * ux + uy * uy + uz * uz
  const t = L > 0 ? Math.max(0, Math.min(1, (wx * ux + wy * uy + wz * uz) / L)) : 0
  return Math.hypot(wx - t * ux, wy - t * uy, wz - t * uz)
}

let status = { set: (_: string) => {} }

function rebuild(): void {
  const { surf, stripes } = surface()
  const lines = geodesics(surf, stripes)

  for (const o of [...content.children]) {
    ;(o as THREE.Mesh).geometry?.dispose()
    content.remove(o)
  }

  // heights on a grid
  const final = page.quality() === 'final'
  const cell = 1 / (final ? state.detail : Math.max(12, Math.round(state.detail * 0.4)))
  const nx = Math.ceil((X1 - X0) / cell), ny = Math.ceil((Y1 - Y0) / cell)
  const hx = (X1 - X0) / nx, hy = (Y1 - Y0) / ny
  const H = new Float64Array((nx + 1) * (ny + 1))
  let minH = Infinity
  for (let j = 0; j <= ny; j++)
    for (let i = 0; i <= nx; i++) {
      const z = surf.f(X0 + i * hx, Y0 + j * hy)
      H[j * (nx + 1) + i] = Number.isFinite(z) ? z : 0
      minH = Math.min(minH, H[j * (nx + 1) + i]!)
    }

  // distance (in space) from each grid point to the nearest geodesic, within one groove radius
  const R = state.width / 2
  const dist = new Float64Array(H.length).fill(Infinity)
  if (state.style !== 'cord') {
    for (const pts of lines)
      for (let s = 0; s + 1 < pts.length; s++) {
        const a = pts[s]!, b = pts[s + 1]!
        const i0 = Math.max(0, Math.floor((Math.min(a[0]!, b[0]!) - R - X0) / hx)), i1 = Math.min(nx, Math.ceil((Math.max(a[0]!, b[0]!) + R - X0) / hx))
        const j0 = Math.max(0, Math.floor((Math.min(a[1]!, b[1]!) - R - Y0) / hy)), j1 = Math.min(ny, Math.ceil((Math.max(a[1]!, b[1]!) + R - Y0) / hy))
        for (let j = j0; j <= j1; j++)
          for (let i = i0; i <= i1; i++) {
            const k = j * (nx + 1) + i
            const d = segDist(X0 + i * hx, Y0 + j * hy, H[k]!, a, b)
            if (d < dist[k]!) dist[k] = d
          }
      }
  }
  // carve: a rounded gouge, or a shallow seat under an inlay (kept inside the strip's edges)
  const carve = (d: number): number => {
    if (!(d < R)) return 0
    if (state.style === 'groove') return state.depth * 0.5 * (1 + Math.cos((Math.PI * d) / R))
    return 0.02 * Math.max(0, Math.min(1, (R - 1.5 * cell - d) / cell))
  }
  const Z = new Float64Array(H.length)
  for (let k = 0; k < H.length; k++) Z[k] = H[k]! - carve(dist[k]!)

  const bottom = minH - Math.max(state.thickness, (state.style === 'groove' ? state.depth : 0.02) + 0.05)
  pithZ = bottom - state.pithDepth

  // top
  {
    const pos: number[] = [], uv: number[] = [], index: number[] = []
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++) {
        const x = X0 + i * hx, y = Y0 + j * hy, z = Z[j * (nx + 1) + i]!
        pos.push(x, y, z)
        woodUV(x, y, z, uv)
      }
    gridIndex(ny, nx, index)
    addMesh(geometry(pos, [], uv, index), woodMat)
  }
  // sides: four walls following the carved top edge down to the flat bottom
  const ROWS = final ? 16 : 6
  const wall = (n: number, at: (s: number) => [number, number, number], out: THREE.Vector3) => {
    const pos: number[] = [], nor: number[] = [], uv: number[] = [], index: number[] = []
    for (let r = 0; r <= ROWS; r++)
      for (let s = 0; s <= n; s++) {
        const [x, y, top] = at(s)
        const z = top + ((bottom - top) * r) / ROWS
        pos.push(x, y, z)
        nor.push(out.x, out.y, out.z)
        woodUV(x, y, z, uv)
      }
    gridIndex(ROWS, n, index)
    addMesh(geometry(pos, nor, uv, index, out), woodMat)
  }
  wall(nx, (i) => [X0 + i * hx, Y0, Z[i]!], new THREE.Vector3(0, -1, 0))
  wall(nx, (i) => [X0 + i * hx, Y1, Z[ny * (nx + 1) + i]!], new THREE.Vector3(0, 1, 0))
  wall(ny, (j) => [X0, Y0 + j * hy, Z[j * (nx + 1)]!], new THREE.Vector3(-1, 0, 0))
  wall(ny, (j) => [X1, Y0 + j * hy, Z[j * (nx + 1) + nx]!], new THREE.Vector3(1, 0, 0))
  // flat bottom
  {
    const bx = 16, by = 32
    const pos: number[] = [], nor: number[] = [], uv: number[] = [], index: number[] = []
    for (let j = 0; j <= by; j++)
      for (let i = 0; i <= bx; i++) {
        const x = X0 + ((X1 - X0) * i) / bx, y = Y0 + ((Y1 - Y0) * j) / by
        pos.push(x, y, bottom)
        nor.push(0, 0, -1)
        woodUV(x, y, bottom, uv)
      }
    gridIndex(by, bx, index)
    addMesh(geometry(pos, nor, uv, index, new THREE.Vector3(0, 0, -1)), woodMat)
  }

  if (state.style === 'inlay') addMesh(inlays(surf, lines, R), inlayMat)
  if (state.style === 'cord') cords(surf, lines, R)

  status.set(`${lines.length} geodesic${lines.length === 1 ? '' : 's'}`)
  page.changed()
  if (finished) page.groundToFloor()
}

function addMesh(g: THREE.BufferGeometry, m: THREE.Material): void {
  const mesh = new THREE.Mesh(g, m)
  mesh.castShadow = mesh.receiveShadow = true
  content.add(mesh)
}

const clampX = (x: number) => Math.min(X1, Math.max(X0, x))
const clampY = (y: number) => Math.min(Y1, Math.max(Y0, y))

/** Each geodesic as a strip of the given half-width lying in the surface, a hair proud of it. */
function inlays(surf: Surface, lines: number[][][], R: number): THREE.BufferGeometry {
  const LIFT = 0.004
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], index: number[] = []
  const T = new THREE.Vector3(), B = new THREE.Vector3()
  for (const pts of lines) {
    const base = pos.length / 3
    const n = pts.length
    for (let k = 0; k < n; k++) {
      const p = pts[k]!, a = pts[Math.max(0, k - 1)]!, b = pts[Math.min(n - 1, k + 1)]!
      const N = surf.surfaceNormal(p[0]!, p[1]!)
      T.set(b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!).normalize()
      B.crossVectors(N, T).normalize()
      for (let s = -1; s <= 1; s++) {
        const x = clampX(p[0]! + s * R * B.x), y = clampY(p[1]! + s * R * B.y)
        const m = surf.surfaceNormal(x, y)
        pos.push(x + LIFT * m.x, y + LIFT * m.y, surf.f(x, y) + LIFT * m.z)
        nor.push(m.x, m.y, m.z)
        uv.push((s + 1) / 2, k / (n - 1))
      }
    }
    gridIndex(n - 1, 2, index, base)
  }
  return geometry(pos, nor, uv, index, new THREE.Vector3(0, 0, 1))
}

/** Each geodesic as a tube (the repo's NumericalTubeGeometry), sunk part-way into the wood, ends capped. */
function cords(surf: Surface, lines: number[][][], R: number): void {
  const caps: THREE.BufferGeometry[] = []
  for (const pts of lines) {
    const sunk = pts.map(([x, y, z]) => {
      const m = surf.surfaceNormal(x!, y!)
      return [x! - state.sink * R * m.x, y! - state.sink * R * m.y, z! - state.sink * R * m.z]
    })
    addMesh(sanitize(new Tube(sunk, R, false, Math.max(64, sunk.length), page.quality() === 'final' ? 14 : 8)), inlayMat)
    for (const [end, prev] of [[sunk[0]!, sunk[1]!], [sunk[sunk.length - 1]!, sunk[sunk.length - 2]!]] as const) {
      const dir = new THREE.Vector3(end[0]! - prev[0]!, end[1]! - prev[1]!, end[2]! - prev[2]!).normalize()
      const cap = new THREE.CircleGeometry(R, page.quality() === 'final' ? 24 : 12)
      cap.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir))
      cap.translate(end[0]!, end[1]!, end[2]!)
      caps.push(cap)
    }
  }
  for (const c of caps) addMesh(c, inlayMat)
}

let finished = false

// ── controls ────────────────────────────────────────────────────────────────
let timer: number | undefined
const later = (fn: () => void, ms = 120) => () => {
  if (page.busy()) return
  clearTimeout(timer)
  timer = window.setTimeout(fn, ms)
}
const regeo = later(rebuild)
const relook = later(restyle)
const retex = later(retexture, 200)

function usePreset(key: PresetKey): void {
  const p = PRESETS[key]!
  state.preset = key
  state.params = { ...p.params }
  state.count = p.stripes.count
  state.spacing = (p.stripes.spread * EDGE) / p.stripes.count
  state.where = p.stripes.where
  state.direction = (p.stripes.angle * 180) / Math.PI
}

const t = page.panel.tab('Board')
function buildTab(): void {
  t.page.replaceChildren()
  t.section('Surface')
  chips(t, '', (Object.keys(PRESETS) as PresetKey[]).map((k) => ({ label: PRESETS[k]!.label, value: k })), state.preset, (k) => {
    usePreset(k)
    regeo()
    buildTab()
  })
  for (const s of PRESETS[state.preset]!.sliders)
    t.slider(s.label, { min: s.min, max: s.max, step: s.step, value: state.params[s.key]! }, (v) => ((state.params[s.key] = v), regeo()))

  t.section('Geodesics')
  chips(t, '', [{ label: 'Parallel, from one edge', value: 'edge' as Family }, { label: 'Fan, from one point', value: 'point' as Family }], state.family, (v) => {
    state.family = v
    regeo()
    buildTab()
  })
  status = t.label('', '')
  t.slider('How many', { min: 1, max: 40, step: 1, value: state.count }, (v) => ((state.count = v), regeo()))
  if (state.family === 'edge') {
    t.slider('Spacing between starts', { min: 0.05, max: 1.5, step: 0.005, value: state.spacing }, (v) => ((state.spacing = v), regeo()))
    t.slider('Where along the edge', { min: 0, max: 1, step: 0.005, value: state.where }, (v) => ((state.where = v), regeo()))
    t.slider('Direction (°, 0 = straight down the board)', { min: -70, max: 70, step: 0.5, value: state.direction }, (v) => ((state.direction = v), regeo()))
  } else {
    t.slider('Angle between neighbours (°)', { min: 1, max: 45, step: 0.5, value: state.fanStep }, (v) => ((state.fanStep = v), regeo()))
    t.slider('Start point: across the board', { min: 0.02, max: 0.98, step: 0.005, value: state.across }, (v) => ((state.across = v), regeo()))
    t.slider('Start point: along the board', { min: 0.02, max: 0.98, step: 0.005, value: state.along }, (v) => ((state.along = v), regeo()))
    t.slider('Direction (°, 0 = down the board)', { min: -180, max: 180, step: 1, value: state.direction }, (v) => ((state.direction = v), regeo()))
  }

  t.section('Carving')
  chips(
    t,
    '',
    [{ label: 'Inlaid strips', value: 'inlay' as Style }, { label: 'Carved grooves', value: 'groove' as Style }, { label: 'Sunk cords', value: 'cord' as Style }],
    state.style,
    (v) => {
      state.style = v
      regeo()
      buildTab()
    },
  )
  t.slider(state.style === 'cord' ? 'Cord thickness' : 'Groove width', { min: 0.02, max: 0.4, step: 0.002, value: state.width }, (v) => ((state.width = v), regeo()))
  if (state.style === 'groove') t.slider('Groove depth', { min: 0.01, max: 0.3, step: 0.002, value: state.depth }, (v) => ((state.depth = v), regeo()))
  t.slider('Board thickness', { min: 0.1, max: 2, step: 0.01, value: state.thickness }, (v) => ((state.thickness = v), regeo()))

  t.section('More')
  t.slider('Mesh detail, path traced (cells per unit)', { min: 16, max: 100, step: 1, value: state.detail }, (v) => ((state.detail = v), regeo()))
  if (state.style === 'cord') t.slider('How far the cords sink in', { min: 0, max: 0.9, step: 0.01, value: state.sink }, (v) => ((state.sink = v), regeo()))
  foldLast(t)
}
usePreset(state.preset)
buildTab()

const look = page.panel.tab('Look')
look.section('Finish')
const FINISHES = [
  { label: 'Raw', value: { roughness: 0.8, clearcoat: 0, clearcoatRoughness: 0.3 } },
  { label: 'Oiled', value: { roughness: 0.5, clearcoat: 0.25, clearcoatRoughness: 0.25 } },
  { label: 'Waxed', value: { roughness: 0.38, clearcoat: 0.45, clearcoatRoughness: 0.18 } },
  { label: 'Lacquered', value: { roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.05 } },
]
chips(look, '', FINISHES, FINISHES[1]!.value, (f) => {
  Object.assign(state.finish, f)
  rough.set(f.roughness)
  coat.set(f.clearcoat)
  coatRough.set(f.clearcoatRoughness)
  relook()
})
const rough = look.slider('Wood roughness', { min: 0, max: 1, step: 0.01, value: state.finish.roughness }, (v) => ((state.finish.roughness = v), relook()))
const coat = look.slider('Varnish (clearcoat)', { min: 0, max: 1, step: 0.01, value: state.finish.clearcoat }, (v) => ((state.finish.clearcoat = v), relook()))
const coatRough = look.slider('Varnish roughness', { min: 0, max: 1, step: 0.01, value: state.finish.clearcoatRoughness }, (v) => ((state.finish.clearcoatRoughness = v), relook()))
colorControls(look, 'Wood tone', state.wood, retex)
look.section('Grain')
look.slider('Rings per unit', { min: 1, max: 12, step: 0.1, value: state.grain }, (v) => ((state.grain = v), regeo()))
look.slider('Grain contrast', { min: 0, max: 1, step: 0.01, value: state.grainContrast }, (v) => ((state.grainContrast = v), retex()))
colorControls(look, 'Inlay colour', state.inlay, relook)
look.slider('Metal', { min: 0, max: 1, step: 0.01, value: state.inlayMetal }, (v) => ((state.inlayMetal = v), relook()))
look.slider('Inlay roughness', { min: 0, max: 1, step: 0.01, value: state.inlayRoughness }, (v) => ((state.inlayRoughness = v), relook()))
look.section('More')
look.slider('Log centre: sideways', { min: -6, max: 6, step: 0.05, value: state.pithSide }, (v) => ((state.pithSide = v), regeo()))
look.slider('Log centre: depth below the board', { min: 0.2, max: 10, step: 0.05, value: state.pithDepth }, (v) => ((state.pithDepth = v), regeo()))
foldLast(look)

woodMat.map = woodTexture()
restyle()
rebuild()
// draft while adjusting, full detail for Path trace / Export (the bar waits for this; no debounce)
page.onQuality(() => {
  woodMat.map?.dispose()
  woodMat.map = woodTexture()
  rebuild()
})
page.finish()
finished = true
page.camera().view(0.3, 0.62)
page.groundToFloor()

export {}
