import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildAircraft, BuiltAircraft } from './aircraft';
import { AudioEngine } from './audio';
import { getLevelById, getLiveryById, getPlaneById } from './catalog';
import { buildCollectibles, CollectiblesSystem } from './collectibles';
import { buildEnvironment, BuiltEnvironment } from './environment';
import { buildFlightLines, FlightLinesSystem } from './flightLines';
import { DEFAULT_LINE_OPTIONS } from './storage';
import { createContactShadowTexture } from './textures';
import {
  FlightInputState,
  GamePhase,
  GameSettings,
  HudTelemetry,
  LandingBreakdown,
  LandingResult,
  LevelConfig,
  LiveryId,
  PlaneModelId,
  PlaneSpec,
} from './types';

// Pre-allocated math helpers for zero GC in render loop
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _vecC = new THREE.Vector3();
const _vecD = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

export interface EngineCallbacks {
  onReady: () => void;
  onError: (message: string) => void;
  onTelemetry: (telemetry: HudTelemetry) => void;
  onPhaseRequestPause: () => void;
  onLandingComplete: (result: LandingResult) => void;
}

export class SkyPilotEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private audio: AudioEngine;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private envMapTex: THREE.Texture | null = null;
  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;

  private isSoftwareGl = false;
  private maxAnisotropy = 1;
  private disposed = false;
  private frameId = 0;
  private lastTimeMs = 0;
  private elapsed = 0;

  private phase: GamePhase = 'menu';
  private level!: LevelConfig;
  private planeSpec!: PlaneSpec;
  private settings: GameSettings = {
    soundEnabled: true,
    invertPitch: false,
    sensitivity: 1.0,
    showTouchControls: true,
    lineOptions: { ...DEFAULT_LINE_OPTIONS },
  };

  private aircraft: BuiltAircraft | null = null;
  private environment: BuiltEnvironment | null = null;
  private collectibles: CollectiblesSystem | null = null;
  private flightLines: FlightLinesSystem | null = null;
  private contactShadow!: THREE.Mesh;
  private contactShadowMat!: THREE.MeshBasicMaterial;
  private contactShadowTex!: THREE.Texture;

  // Aircraft simulation state
  private pos = new THREE.Vector3();
  private yaw = 0; // 0 = -Z
  private pitch = 0; // radians (+ up, - down)
  private bank = 0; // radians (+ right bank)
  private speed = 46;
  private throttle = 0.72;
  private onGround = false;
  private rolloutTimer = 0;
  private pendingResult: LandingResult | null = null;
  private cameraShake = 0;
  private trailCooldown = 0;
  private lineSampleCooldown = 0;

  // Score & run tracking
  private coinsCollected = 0;
  private gatesCleared = 0;
  private activeGateIdx = 0;
  private score = 0;
  private touchdownMeta = {
    speed: 0,
    offsetM: 0,
    sinkRate: 0,
    breakdown: null as LandingBreakdown | null,
  };

  // Camera smoothing state
  private camPos = new THREE.Vector3(0, 122, 22);
  private camLook = new THREE.Vector3(0, 115, -20);
  private hudThrottleTimer = 0;

  // Input state
  private keys: Record<string, boolean> = {};
  private touchInput: FlightInputState = {
    pitch: 0,
    roll: 0,
    throttleDelta: 0,
    airbrake: false,
  };

  constructor(
    container: HTMLElement,
    audio: AudioEngine,
    callbacks: EngineCallbacks,
  ) {
    this.container = container;
    this.audio = audio;
    this.callbacks = callbacks;
    this.init();
  }

  private detectSoftwareGl(): boolean {
    try {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2') || probe.getContext('webgl');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      return true;
    }
  }

  private init(): void {
    try {
      this.isSoftwareGl = this.detectSoftwareGl();
      this.renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      this.callbacks.onError('WebGL is unavailable on this browser or device.');
      return;
    }

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.maxAnisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());

    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(58, width / height, 0.5, 6500);

    // Studio Environment Reflections via RoomEnvironment
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envMapTex = pmremGenerator.fromScene(roomEnv, 0.04).texture;
    this.scene.environment = this.envMapTex;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // 3-Point Sunlight Rig
    this.hemiLight = new THREE.HemisphereLight(0x9bd6ff, 0x1e5c4a, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 2.35);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 360;
    const d = 55;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.55);
    this.rimLight.position.set(-120, 60, 140);
    this.scene.add(this.rimLight);

    // Soft radial contact shadow plane
    this.contactShadowTex = createContactShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(10, 10);
    shadowGeo.rotateX(-Math.PI / 2);
    this.contactShadowMat = new THREE.MeshBasicMaterial({
      map: this.contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0,
    });
    this.contactShadow = new THREE.Mesh(shadowGeo, this.contactShadowMat);
    this.scene.add(this.contactShadow);

    // WebGL context listeners
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);

    this.lastTimeMs = performance.now();
    this.callbacks.onReady();
    this.scheduleNextTick();
  }

  public loadScenario(
    levelId: string,
    planeId: PlaneModelId,
    liveryId: LiveryId,
    phase: GamePhase,
  ): void {
    const levelChanged = !this.level || this.level.id !== levelId;
    this.level = getLevelById(levelId);
    this.planeSpec = getPlaneById(planeId);
    this.phase = phase;

    // Atmosphere & Fog
    this.scene.fog = new THREE.FogExp2(this.level.fogColor, this.level.fogDensity);
    this.scene.background = new THREE.Color(this.level.fogColor);

    const elev = THREE.MathUtils.degToRad(this.level.sunElevationDeg);
    const azim = THREE.MathUtils.degToRad(this.level.sunAzimuthDeg);
    this.sunLight.position.set(
      Math.sin(azim) * Math.cos(elev) * 200,
      Math.sin(elev) * 200,
      -Math.cos(azim) * Math.cos(elev) * 200,
    );

    if (levelChanged || !this.environment) {
      if (this.environment) {
        this.scene.remove(this.environment.group);
        this.environment.dispose();
      }
      this.environment = buildEnvironment(
        this.level,
        this.maxAnisotropy,
        this.isSoftwareGl,
      );
      this.scene.add(this.environment.group);
    }

    if (this.collectibles) {
      this.scene.remove(this.collectibles.group);
      this.collectibles.dispose();
    }
    this.collectibles = buildCollectibles(this.level);
    this.scene.add(this.collectibles.group);

    if (this.flightLines) {
      this.scene.remove(this.flightLines.group);
      this.flightLines.dispose();
    }
    this.flightLines = buildFlightLines(this.level, this.settings.lineOptions);
    this.scene.add(this.flightLines.group);

    this.rebuildAircraft(planeId, liveryId);
    this.resetFlightState();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  public rebuildAircraft(planeId: PlaneModelId, liveryId: LiveryId): void {
    this.planeSpec = getPlaneById(planeId);
    const livery = getLiveryById(liveryId);
    if (this.aircraft) {
      this.scene.remove(this.aircraft.root);
      this.aircraft.dispose();
    }
    this.aircraft = buildAircraft(planeId, livery, this.isSoftwareGl, this.maxAnisotropy);
    this.scene.add(this.aircraft.root);
    this.syncAircraftTransform();
  }

  public setPhase(phase: GamePhase): void {
    this.phase = phase;
    if (phase === 'playing') {
      this.audio.startEngine();
    } else {
      this.audio.stopEngine();
      this.keys = {};
    }
  }

  public updateSettings(settings: GameSettings): void {
    this.settings = settings;
    this.audio.setEnabled(settings.soundEnabled);
    this.flightLines?.applyOptions(settings.lineOptions);
  }

  public setTouchInput(partial: Partial<FlightInputState>): void {
    this.touchInput = { ...this.touchInput, ...partial };
  }

  public setThrottleDirect(val: number): void {
    this.throttle = THREE.MathUtils.clamp(val, 0.12, 1.0);
  }

  public resetFlightState(): void {
    const start = this.level.startPos;
    this.pos.set(start.x, start.y, start.z);
    this.yaw = 0;
    this.pitch = -0.03; // gentle forward glide attitude
    this.bank = 0;
    this.throttle = 0.72;
    this.speed = this.planeSpec.cruiseSpeed;
    this.onGround = false;
    this.rolloutTimer = 0;
    this.pendingResult = null;
    this.cameraShake = 0;

    this.coinsCollected = 0;
    this.gatesCleared = 0;
    this.activeGateIdx = 0;
    this.score = 0;
    this.keys = {};
    this.flightLines?.resetTrails();

    this.camPos.set(start.x, start.y + 6.5, start.z + 18);
    this.camLook.set(start.x, start.y + 1, start.z - 25);
    this.syncAircraftTransform();
    this.emitTelemetry();
  }

  private syncAircraftTransform(): void {
    if (!this.aircraft) return;
    this.aircraft.root.position.copy(this.pos);
    // In Three.js: yaw = rotation.y, pitch = rotation.x, bank = rotation.z
    // Rolling right (positive rollInput) tilts right wing down -> negative rotation.z
    this.aircraft.root.rotation.order = 'YXZ';
    this.aircraft.root.rotation.set(this.pitch, this.yaw, -this.bank);
  }

  private handleResize = (): void => {
    if (this.disposed || !this.renderer) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (this.phase === 'playing') {
        this.callbacks.onPhaseRequestPause();
      }
      return;
    }
    this.keys[e.code] = true;
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys[e.code] = false;
  };

  private handleWindowBlur = (): void => {
    this.keys = {};
    this.touchInput = { pitch: 0, roll: 0, throttleDelta: 0, airbrake: false };
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
  };

  private handleContextRestored = (): void => {
    this.lastTimeMs = performance.now();
    this.scheduleNextTick();
  };

  private scheduleNextTick(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTimeMs) / 1000;
    this.lastTimeMs = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    if (this.phase !== 'paused') {
      this.elapsed += dt;
    }

    if (this.phase === 'menu') {
      this.stepMenuShowcase(dt);
    } else if (this.phase === 'playing') {
      this.stepFlightSimulation(dt);
    } else if (this.phase === 'results') {
      this.stepResultsCamera(dt);
    }

    // Update environment & collectibles
    const rw = this.level.runway;
    const distZ = Math.max(10, this.pos.z - (rw.z + rw.length * 0.42));
    const idealGlideY = rw.y + distZ * Math.tan(THREE.MathUtils.degToRad(5.2));
    const glideError = this.pos.y - idealGlideY;

    this.environment?.update(this.elapsed, glideError);
    this.collectibles?.update(dt, this.elapsed, this.activeGateIdx);
    this.flightLines?.update(this.elapsed);

    // Keep shadow frustum locked near aircraft
    this.sunLight.target.position.copy(this.pos);
    this.sunLight.target.updateMatrixWorld();

    this.renderer.render(this.scene, this.camera);
    this.scheduleNextTick();
  }

  private stepMenuShowcase(dt: number): void {
    if (!this.aircraft) return;
    // Gentle atmospheric cruise pose over Coral Bay
    this.pos.set(
      this.level.startPos.x,
      this.level.startPos.y + Math.sin(this.elapsed * 0.9) * 1.6,
      this.level.startPos.z,
    );
    this.yaw = 0.25;
    this.pitch = Math.sin(this.elapsed * 0.7) * 0.04;
    this.bank = Math.sin(this.elapsed * 0.65) * 0.14;
    this.syncAircraftTransform();

    this.aircraft.propellers.forEach((p) => {
      p.rotation.z += dt * 36;
    });

    const orbitAngle = this.elapsed * 0.22 + 0.55;
    const radius = 14.5;
    _vecA.set(
      this.pos.x + Math.sin(orbitAngle) * radius,
      this.pos.y + 3.8 + Math.sin(this.elapsed * 0.4) * 1.1,
      this.pos.z + Math.cos(orbitAngle) * radius,
    );
    this.camera.position.copy(_vecA);
    this.camera.lookAt(this.pos.x, this.pos.y + 0.3, this.pos.z - 0.5);
    this.contactShadowMat.opacity = 0;
  }

  private stepResultsCamera(dt: number): void {
    if (!this.aircraft) return;
    this.aircraft.propellers.forEach((p) => {
      p.rotation.z += dt * (this.onGround ? 8 : 20);
    });
    const angle = this.elapsed * 0.3 + 0.6;
    _vecA.set(
      this.pos.x + Math.sin(angle) * 18,
      this.pos.y + 6.5,
      this.pos.z + Math.cos(angle) * 18,
    );
    this.camPos.lerp(_vecA, 1 - Math.exp(-3 * dt));
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.pos.x, this.pos.y + 0.6, this.pos.z);
  }

  private stepFlightSimulation(dt: number): void {
    if (!this.aircraft || !this.environment || !this.collectibles) return;

    // 1. Gather Inputs (Keyboard + Touch)
    const upPressed = this.keys['ArrowUp'] || this.keys['KeyW'];
    const downPressed = this.keys['ArrowDown'] || this.keys['KeyS'];
    const leftPressed = this.keys['ArrowLeft'] || this.keys['KeyA'];
    const rightPressed = this.keys['ArrowRight'] || this.keys['KeyD'];
    const throttleUp = this.keys['ShiftLeft'] || this.keys['ShiftRight'] || this.keys['KeyE'];
    const throttleDown = this.keys['ControlLeft'] || this.keys['ControlRight'] || this.keys['KeyQ'];
    const airbrake = Boolean(this.keys['Space']) || this.touchInput.airbrake;

    let pitchIn = (downPressed ? 1 : 0) - (upPressed ? 1 : 0); // Up arrow/W pitches nose DOWN (arcade-sim) or UP? Wait:
    // Intuitive flight controls: W / Up = Climb (nose up) OR standard flight stick?
    // Let's make W / ArrowUp = Pitch UP (climb) by default, and Invert Pitch swaps it for flight-sim veterans!
    // Wait: let's check what players expect in browser flight games:
    // Most browser casual 3D plane games map Up/W = climb (unless invertPitch is enabled). Let's make pitchIn = (upPressed ? 1 : 0) - (downPressed ? 1 : 0), and invert if settings.invertPitch is true!
    pitchIn = (upPressed ? 1 : 0) - (downPressed ? 1 : 0);
    if (this.settings.invertPitch) pitchIn = -pitchIn;
    pitchIn = THREE.MathUtils.clamp(pitchIn + this.touchInput.pitch, -1, 1);

    let rollIn = (rightPressed ? 1 : 0) - (leftPressed ? 1 : 0);
    rollIn = THREE.MathUtils.clamp(rollIn + this.touchInput.roll, -1, 1);

    const throttleIn =
      (throttleUp ? 1 : 0) - (throttleDown ? 1 : 0) + this.touchInput.throttleDelta;

    const sens = this.settings.sensitivity;
    const agility = this.planeSpec.agility * sens;
    const stab = this.planeSpec.stability;

    if (!this.onGround) {
      // 2. Airborne Aerodynamics
      if (Math.abs(throttleIn) > 0.01) {
        this.throttle = THREE.MathUtils.clamp(this.throttle + throttleIn * 0.42 * dt, 0.12, 1.0);
      }

      // Bank & Pitch Targets
      const targetBank = rollIn * 0.92; // max ~53 deg bank
      const bankRate = Math.abs(rollIn) > 0.05 ? 3.2 * agility : 2.1 * stab;
      this.bank = THREE.MathUtils.damp(this.bank, targetBank, bankRate, dt);

      // Pitch rate with gentle auto-leveling when neutral
      if (Math.abs(pitchIn) > 0.04) {
        this.pitch += pitchIn * 0.78 * agility * dt;
      } else {
        // Gentle self-level toward slight cruise (-0.015 rad)
        this.pitch = THREE.MathUtils.damp(this.pitch, -0.015, 0.9 * stab, dt);
      }
      this.pitch = THREE.MathUtils.clamp(this.pitch, -0.68, 0.62);

      // Coordinated Turn: banking right (+bank) turns heading right (-yaw)
      const turnRate = Math.sin(this.bank) * (0.72 * agility);
      this.yaw -= turnRate * dt;

      // Airspeed Dynamics
      const targetSpeed =
        this.planeSpec.minApproachSpeed +
        this.throttle * (this.planeSpec.maxSpeed - this.planeSpec.minApproachSpeed) -
        (airbrake ? 14 : 0);
      const climbGravity = -Math.sin(this.pitch) * 14.0;
      this.speed = THREE.MathUtils.damp(this.speed, Math.max(18, targetSpeed), 1.4, dt);
      this.speed = THREE.MathUtils.clamp(
        this.speed + climbGravity * dt,
        18,
        this.planeSpec.maxSpeed + 12,
      );

      // Position Integration
      const cosP = Math.cos(this.pitch);
      const vx = -Math.sin(this.yaw) * cosP * this.speed + this.level.crosswindX;
      const vy = Math.sin(this.pitch) * this.speed;
      const vz = -Math.cos(this.yaw) * cosP * this.speed;

      this.pos.x += vx * dt;
      this.pos.y += vy * dt;
      this.pos.z += vz * dt;

      // Soft world boundary ceiling
      if (this.pos.y > 380) {
        this.pos.y = 380;
        this.pitch = Math.min(this.pitch, 0);
      }

      // Wingtip trail lines & contrail particles
      const trailMode = this.settings.lineOptions.trailLine;
      this.lineSampleCooldown -= dt;
      if (this.lineSampleCooldown <= 0 && trailMode !== 'off') {
        this.lineSampleCooldown = 0.025;
        this.aircraft.wingTipLeft.getWorldPosition(_vecB);
        this.aircraft.wingTipRight.getWorldPosition(_vecC);
        this.aircraft.tailTip.getWorldPosition(_vecD);
        this.flightLines?.pushTrailSample(_vecB, _vecC, _vecD);
      }

      this.trailCooldown -= dt;
      if (
        this.trailCooldown <= 0 &&
        (trailMode === 'contrail' || trailMode === 'aerobatic') &&
        (this.speed > this.planeSpec.cruiseSpeed * 0.75 || Math.abs(this.bank) > 0.25)
      ) {
        this.trailCooldown = trailMode === 'aerobatic' ? 0.03 : 0.048;
        this.aircraft.wingTipLeft.getWorldPosition(_vecB);
        this.collectibles.spawnTrail(_vecB, trailMode === 'aerobatic' ? 0xfbbf24 : 0xf8fafc);
        this.aircraft.wingTipRight.getWorldPosition(_vecC);
        this.collectibles.spawnTrail(_vecC, trailMode === 'aerobatic' ? 0x38bdf8 : 0xf8fafc);
      }

      // 3. Collectibles & Gates Collision
      this.checkCollectibles(dt);

      // 4. Ground / Runway Touchdown Check
      this.checkGroundAndLanding(vy);
    } else {
      // Runway Rollout Phase after Touchdown!
      this.rolloutTimer += dt;
      this.speed = THREE.MathUtils.damp(this.speed, 0, 2.2, dt);
      this.pitch = THREE.MathUtils.damp(this.pitch, 0.02, 7.0, dt);
      this.bank = THREE.MathUtils.damp(this.bank, 0, 8.0, dt);

      const rw = this.level.runway;
      this.pos.x += -Math.sin(this.yaw) * this.speed * dt;
      this.pos.z += -Math.cos(this.yaw) * this.speed * dt;
      this.pos.y = rw.y + this.aircraft.gearBottomOffset;

      // Subtle tire smoke during initial rollout
      if (this.rolloutTimer < 0.7 && Math.random() < 0.45) {
        _vecB.set(this.pos.x, rw.y + 0.3, this.pos.z + 0.5);
        this.collectibles.spawnTrail(_vecB, 0xe2e8f0);
      }

      if (this.rolloutTimer >= 1.25 && this.pendingResult) {
        const res = this.pendingResult;
        this.pendingResult = null;
        this.phase = 'results';
        this.audio.stopEngine();
        this.callbacks.onLandingComplete(res);
      }
    }

    // Animate propellers & control surfaces
    const propSpeed = this.onGround ? 12 : 22 + this.throttle * 42;
    this.aircraft.propellers.forEach((p) => {
      p.rotation.z += dt * propSpeed;
    });
    this.aircraft.leftAileron.rotation.x = THREE.MathUtils.damp(
      this.aircraft.leftAileron.rotation.x,
      rollIn * 0.45,
      10,
      dt,
    );
    this.aircraft.rightAileron.rotation.x = THREE.MathUtils.damp(
      this.aircraft.rightAileron.rotation.x,
      -rollIn * 0.45,
      10,
      dt,
    );
    this.aircraft.elevator.rotation.x = THREE.MathUtils.damp(
      this.aircraft.elevator.rotation.x,
      -pitchIn * 0.42,
      10,
      dt,
    );
    this.aircraft.rudder.rotation.y = THREE.MathUtils.damp(
      this.aircraft.rudder.rotation.y,
      -rollIn * 0.35,
      10,
      dt,
    );

    this.syncAircraftTransform();
    this.updateContactShadow();
    this.updateChaseCamera(dt);

    // Engine Audio Modulation
    const speedRatio =
      (this.speed - this.planeSpec.minApproachSpeed) /
      Math.max(1, this.planeSpec.maxSpeed - this.planeSpec.minApproachSpeed);
    this.audio.updateEngine(this.throttle, THREE.MathUtils.clamp(speedRatio, 0, 1), !this.onGround);

    this.hudThrottleTimer += dt;
    if (this.hudThrottleTimer >= 0.05) {
      this.hudThrottleTimer = 0;
      this.emitTelemetry(airbrake);
    }
  }

  private checkCollectibles(_dt: number): void {
    if (!this.collectibles) return;

    // Coins
    for (let i = 0; i < this.collectibles.coins.length; i++) {
      const coin = this.collectibles.coins[i];
      if (coin.collected) continue;
      if (this.pos.distanceToSquared(coin.position) < 9.5 * 9.5) {
        coin.collected = true;
        coin.mesh.visible = false;
        this.coinsCollected++;
        this.score += 50;
        this.collectibles.spawnBurst(coin.position, 0xfbbf24, 14);
        this.audio.playCoin();
      }
    }

    // Flight Gates (safe & non-hazardous)
    for (let i = 0; i < this.collectibles.gates.length; i++) {
      const gate = this.collectibles.gates[i];
      if (gate.cleared) continue;
      const dx = this.pos.x - gate.position.x;
      const dy = this.pos.y - gate.position.y;
      const dz = this.pos.z - gate.position.z;
      const radialSq = dx * dx + dy * dy;
      if (Math.abs(dz) < 11 && radialSq <= (gate.radius + 3.5) * (gate.radius + 3.5)) {
        gate.cleared = true;
        this.gatesCleared++;
        this.score += 150;
        this.activeGateIdx = Math.min(this.collectibles.gates.length - 1, i + 1);
        this.collectibles.spawnBurst(gate.position, 0x38bdf8, 22);
        this.audio.playGate();
      } else if (this.pos.z < gate.position.z - 25 && i === this.activeGateIdx) {
        // Advance active indicator cleanly if player flew past a gate
        this.activeGateIdx = Math.min(this.collectibles.gates.length - 1, i + 1);
      }
    }
  }

  private checkGroundAndLanding(vy: number): void {
    if (!this.aircraft || !this.environment || !this.collectibles) return;

    const rw = this.level.runway;
    const wheelY = this.pos.y - this.aircraft.gearBottomOffset;

    const halfW = rw.width * 0.56;
    const halfL = rw.length * 0.52;
    const overRunway =
      Math.abs(this.pos.x - rw.x) <= halfW &&
      this.pos.z <= rw.z + halfL &&
      this.pos.z >= rw.z - halfL;

    if (overRunway && wheelY <= rw.y + 0.25) {
      const bankDeg = Math.abs(THREE.MathUtils.radToDeg(this.bank));
      const pitchDeg = THREE.MathUtils.radToDeg(this.pitch);
      const sinkRate = Math.max(0, -vy);
      const centerOffset = Math.abs(this.pos.x - rw.x);

      // Evaluate whether touchdown is safe or severe crash
      if (bankDeg > 34 || sinkRate > 18 || pitchDeg < -20) {
        this.triggerFailure(
          'Hard Impact on Runway',
          bankDeg > 34
            ? 'Wings were banked too steeply at touchdown. Level your wings before flare.'
            : 'Descent rate was too steep. Reduce throttle and flare gently above the threshold.',
          centerOffset,
          sinkRate,
        );
        return;
      }

      // Successful Touchdown!
      this.onGround = true;
      this.rolloutTimer = 0;
      this.pos.y = rw.y + this.aircraft.gearBottomOffset;
      this.cameraShake = Math.min(0.8, 0.2 + sinkRate * 0.04);

      const alignmentScore = Math.round(
        250 * THREE.MathUtils.clamp(1 - centerOffset / (rw.width * 0.5), 0, 1),
      );
      const speedDiff = Math.abs(this.speed - this.planeSpec.idealApproachSpeed);
      const speedScore = Math.round(250 * THREE.MathUtils.clamp(1 - speedDiff / 22, 0, 1));
      const stabilityPenalty = bankDeg / 32 + sinkRate / 16;
      const stabilityScore = Math.round(
        250 * THREE.MathUtils.clamp(1 - stabilityPenalty * 0.55, 0.2, 1),
      );

      // Touchdown longitudinal accuracy: ideal zone is threshold (+0.5*L) to +0.15*L
      const thresholdZ = rw.z + rw.length * 0.5;
      const distFromThreshold = thresholdZ - this.pos.z; // 0 .. length
      const idealZoneCenter = rw.length * 0.24;
      const zoneErr = Math.abs(distFromThreshold - idealZoneCenter) / (rw.length * 0.5);
      const touchdownScore = Math.round(250 * THREE.MathUtils.clamp(1 - zoneErr, 0.2, 1));

      const coinsBonus = this.coinsCollected * 25;
      const gatesBonus = this.gatesCleared * 100;
      const landingBase = alignmentScore + speedScore + stabilityScore + touchdownScore;
      const totalScore = landingBase + coinsBonus + gatesBonus;
      const coinsEarned = this.coinsCollected + Math.round(landingBase / 45) + this.gatesCleared * 2;

      const grade: LandingBreakdown['grade'] =
        landingBase >= 860
          ? 'S'
          : landingBase >= 720
            ? 'A'
            : landingBase >= 540
              ? 'B'
              : 'C';

      const headline =
        grade === 'S'
          ? 'Butter Landing!'
          : grade === 'A'
            ? 'Precision Touchdown'
            : grade === 'B'
              ? 'Clean Arrival'
              : 'Safe Touchdown';

      const summary =
        centerOffset < 4
          ? 'Dead-center alignment with controlled flare onto Runway 01.'
          : 'Safely down on Runway 01. Tighter centerline tracking boosts your rank.';

      this.touchdownMeta = {
        speed: this.speed,
        offsetM: centerOffset,
        sinkRate,
        breakdown: {
          alignmentScore,
          speedScore,
          stabilityScore,
          touchdownScore,
          coinsBonus,
          gatesBonus,
          totalScore,
          coinsEarned,
          grade,
        },
      };

      this.pendingResult = {
        success: true,
        headline,
        summary,
        touchdownSpeedKts: Math.round(this.speed * 1.94),
        centerlineOffsetM: Number(centerOffset.toFixed(1)),
        sinkRateMs: Number(sinkRate.toFixed(1)),
        breakdown: this.touchdownMeta.breakdown!,
        isNewBest: false,
        unlockedNextLevel: false,
      };

      this.collectibles.spawnBurst(this.pos, 0xf8fafc, 16);
      this.audio.playTouchdown(true);
      return;
    }

    // Check water or terrain collision outside runway
    const terrainH = this.environment.getTerrainHeightAt(this.pos.x, this.pos.z);
    if (wheelY <= Math.max(0.4, terrainH + 0.35)) {
      const isWater = terrainH <= 0.6;
      this.triggerFailure(
        isWater ? 'Ocean Splashdown' : 'Terrain Contact',
        isWater
          ? 'Descended below glide path over open water. Follow the glowing sky gates to Runway 01.'
          : 'Clipped island terrain short of the airstrip. Maintain altitude until lined up with the runway.',
        Math.abs(this.pos.x - rw.x),
        Math.max(0, -vy),
      );
      return;
    }

    // Overshot far past airport
    if (this.pos.z < rw.z - rw.length * 0.5 - 420) {
      this.triggerFailure(
        'Runway Overshot',
        'Flew past the destination airport. Use airbrake (Space) and throttle down during final approach.',
        Math.abs(this.pos.x - rw.x),
        Math.max(0, -vy),
      );
    }
  }

  private triggerFailure(
    headline: string,
    summary: string,
    offsetM: number,
    sinkRate: number,
  ): void {
    this.phase = 'results';
    this.cameraShake = 1.0;
    this.audio.stopEngine();
    this.audio.playTouchdown(false);
    this.collectibles?.spawnBurst(this.pos, 0xf8fafc, 26);

    const coinsEarned = Math.floor(this.coinsCollected * 0.5);
    const result: LandingResult = {
      success: false,
      headline,
      summary,
      touchdownSpeedKts: Math.round(this.speed * 1.94),
      centerlineOffsetM: Number(offsetM.toFixed(1)),
      sinkRateMs: Number(sinkRate.toFixed(1)),
      breakdown: {
        alignmentScore: 0,
        speedScore: 0,
        stabilityScore: 0,
        touchdownScore: 0,
        coinsBonus: coinsEarned * 25,
        gatesBonus: this.gatesCleared * 100,
        totalScore: coinsEarned * 25 + this.gatesCleared * 100,
        coinsEarned,
        grade: 'F',
      },
      isNewBest: false,
      unlockedNextLevel: false,
    };
    this.callbacks.onLandingComplete(result);
  }

  private updateContactShadow(): void {
    if (!this.environment || !this.aircraft) return;
    const terrainH = Math.max(0, this.environment.getTerrainHeightAt(this.pos.x, this.pos.z));
    const agl = Math.max(0, this.pos.y - this.aircraft.gearBottomOffset - terrainH);
    if (agl > 48) {
      this.contactShadowMat.opacity = 0;
      return;
    }
    const factor = 1 - agl / 48;
    this.contactShadow.position.set(this.pos.x, terrainH + 0.14, this.pos.z);
    const s = 1 + agl * 0.04;
    this.contactShadow.scale.set(s, 1, s);
    this.contactShadowMat.opacity = factor * 0.55;
  }

  private updateChaseCamera(dt: number): void {
    // Dynamic FOV widens slightly with airspeed
    const speedNorm = THREE.MathUtils.clamp(
      (this.speed - this.planeSpec.minApproachSpeed) /
        Math.max(1, this.planeSpec.maxSpeed - this.planeSpec.minApproachSpeed),
      0,
      1,
    );
    const targetFov = 55 + speedNorm * 10;
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 4, dt);
    this.camera.updateProjectionMatrix();

    // Camera offset behind & above the aircraft in yaw space
    _euler.set(this.pitch * 0.35, this.yaw, 0, 'YXZ');
    _quat.setFromEuler(_euler);

    _vecA.set(0, 4.4, 15.5).applyQuaternion(_quat).add(this.pos);
    // Keep camera above terrain/ocean
    const groundAtCam = this.environment
      ? Math.max(0, this.environment.getTerrainHeightAt(_vecA.x, _vecA.z))
      : 0;
    if (_vecA.y < groundAtCam + 2.6) {
      _vecA.y = groundAtCam + 2.6;
    }

    this.camPos.x = THREE.MathUtils.damp(this.camPos.x, _vecA.x, 7.5, dt);
    this.camPos.y = THREE.MathUtils.damp(this.camPos.y, _vecA.y, 7.5, dt);
    this.camPos.z = THREE.MathUtils.damp(this.camPos.z, _vecA.z, 7.5, dt);

    _vecB.set(0, 1.1, -24).applyQuaternion(_quat).add(this.pos);
    this.camLook.x = THREE.MathUtils.damp(this.camLook.x, _vecB.x, 9.5, dt);
    this.camLook.y = THREE.MathUtils.damp(this.camLook.y, _vecB.y, 9.5, dt);
    this.camLook.z = THREE.MathUtils.damp(this.camLook.z, _vecB.z, 9.5, dt);

    // Decaying camera shake on impact/touchdown
    if (this.cameraShake > 0.005) {
      this.cameraShake = THREE.MathUtils.damp(this.cameraShake, 0, 8, dt);
      this.camera.position.set(
        this.camPos.x + (Math.random() - 0.5) * this.cameraShake * 1.4,
        this.camPos.y + (Math.random() - 0.5) * this.cameraShake * 1.4,
        this.camPos.z,
      );
    } else {
      this.camera.position.copy(this.camPos);
    }

    this.camera.lookAt(this.camLook);
    // Subtle horizon roll follow for visceral banking feel
    this.camera.rotateZ(this.bank * 0.16);
  }

  private emitTelemetry(airbrake = false): void {
    const rw = this.level.runway;
    const totalDist = Math.abs(this.level.startPos.z - rw.z);
    const dx = this.pos.x - rw.x;
    const dz = this.pos.z - rw.z;
    const distM = Math.round(Math.sqrt(dx * dx + dz * dz));
    const progress = THREE.MathUtils.clamp(
      (this.level.startPos.z - this.pos.z) / Math.max(1, totalDist),
      0,
      1,
    );

    const thresholdZ = rw.z + rw.length * 0.45;
    const distToThreshold = Math.max(10, this.pos.z - thresholdZ);
    const idealGlideY = rw.y + distToThreshold * Math.tan(THREE.MathUtils.degToRad(5.2));
    const glideDeviation = this.pos.y - idealGlideY;

    const inApproachZone =
      distM <= 880 && this.pos.z > rw.z - rw.length * 0.55;

    const speedStatus =
      this.speed < this.planeSpec.minApproachSpeed + 2
        ? 'slow'
        : this.speed > this.planeSpec.maxLandingSpeed
          ? 'fast'
          : 'ideal';

    const bankDeg = Math.round(THREE.MathUtils.radToDeg(this.bank));
    const pitchDeg = Math.round(THREE.MathUtils.radToDeg(this.pitch));
    const headingDeg = ((Math.round(-THREE.MathUtils.radToDeg(this.yaw)) % 360) + 360) % 360;

    this.callbacks.onTelemetry({
      speedKts: Math.round(this.speed * 1.94),
      altitudeM: Math.max(0, Math.round(this.pos.y)),
      distanceM: distM,
      progress,
      throttle: this.throttle,
      airbrake,
      pitchDeg,
      bankDeg,
      headingDeg,
      coinsCollected: this.coinsCollected,
      totalCoinsInLevel: this.collectibles?.coins.length ?? 0,
      gatesCleared: this.gatesCleared,
      totalGatesInLevel: this.collectibles?.gates.length ?? 0,
      score: this.score,
      stallWarning: !this.onGround && this.speed < this.planeSpec.minApproachSpeed + 1.5,
      guidance: {
        inApproachZone,
        lateralOffset: Number(dx.toFixed(1)),
        glideDeviation: Number(glideDeviation.toFixed(1)),
        speedStatus,
        alignmentOk: Math.abs(dx) <= rw.width * 0.42,
        stabilityOk: Math.abs(bankDeg) <= 14,
        onGround: this.onGround,
      },
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);

    this.renderer?.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer?.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.aircraft?.dispose();
    this.environment?.dispose();
    this.collectibles?.dispose();
    this.flightLines?.dispose();
    this.contactShadow.geometry.dispose();
    this.contactShadowMat.dispose();
    this.contactShadowTex.dispose();
    this.envMapTex?.dispose();

    this.renderer?.dispose();
    if (this.renderer?.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
