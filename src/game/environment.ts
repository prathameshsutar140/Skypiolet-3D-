import * as THREE from 'three';
import {
  createRunwayTexture,
  createTerrainDetailTexture,
  createWaterNormalTexture,
} from './textures';
import { IslandPlacement, LevelConfig } from './types';

export interface BuiltEnvironment {
  group: THREE.Group;
  papiLights: THREE.MeshStandardMaterial[];
  update: (time: number, glideRatioError: number) => void;
  getTerrainHeightAt: (x: number, z: number) => number;
  dispose: () => void;
}

function pseudoNoise(x: number, z: number, seed: number): number {
  return (
    Math.sin(x * 0.045 + seed) * Math.cos(z * 0.042 - seed * 0.7) * 0.55 +
    Math.sin(x * 0.11 - seed * 1.3 + z * 0.09) * 0.28 +
    Math.cos(x * 0.021 + z * 0.023 + seed * 2.1) * 0.45
  );
}

export function computeIslandHeight(
  x: number,
  z: number,
  island: IslandPlacement,
): number {
  const dx = x - island.x;
  const dz = z - island.z;
  const dist = Math.sqrt(dx * dx + dz * dz);
  if (dist >= island.radius) return -4;

  const t = 1 - dist / island.radius;
  const baseDome = Math.pow(t, 1.45) * island.peakHeight;
  const ridge = (pseudoNoise(dx, dz, island.seed) * 0.5 + 0.5) * island.peakHeight * 0.35 * t;
  return baseDome + ridge - 1.5;
}

export function buildEnvironment(
  level: LevelConfig,
  maxAnisotropy: number,
  isSoftwareGl: boolean,
): BuiltEnvironment {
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

  // 1. Atmospheric Sky Dome Shader with Cirrus Wisps & Solar Scattering
  const skyGeo = trackGeo(new THREE.SphereGeometry(5400, 36, 24));
  const skyMat = trackMat(
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(level.skyZenith) },
        bottomColor: { value: new THREE.Color(level.skyHorizon) },
        sunDir: {
          value: new THREE.Vector3(
            Math.sin(THREE.MathUtils.degToRad(level.sunAzimuthDeg)),
            Math.sin(THREE.MathUtils.degToRad(level.sunElevationDeg)),
            -Math.cos(THREE.MathUtils.degToRad(level.sunAzimuthDeg)),
          ).normalize(),
        },
        uTime: { value: 0 },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 bottomColor;
        uniform vec3 sunDir;
        uniform float uTime;
        varying vec3 vWorldPos;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 col = mix(bottomColor, topColor, pow(h, 0.52));

          // High-altitude cirrus cloud wisps
          if (dir.y > 0.04) {
            vec2 skyUv = dir.xz / (dir.y + 0.18) * 1.4 + vec2(uTime * 0.004, uTime * 0.002);
            float c1 = noise(skyUv * 2.2);
            float c2 = noise(skyUv * 5.1 + vec2(3.1, 1.7));
            float cirrus = smoothstep(0.58, 0.88, c1 * 0.65 + c2 * 0.35);
            float horizonFade = smoothstep(0.04, 0.25, dir.y);
            col = mix(col, vec3(0.96, 0.98, 1.0), cirrus * horizonFade * 0.32);
          }

          // Solar halo & crisp sun disc
          float sunDot = max(dot(dir, normalize(sunDir)), 0.0);
          col += vec3(1.0, 0.93, 0.80) * pow(sunDot, 160.0) * 0.85;
          col += vec3(1.0, 0.90, 0.72) * pow(sunDot, 22.0) * 0.28;
          col += vec3(1.0, 0.84, 0.64) * pow(sunDot, 5.0) * 0.14;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  group.add(skyDome);

  // 2. Realistic Ocean with Tileable Wave Normal Map & Vertex Swell
  const oceanUniforms = { uTime: { value: 0 } };
  const waterNormalTex = createWaterNormalTexture(maxAnisotropy);
  textures.push(waterNormalTex);

  const oceanGeo = trackGeo(new THREE.PlaneGeometry(11500, 11500, 110, 110));
  oceanGeo.rotateX(-Math.PI / 2);

  const oceanMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(level.oceanColor),
      roughness: 0.12,
      metalness: 0.22,
      clearcoat: 0.9,
      clearcoatRoughness: 0.14,
      normalMap: waterNormalTex,
      normalScale: new THREE.Vector2(0.55, 0.55),
      envMapIntensity: 1.35,
    }),
  );

  if (!isSoftwareGl) {
    oceanMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = oceanUniforms.uTime;
      shader.vertexShader =
        `uniform float uTime;\n` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          float wave1 = sin(position.x * 0.022 + uTime * 1.15) * cos(position.z * 0.02 + uTime * 0.9) * 0.6;
          float wave2 = sin(position.x * 0.055 - uTime * 1.45 + position.z * 0.048) * 0.26;
          transformed.y += wave1 + wave2;
          `,
        );
    };
  }

  const ocean = new THREE.Mesh(oceanGeo, oceanMat);
  ocean.position.set(0, 0, -1000);
  ocean.receiveShadow = true;
  group.add(ocean);

  // Shallow Turquoise Lagoon Reef Glows around Islands
  const lagoonMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x2dd4bf,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    }),
  );
  const foamMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xecfeff,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    }),
  );

  // 3. Detailed Smooth-Shaded Tropical Islands & Multi-Frond Trees
  const terrainDetailTex = createTerrainDetailTexture(maxAnisotropy);
  textures.push(terrainDetailTex);

  const islandMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: terrainDetailTex,
      bumpMap: terrainDetailTex,
      bumpScale: 0.4,
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.02,
      flatShading: false,
    }),
  );

  const treePositions: { x: number; y: number; z: number; scale: number; tint: number }[] = [];

  for (const isl of level.islands) {
    // Shallow coastal turquoise lagoon shelf
    const lagoonGeo = trackGeo(new THREE.CircleGeometry(isl.radius * 1.24, 36));
    lagoonGeo.rotateX(-Math.PI / 2);
    const lagoon = new THREE.Mesh(lagoonGeo, lagoonMat);
    lagoon.position.set(isl.x, 0.06, isl.z);
    group.add(lagoon);

    const segs = 42;
    const geo = trackGeo(new THREE.PlaneGeometry(isl.radius * 2, isl.radius * 2, segs, segs));
    geo.rotateX(-Math.PI / 2);

    const posAttr = geo.attributes.position;
    const colors = new Float32Array(posAttr.count * 3);
    const cWetSand = new THREE.Color('#c9ad74');
    const cSand = new THREE.Color('#eed8a1');
    const cGrass = new THREE.Color('#349654');
    const cForest = new THREE.Color('#1d6338');
    const cRock = new THREE.Color('#64748b');
    const tmp = new THREE.Color();

    for (let i = 0; i < posAttr.count; i++) {
      const lx = posAttr.getX(i);
      const lz = posAttr.getZ(i);
      const wx = isl.x + lx;
      const wz = isl.z + lz;
      const h = computeIslandHeight(wx, wz, isl);
      posAttr.setY(i, h);

      if (h < 1.2) {
        tmp.copy(cWetSand);
      } else if (h < 4.2) {
        tmp.copy(cSand);
      } else if (h < isl.peakHeight * 0.44) {
        tmp.copy(cGrass).lerp(cForest, (h - 4.2) / (isl.peakHeight * 0.44));
      } else if (h < isl.peakHeight * 0.74) {
        tmp.copy(cForest).lerp(cRock, (h - isl.peakHeight * 0.44) / (isl.peakHeight * 0.3));
      } else {
        tmp.copy(cRock);
      }

      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mesh = new THREE.Mesh(geo, islandMat);
    mesh.position.set(isl.x, 0, isl.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    // Scatter trees along mid-slopes
    let placed = 0;
    let attempt = 0;
    while (placed < isl.trees && attempt < isl.trees * 6) {
      attempt++;
      const angle = (attempt * 2.39996 + isl.seed) % (Math.PI * 2);
      const r = isl.radius * (0.16 + ((attempt * 0.6180339) % 0.64));
      const tx = isl.x + Math.cos(angle) * r;
      const tz = isl.z + Math.sin(angle) * r;
      const ty = computeIslandHeight(tx, tz, isl);
      if (ty > 3.5 && ty < isl.peakHeight * 0.68) {
        treePositions.push({
          x: tx,
          y: ty - 0.35,
          z: tz,
          scale: 0.85 + ((attempt * 17) % 35) / 100,
          tint: ((attempt * 13) % 20) / 100,
        });
        placed++;
      }
    }
  }

  // Instanced Multi-Tiered Tropical Trees (Trunks + Layered Canopy)
  if (treePositions.length > 0) {
    const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.32, 0.65, 5.2, 7));
    trunkGeo.translate(0, 2.6, 0);
    const trunkMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x6b4f3a, roughness: 0.92, metalness: 0.02 }),
    );
    const crownLowerGeo = trackGeo(new THREE.IcosahedronGeometry(2.6, 1));
    crownLowerGeo.scale(1.15, 0.65, 1.15);
    crownLowerGeo.translate(0, 5.2, 0);

    const crownUpperGeo = trackGeo(new THREE.IcosahedronGeometry(1.9, 1));
    crownUpperGeo.scale(1.05, 0.72, 1.05);
    crownUpperGeo.translate(0.25, 6.4, -0.2);

    const crownMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.84 }),
    );

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
    const crownsLower = new THREE.InstancedMesh(crownLowerGeo, crownMat, treePositions.length);
    const crownsUpper = new THREE.InstancedMesh(crownUpperGeo, crownMat, treePositions.length);
    const dummy = new THREE.Object3D();
    const cBase = new THREE.Color('#247942');
    const cAlt = new THREE.Color('#3ca35c');
    const cMix = new THREE.Color();

    treePositions.forEach((tp, idx) => {
      dummy.position.set(tp.x, tp.y, tp.z);
      dummy.rotation.set(0, idx * 1.1, 0);
      dummy.scale.setScalar(tp.scale);
      dummy.updateMatrix();
      trunks.setMatrixAt(idx, dummy.matrix);
      crownsLower.setMatrixAt(idx, dummy.matrix);
      crownsUpper.setMatrixAt(idx, dummy.matrix);
      cMix.copy(cBase).lerp(cAlt, tp.tint * 4);
      crownsLower.setColorAt(idx, cMix);
      cMix.offsetHSL(0.01, 0.04, 0.05);
      crownsUpper.setColorAt(idx, cMix);
    });

    trunks.instanceMatrix.needsUpdate = true;
    crownsLower.instanceMatrix.needsUpdate = true;
    crownsUpper.instanceMatrix.needsUpdate = true;
    if (crownsLower.instanceColor) crownsLower.instanceColor.needsUpdate = true;
    if (crownsUpper.instanceColor) crownsUpper.instanceColor.needsUpdate = true;
    trunks.computeBoundingSphere();
    crownsLower.computeBoundingSphere();
    crownsUpper.computeBoundingSphere();
    crownsLower.castShadow = true;
    group.add(trunks, crownsLower, crownsUpper);
  }

  // 4. Destination Runway Island & Detailed Airport Complex
  const rw = level.runway;

  const rwLagoonGeo = trackGeo(new THREE.CircleGeometry(rw.islandRadius * 1.32, 48));
  rwLagoonGeo.rotateX(-Math.PI / 2);
  const rwLagoon = new THREE.Mesh(rwLagoonGeo, lagoonMat);
  rwLagoon.position.set(rw.x, 0.06, rw.z);
  group.add(rwLagoon);

  const rwFoamGeo = trackGeo(new THREE.RingGeometry(rw.islandRadius * 1.08, rw.islandRadius * 1.14, 48));
  rwFoamGeo.rotateX(-Math.PI / 2);
  const rwFoam = new THREE.Mesh(rwFoamGeo, foamMat);
  rwFoam.position.set(rw.x, 0.1, rw.z);
  group.add(rwFoam);

  const plateauGeo = trackGeo(
    new THREE.CylinderGeometry(rw.islandRadius * 0.78, rw.islandRadius, rw.y + 3, 44),
  );
  plateauGeo.translate(0, (rw.y + 3) * 0.5 - 3, 0);
  const plateauMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#348e4c',
      map: terrainDetailTex,
      bumpMap: terrainDetailTex,
      bumpScale: 0.25,
      roughness: 0.88,
      metalness: 0.02,
    }),
  );
  const plateau = new THREE.Mesh(plateauGeo, plateauMat);
  plateau.position.set(rw.x, 0, rw.z);
  plateau.receiveShadow = true;
  group.add(plateau);

  // Sandy coastal rim around runway island
  const beachGeo = trackGeo(new THREE.CylinderGeometry(rw.islandRadius * 0.98, rw.islandRadius * 1.12, 2.5, 44));
  beachGeo.translate(0, 0.25, 0);
  const beachMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#ebd59b', roughness: 0.92, metalness: 0 }),
  );
  const beach = new THREE.Mesh(beachGeo, beachMat);
  beach.position.set(rw.x, 0, rw.z);
  beach.receiveShadow = true;
  group.add(beach);

  // Concrete apron pad under runway + side taxiway ramp
  const apronGeo = trackGeo(new THREE.BoxGeometry(rw.width + 20, 0.4, rw.length + 38));
  const apronMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.84, metalness: 0.06 }),
  );
  const apron = new THREE.Mesh(apronGeo, apronMat);
  apron.position.set(rw.x, rw.y - 0.16, rw.z);
  apron.receiveShadow = true;
  group.add(apron);

  const taxiwayGeo = trackGeo(new THREE.BoxGeometry(36, 0.36, 62));
  const taxiway = new THREE.Mesh(taxiwayGeo, apronMat);
  taxiway.position.set(rw.x + rw.width * 0.5 + 18, rw.y - 0.14, rw.z + 20);
  taxiway.receiveShadow = true;
  group.add(taxiway);

  // Runway Surface with procedural markings
  const runwayTex = createRunwayTexture(maxAnisotropy);
  textures.push(runwayTex);
  const runwayGeo = trackGeo(new THREE.PlaneGeometry(rw.width, rw.length));
  runwayGeo.rotateX(-Math.PI / 2);
  const runwayMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: runwayTex,
      roughness: 0.68,
      metalness: 0.1,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const runwayMesh = new THREE.Mesh(runwayGeo, runwayMat);
  runwayMesh.position.set(rw.x, rw.y + 0.05, rw.z);
  runwayMesh.receiveShadow = true;
  group.add(runwayMesh);

  // Runway Edge Lights
  const edgeCount = 28;
  const edgeGeo = trackGeo(new THREE.SphereGeometry(0.62, 10, 8));
  const edgeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 2.0,
      roughness: 0.2,
    }),
  );
  const edgeLights = new THREE.InstancedMesh(edgeGeo, edgeMat, edgeCount);
  const edgeDummy = new THREE.Object3D();
  let edgeIdx = 0;
  for (let i = 0; i < edgeCount / 2; i++) {
    const t = i / (edgeCount / 2 - 1);
    const lz = rw.z + rw.length * 0.5 - t * rw.length;
    [-1, 1].forEach((side) => {
      edgeDummy.position.set(rw.x + side * (rw.width * 0.5 + 2.5), rw.y + 0.45, lz);
      edgeDummy.updateMatrix();
      edgeLights.setMatrixAt(edgeIdx++, edgeDummy.matrix);
    });
  }
  edgeLights.instanceMatrix.needsUpdate = true;
  edgeLights.computeBoundingSphere();
  group.add(edgeLights);

  // Sequential Approach Lead-In Strobe Lights ("Rabbit Lights" pointing to threshold)
  const rabbitMats: THREE.MeshStandardMaterial[] = [];
  const rabbitGeo = trackGeo(new THREE.SphereGeometry(0.85, 10, 8));
  for (let i = 0; i < 6; i++) {
    const mat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe0f2fe,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.5,
      }),
    );
    const bulb = new THREE.Mesh(rabbitGeo, mat);
    bulb.position.set(rw.x, rw.y + 1.1, rw.z + rw.length * 0.5 + 22 + i * 24);
    group.add(bulb);
    rabbitMats.push(mat);
  }

  // Approach PAPI Lights
  const papiLights: THREE.MeshStandardMaterial[] = [];
  const papiBoxGeo = trackGeo(new THREE.BoxGeometry(2.6, 1.4, 1.6));
  const papiHousingMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, metalness: 0.4 }),
  );
  const papiBulbGeo = trackGeo(new THREE.SphereGeometry(0.75, 10, 8));
  for (let i = 0; i < 4; i++) {
    const px = rw.x - rw.width * 0.5 - 8 - i * 3.8;
    const pz = rw.z + rw.length * 0.5 - 38;
    const housing = new THREE.Mesh(papiBoxGeo, papiHousingMat);
    housing.position.set(px, rw.y + 0.7, pz);
    group.add(housing);

    const bulbMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xffffff,
        emissiveIntensity: 2.0,
      }),
    );
    const bulb = new THREE.Mesh(papiBulbGeo, bulbMat);
    bulb.position.set(px, rw.y + 1.4, pz);
    group.add(bulb);
    papiLights.push(bulbMat);
  }

  // Control Tower + Rotating Radar + Hangar + Windsock
  const towerX = rw.x + rw.width * 0.5 + 34;
  const towerZ = rw.z - 25;
  const towerBaseGeo = trackGeo(new THREE.CylinderGeometry(4.5, 6.2, 22, 12));
  towerBaseGeo.translate(0, 11, 0);
  const towerBaseMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.65, metalness: 0.1 }),
  );
  const towerBase = new THREE.Mesh(towerBaseGeo, towerBaseMat);
  towerBase.position.set(towerX, rw.y, towerZ);
  towerBase.castShadow = true;
  group.add(towerBase);

  const cabGeo = trackGeo(new THREE.CylinderGeometry(7.2, 5.2, 5.2, 12));
  cabGeo.translate(0, 24.2, 0);
  const cabMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x0ea5e9,
      roughness: 0.1,
      metalness: 0.7,
      clearcoat: 1.0,
    }),
  );
  const cab = new THREE.Mesh(cabGeo, cabMat);
  cab.position.set(towerX, rw.y, towerZ);
  group.add(cab);

  const roofGeo = trackGeo(new THREE.ConeGeometry(8.2, 3.2, 12));
  roofGeo.translate(0, 28.4, 0);
  const roofMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.4 }),
  );
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.set(towerX, rw.y, towerZ);
  group.add(roof);

  // Rotating Airport Radar Dish
  const radarGroup = new THREE.Group();
  radarGroup.position.set(towerX, rw.y + 30.8, towerZ);
  const radarBarGeo = trackGeo(new THREE.BoxGeometry(4.4, 0.8, 0.5));
  const radarMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3, metalness: 0.7 }),
  );
  const radarBar = new THREE.Mesh(radarBarGeo, radarMat);
  radarGroup.add(radarBar);
  group.add(radarGroup);

  // Windsock Pole near Threshold
  const poleGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.22, 8, 8));
  poleGeo.translate(0, 4, 0);
  const pole = new THREE.Mesh(poleGeo, towerBaseMat);
  pole.position.set(rw.x - rw.width * 0.5 - 10, rw.y, rw.z + rw.length * 0.42);
  group.add(pole);

  const sockGeo = trackGeo(new THREE.ConeGeometry(0.85, 3.8, 10, 1, true));
  sockGeo.rotateZ(Math.PI / 2);
  sockGeo.translate(1.9, 0, 0);
  const sockMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf97316,
      roughness: 0.75,
      side: THREE.DoubleSide,
    }),
  );
  const windsock = new THREE.Mesh(sockGeo, sockMat);
  windsock.position.set(rw.x - rw.width * 0.5 - 10, rw.y + 7.6, rw.z + rw.length * 0.42);
  group.add(windsock);

  // Hangar
  const hangarGeo = trackGeo(new THREE.BoxGeometry(26, 12, 32));
  hangarGeo.translate(0, 6, 0);
  const hangarMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.52, metalness: 0.35 }),
  );
  const hangar = new THREE.Mesh(hangarGeo, hangarMat);
  hangar.position.set(towerX + 6, rw.y, towerZ + 48);
  hangar.castShadow = true;
  group.add(hangar);

  const hangarRoofGeo = trackGeo(new THREE.CylinderGeometry(13, 13, 32, 20, 1, false, 0, Math.PI));
  hangarRoofGeo.rotateZ(Math.PI / 2);
  hangarRoofGeo.rotateY(Math.PI / 2);
  const hangarRoof = new THREE.Mesh(hangarRoofGeo, roofMat);
  hangarRoof.position.set(towerX + 6, rw.y + 12, towerZ + 48);
  group.add(hangarRoof);

  // 5. Soft Sunlit Cloud Clusters
  const cloudGroup = new THREE.Group();
  const cloudPuffGeo = trackGeo(new THREE.IcosahedronGeometry(1, 2));
  const posC = cloudPuffGeo.attributes.position;
  const colC = new Float32Array(posC.count * 3);
  const cTop = new THREE.Color('#ffffff');
  const cBot = new THREE.Color('#cbd5e1');
  const cTmp = new THREE.Color();
  for (let i = 0; i < posC.count; i++) {
    const ny = THREE.MathUtils.clamp((posC.getY(i) + 1) * 0.5, 0, 1);
    cTmp.copy(cBot).lerp(cTop, ny);
    colC[i * 3] = cTmp.r;
    colC[i * 3 + 1] = cTmp.g;
    colC[i * 3 + 2] = cTmp.b;
  }
  cloudPuffGeo.setAttribute('color', new THREE.BufferAttribute(colC, 3));

  const cloudMat = trackMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.96,
      metalness: 0.0,
      transparent: true,
      opacity: 0.9,
    }),
  );

  const puffPerCloud = 5;
  const puffCount = level.cloudCount * puffPerCloud;
  const cloudMesh = new THREE.InstancedMesh(cloudPuffGeo, cloudMat, puffCount);
  const cloudDummy = new THREE.Object3D();
  const cloudBasePositions: { x: number; y: number; z: number; sx: number; sy: number; sz: number; speed: number }[] = [];

  for (let c = 0; c < level.cloudCount; c++) {
    const cx = Math.sin(c * 73.1 + 1.2) * 1200;
    const cy = 148 + ((c * 37) % 125);
    const cz = 120 - (c / level.cloudCount) * 2650;
    const speed = 2.2 + (c % 5) * 0.8;
    for (let p = 0; p < puffPerCloud; p++) {
      const ox = (p - 2) * 14 + Math.sin(c + p) * 6;
      const oy = (p === 2 ? 5.5 : p === 1 || p === 3 ? 2 : -1.5) + Math.cos(c * p) * 2.5;
      const oz = Math.cos(c * 2 + p) * 11;
      const sx = 17 + ((c + p) % 4) * 6;
      const sy = 9.5 + ((c + p) % 3) * 3.5;
      const sz = 16 + ((c + p) % 4) * 5;
      cloudBasePositions.push({ x: cx + ox, y: cy + oy, z: cz + oz, sx, sy, sz, speed });
      cloudDummy.position.set(cx + ox, cy + oy, cz + oz);
      cloudDummy.scale.set(sx, sy, sz);
      cloudDummy.updateMatrix();
      cloudMesh.setMatrixAt(c * puffPerCloud + p, cloudDummy.matrix);
    }
  }
  cloudMesh.instanceMatrix.needsUpdate = true;
  cloudMesh.frustumCulled = false;
  cloudGroup.add(cloudMesh);
  group.add(cloudGroup);

  const getTerrainHeightAt = (x: number, z: number): number => {
    const rdx = x - rw.x;
    const rdz = z - rw.z;
    const rDist = Math.sqrt(rdx * rdx + rdz * rdz);
    if (rDist <= rw.islandRadius * 0.8) {
      return rw.y;
    }
    if (rDist <= rw.islandRadius * 1.05) {
      const t = 1 - (rDist - rw.islandRadius * 0.8) / (rw.islandRadius * 0.25);
      return t * rw.y;
    }

    let maxH = 0;
    for (const isl of level.islands) {
      const h = computeIslandHeight(x, z, isl);
      if (h > maxH) maxH = h;
    }
    return maxH;
  };

  const colorRed = new THREE.Color('#ef4444');
  const colorWhite = new THREE.Color('#ffffff');

  const update = (time: number, glideRatioError: number) => {
    oceanUniforms.uTime.value = time;
    skyMat.uniforms.uTime.value = time;

    // Scroll ocean normal map subtly for sparkling wave motion
    waterNormalTex.offset.set(time * 0.018, time * 0.012);

    // Rotate airport radar & flutter windsock
    radarGroup.rotation.y = time * 1.4;
    const windAngle = level.crosswindX >= 0 ? 0.15 : Math.PI - 0.15;
    windsock.rotation.y = windAngle + Math.sin(time * 4.2) * 0.14;

    // Sequential approach lead-in strobe lights (from outer toward threshold)
    const activeRabbit = 5 - (Math.floor(time * 8) % 6);
    for (let i = 0; i < rabbitMats.length; i++) {
      rabbitMats[i].emissiveIntensity = i === activeRabbit ? 3.5 : 0.35;
    }

    // Gentle cloud drift
    for (let i = 0; i < cloudBasePositions.length; i++) {
      const cp = cloudBasePositions[i];
      const wrappedX = ((cp.x + time * cp.speed + 1300) % 2600) - 1300;
      cloudDummy.position.set(wrappedX, cp.y, cp.z);
      cloudDummy.scale.set(cp.sx, cp.sy, cp.sz);
      cloudDummy.updateMatrix();
      cloudMesh.setMatrixAt(i, cloudDummy.matrix);
    }
    cloudMesh.instanceMatrix.needsUpdate = true;

    // Update 4 PAPI lights
    const whiteCount =
      glideRatioError > 14
        ? 4
        : glideRatioError > 5
          ? 3
          : glideRatioError > -5
            ? 2
            : glideRatioError > -14
              ? 1
              : 0;
    for (let i = 0; i < 4; i++) {
      const isWhite = i < whiteCount;
      const mat = papiLights[i];
      mat.color.copy(isWhite ? colorWhite : colorRed);
      mat.emissive.copy(isWhite ? colorWhite : colorRed);
    }
  };

  return {
    group,
    papiLights,
    update,
    getTerrainHeightAt,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
