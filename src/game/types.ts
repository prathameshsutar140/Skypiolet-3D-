export type GamePhase = 'menu' | 'playing' | 'paused' | 'results';

export type PlaneModelId = 'cetus' | 'albatross' | 'kestrel';
export type LiveryId = 'cobalt' | 'crimson' | 'emerald' | 'gold';

export type RouteLineStyle = 'dashed' | 'solid' | 'beacons' | 'off';
export type ApproachLineStyle = 'ils-corridor' | 'centerline' | 'off';
export type TrailLineStyle = 'ribbon' | 'contrail' | 'aerobatic' | 'off';
export type HudLineStyle = 'horizon' | 'minimal';

export interface LineOptions {
  routeLine: RouteLineStyle;
  approachLine: ApproachLineStyle;
  trailLine: TrailLineStyle;
  hudLines: HudLineStyle;
}

export interface PlaneSpec {
  id: PlaneModelId;
  name: string;
  tagline: string;
  cost: number;
  cruiseSpeed: number; // m/s (mapped to display knots)
  maxSpeed: number;
  minApproachSpeed: number;
  idealApproachSpeed: number;
  maxLandingSpeed: number;
  agility: number; // pitch/roll responsiveness multiplier
  stability: number; // auto-level & damping factor
  stats: {
    speed: number; // 1-100
    handling: number; // 1-100
    stability: number; // 1-100
  };
}

export interface LiverySpec {
  id: LiveryId;
  name: string;
  cost: number;
  primary: string;
  secondary: string;
  accent: string;
  swatch: string;
}

export interface IslandPlacement {
  x: number;
  z: number;
  radius: number;
  peakHeight: number;
  seed: number;
  trees: number;
}

export interface GatePlacement {
  x: number;
  y: number;
  z: number;
  yaw?: number;
  radius: number;
}

export interface CoinCluster {
  x: number;
  y: number;
  z: number;
  count: number;
  spacingZ: number;
  arcHeight?: number;
  driftX?: number;
}

export interface LevelConfig {
  id: string;
  index: number;
  name: string;
  subtitle: string;
  difficulty: 'Calm' | 'Breezy' | 'Challenging';
  unlockCost: number;
  skyZenith: string;
  skyHorizon: string;
  fogColor: string;
  fogDensity: number;
  oceanColor: string;
  sunElevationDeg: number;
  sunAzimuthDeg: number;
  startPos: { x: number; y: number; z: number };
  runway: {
    x: number;
    y: number; // runway surface height above sea level
    z: number; // center Z of runway
    width: number;
    length: number;
    islandRadius: number;
  };
  crosswindX: number; // gentle horizontal drift m/s
  islands: IslandPlacement[];
  gates: GatePlacement[];
  coinClusters: CoinCluster[];
  cloudCount: number;
}

export interface LandingGuidance {
  inApproachZone: boolean;
  lateralOffset: number; // meters left (-) or right (+) of centerline
  glideDeviation: number; // meters below (-) or above (+) ideal 6-deg glide path
  speedStatus: 'slow' | 'ideal' | 'fast';
  alignmentOk: boolean;
  stabilityOk: boolean;
  onGround: boolean;
}

export interface HudTelemetry {
  speedKts: number;
  altitudeM: number;
  distanceM: number;
  progress: number; // 0..1
  throttle: number; // 0..1
  airbrake: boolean;
  pitchDeg: number;
  bankDeg: number;
  headingDeg: number;
  coinsCollected: number;
  totalCoinsInLevel: number;
  gatesCleared: number;
  totalGatesInLevel: number;
  score: number;
  guidance: LandingGuidance;
  stallWarning: boolean;
}

export interface LandingBreakdown {
  alignmentScore: number; // 0..250
  speedScore: number; // 0..250
  stabilityScore: number; // 0..250
  touchdownScore: number; // 0..250
  coinsBonus: number;
  gatesBonus: number;
  totalScore: number;
  coinsEarned: number;
  grade: 'S' | 'A' | 'B' | 'C' | 'F';
}

export interface LandingResult {
  success: boolean;
  headline: string;
  summary: string;
  touchdownSpeedKts: number;
  centerlineOffsetM: number;
  sinkRateMs: number;
  breakdown: LandingBreakdown;
  isNewBest: boolean;
  unlockedNextLevel: boolean;
}

export interface GameSettings {
  soundEnabled: boolean;
  invertPitch: boolean;
  sensitivity: number; // 0.6 .. 1.6
  showTouchControls: boolean;
  lineOptions: LineOptions;
}

export interface SaveProgress {
  totalCoins: number;
  unlockedLevels: string[];
  unlockedPlanes: PlaneModelId[];
  unlockedLiveries: LiveryId[];
  selectedPlane: PlaneModelId;
  selectedLivery: LiveryId;
  selectedLevelId: string;
  highScores: Record<string, number>;
  bestGrades: Record<string, string>;
  settings: GameSettings;
}

export interface FlightInputState {
  pitch: number; // -1 (nose down) .. +1 (nose up)
  roll: number; // -1 (bank left) .. +1 (bank right)
  throttleDelta: number; // -1 .. +1
  airbrake: boolean;
}
