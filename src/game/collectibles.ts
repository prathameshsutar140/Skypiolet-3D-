import * as THREE from 'three';
import { LevelConfig } from './types';
import { createParticleSpriteTexture } from './textures';

export interface GateEntity {
  index: number;
  position: THREE.Vector3;
  radius: number;
  cleared: boolean;
  mesh: THREE.Group;
  ringMat: THREE.MeshStandardMaterial;
}

export interface CoinEntity {
  position: THREE.Vector3;
  baseY: number;
  collected: boolean;
  mesh: THREE.Mesh;
  phase: number;
}

interface ParticleSlot {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
  size: number;
  color: THREE.Color;
}

export interface CollectiblesSystem {
  group: THREE.Group;
  gates: GateEntity[];
  coins: CoinEntity[];
  spawnBurst: (origin: THREE.Vector3, colorHex: number, count?: number) => void;
  spawnTrail: (origin: THREE.Vector3, colorHex: number, size?: number) => void;
  update: (dt: number, elapsed: number, activeGateIdx: number) => void;
  dispose: () => void;
}

export function buildCollectibles(level: LevelConfig): CollectiblesSystem {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // 1. Flight Gates (safe, non-hazardous glowing rings with chevrons)
  const gates: GateEntity[] = [];
  const chevronGeo = trackGeo(new THREE.ConeGeometry(1.1, 2.4, 4));
  chevronGeo.rotateX(-Math.PI / 2);

  level.gates.forEach((g, idx) => {
    const gateGroup = new THREE.Group();
    gateGroup.position.set(g.x, g.y, g.z);
    if (g.yaw) gateGroup.rotation.y = g.yaw;

    const ringGeo = trackGeo(new THREE.TorusGeometry(g.radius, 0.9, 12, 32));
    const ringMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 1.2,
        roughness: 0.25,
        metalness: 0.6,
        transparent: true,
        opacity: 0.9,
      }),
    );
    const ring = new THREE.Mesh(ringGeo, ringMat);
    gateGroup.add(ring);

    const innerRimGeo = trackGeo(new THREE.TorusGeometry(g.radius - 1.4, 0.22, 8, 32));
    const innerRimMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.6,
      }),
    );
    const innerRim = new THREE.Mesh(innerRimGeo, innerRimMat);
    gateGroup.add(innerRim);

    // 4 directional chevrons around ring
    const chevMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xd97706,
        emissiveIntensity: 0.8,
        roughness: 0.3,
      }),
    );
    for (let c = 0; c < 4; c++) {
      const angle = (c * Math.PI) / 2 + Math.PI / 4;
      const chev = new THREE.Mesh(chevronGeo, chevMat);
      chev.position.set(Math.cos(angle) * (g.radius + 1.8), Math.sin(angle) * (g.radius + 1.8), 0);
      gateGroup.add(chev);
    }

    group.add(gateGroup);
    gates.push({
      index: idx,
      position: new THREE.Vector3(g.x, g.y, g.z),
      radius: g.radius,
      cleared: false,
      mesh: gateGroup,
      ringMat,
    });
  });

  // 2. Floating Collectible Coins
  const coins: CoinEntity[] = [];
  const coinGeo = trackGeo(new THREE.CylinderGeometry(2.1, 2.1, 0.48, 20));
  coinGeo.rotateX(Math.PI / 2);
  const coinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xb45309,
      emissiveIntensity: 0.45,
      roughness: 0.2,
      metalness: 0.9,
    }),
  );

  let coinPhase = 0;
  for (const cluster of level.coinClusters) {
    for (let i = 0; i < cluster.count; i++) {
      const t = cluster.count > 1 ? i / (cluster.count - 1) : 0;
      const cx = cluster.x + (cluster.driftX ?? 0) * t;
      const cy = cluster.y + Math.sin(t * Math.PI) * (cluster.arcHeight ?? 0);
      const cz = cluster.z - i * cluster.spacingZ;

      const coinMesh = new THREE.Mesh(coinGeo, coinMat);
      coinMesh.position.set(cx, cy, cz);
      coinMesh.castShadow = false;
      group.add(coinMesh);

      coins.push({
        position: new THREE.Vector3(cx, cy, cz),
        baseY: cy,
        collected: false,
        mesh: coinMesh,
        phase: coinPhase++ * 0.55,
      });
    }
  }

  // 3. Pooled Particle System (Points)
  const MAX_PARTICLES = 180;
  const spriteTex = createParticleSpriteTexture();
  textures.push(spriteTex);

  const positions = new Float32Array(MAX_PARTICLES * 3);
  const colors = new Float32Array(MAX_PARTICLES * 3);
  const particleSlots: ParticleSlot[] = Array.from({ length: MAX_PARTICLES }, () => ({
    active: false,
    pos: new THREE.Vector3(),
    vel: new THREE.Vector3(),
    age: 0,
    maxAge: 0.8,
    size: 1,
    color: new THREE.Color(0xffffff),
  }));

  const particleGeo = trackGeo(new THREE.BufferGeometry());
  particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  particleGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const particleMat = trackMat(
    new THREE.PointsMaterial({
      size: 3.4,
      map: spriteTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );

  const particlePoints = new THREE.Points(particleGeo, particleMat);
  particlePoints.frustumCulled = false;
  group.add(particlePoints);

  let nextSlot = 0;
  const spawnParticle = (
    origin: THREE.Vector3,
    vel: THREE.Vector3,
    colorHex: number,
    maxAge: number,
  ) => {
    const slot = particleSlots[nextSlot];
    nextSlot = (nextSlot + 1) % MAX_PARTICLES;
    slot.active = true;
    slot.pos.copy(origin);
    slot.vel.copy(vel);
    slot.age = 0;
    slot.maxAge = maxAge;
    slot.color.setHex(colorHex);
  };

  const _tmpVel = new THREE.Vector3();

  const spawnBurst = (origin: THREE.Vector3, colorHex: number, count = 18) => {
    for (let i = 0; i < count; i++) {
      _tmpVel.set(
        (Math.random() - 0.5) * 28,
        (Math.random() - 0.5) * 24,
        (Math.random() - 0.5) * 28,
      );
      spawnParticle(origin, _tmpVel, colorHex, 0.55 + Math.random() * 0.35);
    }
  };

  const spawnTrail = (origin: THREE.Vector3, colorHex: number) => {
    _tmpVel.set((Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 1.4);
    spawnParticle(origin, _tmpVel, colorHex, 0.65);
  };

  const activeColor = new THREE.Color('#22d3ee');
  const nextColor = new THREE.Color('#38bdf8');
  const clearedColor = new THREE.Color('#10b981');

  const update = (dt: number, elapsed: number, activeGateIdx: number) => {
    // Animate coins
    for (let i = 0; i < coins.length; i++) {
      const c = coins[i];
      if (c.collected) continue;
      c.mesh.rotation.y = elapsed * 2.4 + c.phase;
      c.mesh.position.y = c.baseY + Math.sin(elapsed * 2.2 + c.phase) * 0.65;
      c.position.y = c.mesh.position.y;
    }

    // Highlight active gate
    for (let i = 0; i < gates.length; i++) {
      const g = gates[i];
      if (g.cleared) {
        g.ringMat.color.copy(clearedColor);
        g.ringMat.emissive.copy(clearedColor);
        g.ringMat.emissiveIntensity = 0.6;
        g.ringMat.opacity = 0.32;
      } else if (i === activeGateIdx) {
        g.ringMat.color.setHex(0xfbbf24);
        g.ringMat.emissive.setHex(0xf59e0b);
        g.ringMat.emissiveIntensity = 1.65;
        g.ringMat.opacity = 0.96;
      } else {
        g.ringMat.color.copy(nextColor);
        g.ringMat.emissive.copy(activeColor);
        g.ringMat.emissiveIntensity = 0.95;
        g.ringMat.opacity = 0.72;
      }
    }

    // Update particles
    const posAttr = particleGeo.attributes.position as THREE.BufferAttribute;
    const colAttr = particleGeo.attributes.color as THREE.BufferAttribute;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const slot = particleSlots[i];
      if (!slot.active) {
        posAttr.setXYZ(i, 0, -9999, 0);
        continue;
      }
      slot.age += dt;
      if (slot.age >= slot.maxAge) {
        slot.active = false;
        posAttr.setXYZ(i, 0, -9999, 0);
        continue;
      }
      slot.pos.addScaledVector(slot.vel, dt);
      slot.vel.multiplyScalar(Math.max(0, 1 - 1.8 * dt));
      const fade = 1 - slot.age / slot.maxAge;
      posAttr.setXYZ(i, slot.pos.x, slot.pos.y, slot.pos.z);
      colAttr.setXYZ(i, slot.color.r * fade, slot.color.g * fade, slot.color.b * fade);
    }
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
  };

  return {
    group,
    gates,
    coins,
    spawnBurst,
    spawnTrail,
    update,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
