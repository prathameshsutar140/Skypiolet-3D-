import * as THREE from 'three';
import { LevelConfig, LineOptions } from './types';

const MAX_TRAIL_PTS = 88;

export interface FlightLinesSystem {
  group: THREE.Group;
  applyOptions: (options: LineOptions) => void;
  pushTrailSample: (leftTip: THREE.Vector3, rightTip: THREE.Vector3, tailTip: THREE.Vector3) => void;
  resetTrails: () => void;
  update: (time: number) => void;
  dispose: () => void;
}

export function buildFlightLines(level: LevelConfig, initialOptions: LineOptions): FlightLinesSystem {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // --- 1. Route Guide Curve (Start -> Gates -> Runway Touchdown) ---
  const rw = level.runway;
  const routePoints: THREE.Vector3[] = [
    new THREE.Vector3(level.startPos.x, level.startPos.y - 2, level.startPos.z - 25),
    ...level.gates.map((g) => new THREE.Vector3(g.x, g.y, g.z)),
    new THREE.Vector3(rw.x, rw.y + 18, rw.z + rw.length * 0.5 + 90),
    new THREE.Vector3(rw.x, rw.y + 4, rw.z + rw.length * 0.25),
  ];
  const routeCurve = new THREE.CatmullRomCurve3(routePoints);
  const sampledPts = routeCurve.getPoints(160);

  // Dashed Route Line
  const dashedRouteGeo = trackGeo(new THREE.BufferGeometry().setFromPoints(sampledPts));
  const dashedRouteMat = trackMat(
    new THREE.LineDashedMaterial({
      color: 0x38bdf8,
      dashSize: 16,
      gapSize: 10,
      transparent: true,
      opacity: 0.85,
    }),
  );
  const dashedRouteLine = new THREE.Line(dashedRouteGeo, dashedRouteMat);
  dashedRouteLine.computeLineDistances();
  group.add(dashedRouteLine);

  // Solid Glowing Ribbon Tube
  const solidRouteGeo = trackGeo(new THREE.TubeGeometry(routeCurve, 140, 0.52, 6, false));
  const solidRouteMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    }),
  );
  const solidRouteMesh = new THREE.Mesh(solidRouteGeo, solidRouteMat);
  group.add(solidRouteMesh);

  // Beacon Chevrons along Route
  const beaconCount = 34;
  const beaconGeo = trackGeo(new THREE.ConeGeometry(1.3, 3.2, 4));
  beaconGeo.rotateX(-Math.PI / 2);
  const beaconMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.88,
    }),
  );
  const beaconMesh = new THREE.InstancedMesh(beaconGeo, beaconMat, beaconCount);
  const dummy = new THREE.Object3D();
  const tangent = new THREE.Vector3();
  const upVec = new THREE.Vector3(0, 1, 0);
  const lookTarget = new THREE.Vector3();

  for (let i = 0; i < beaconCount; i++) {
    const t = (i + 0.5) / beaconCount;
    const pt = routeCurve.getPointAt(t);
    routeCurve.getTangentAt(t, tangent);
    dummy.position.copy(pt);
    lookTarget.copy(pt).add(tangent);
    dummy.up.copy(upVec);
    dummy.lookAt(lookTarget);
    dummy.updateMatrix();
    beaconMesh.setMatrixAt(i, dummy.matrix);
  }
  beaconMesh.instanceMatrix.needsUpdate = true;
  beaconMesh.computeBoundingSphere();
  group.add(beaconMesh);

  // --- 2. Landing Approach / ILS Guide Lines ---
  const approachGroup = new THREE.Group();
  const corridorGroup = new THREE.Group();
  const centerlineGroup = new THREE.Group();

  const thresholdZ = rw.z + rw.length * 0.5;
  const farApproachZ = thresholdZ + 920;
  const glideSlopeTan = Math.tan(THREE.MathUtils.degToRad(5.2));
  const farGlideY = rw.y + (farApproachZ - thresholdZ) * glideSlopeTan;

  // Centerline Extension (along runway heading on approach)
  const centerPts = [
    new THREE.Vector3(rw.x, rw.y + 0.5, rw.z + rw.length * 0.25),
    new THREE.Vector3(rw.x, rw.y + 1.2, thresholdZ),
    new THREE.Vector3(rw.x, farGlideY, farApproachZ),
  ];
  const centerGeo = trackGeo(new THREE.BufferGeometry().setFromPoints(centerPts));
  const centerMat = trackMat(
    new THREE.LineDashedMaterial({
      color: 0xf59e0b,
      dashSize: 18,
      gapSize: 10,
      transparent: true,
      opacity: 0.9,
    }),
  );
  const centerLine = new THREE.Line(centerGeo, centerMat);
  centerLine.computeLineDistances();
  centerlineGroup.add(centerLine);

  // ILS Corridor Left & Right Boundary Lines + Vertical Approach Brackets
  const halfCorridor = rw.width * 0.48;
  const sideMat = trackMat(
    new THREE.LineBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.62,
    }),
  );

  [-1, 1].forEach((side) => {
    const boundaryPts = [
      new THREE.Vector3(rw.x + side * halfCorridor, rw.y + 0.8, thresholdZ),
      new THREE.Vector3(rw.x + side * (halfCorridor * 2.4), farGlideY + 12, farApproachZ),
    ];
    const bGeo = trackGeo(new THREE.BufferGeometry().setFromPoints(boundaryPts));
    corridorGroup.add(new THREE.Line(bGeo, sideMat));

    const lowerPts = [
      new THREE.Vector3(rw.x + side * halfCorridor, rw.y + 0.6, thresholdZ),
      new THREE.Vector3(rw.x + side * (halfCorridor * 2.4), Math.max(2, farGlideY - 14), farApproachZ),
    ];
    const lGeo = trackGeo(new THREE.BufferGeometry().setFromPoints(lowerPts));
    corridorGroup.add(new THREE.Line(lGeo, sideMat));
  });

  // Approach Guide Brackets along final 720m
  const bracketMat = trackMat(
    new THREE.LineBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.48,
    }),
  );
  [160, 340, 520, 720].forEach((dist) => {
    const z = thresholdZ + dist;
    const t = dist / 920;
    const cy = rw.y + dist * glideSlopeTan;
    const hw = THREE.MathUtils.lerp(halfCorridor, halfCorridor * 2.4, t);
    const hh = THREE.MathUtils.lerp(5, 13, t);
    const framePts = [
      new THREE.Vector3(rw.x - hw, cy - hh, z),
      new THREE.Vector3(rw.x + hw, cy - hh, z),
      new THREE.Vector3(rw.x + hw, cy + hh, z),
      new THREE.Vector3(rw.x - hw, cy + hh, z),
      new THREE.Vector3(rw.x - hw, cy - hh, z),
    ];
    const fGeo = trackGeo(new THREE.BufferGeometry().setFromPoints(framePts));
    corridorGroup.add(new THREE.Line(fGeo, bracketMat));
  });

  approachGroup.add(centerlineGroup);
  approachGroup.add(corridorGroup);
  group.add(approachGroup);

  // --- 3. Wingtip & Tail Trail Lines (Dynamic Ring-Buffer Lines) ---
  const trailsGroup = new THREE.Group();
  group.add(trailsGroup);

  interface TrailLineBuffer {
    line: THREE.Line;
    positions: Float32Array;
    colors: Float32Array;
    points: THREE.Vector3[];
    baseColor: THREE.Color;
  }

  const createTrailBuffer = (hex: number): TrailLineBuffer => {
    const positions = new Float32Array(MAX_TRAIL_PTS * 3);
    const colors = new Float32Array(MAX_TRAIL_PTS * 3);
    const geo = trackGeo(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = trackMat(
      new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.85,
      }),
    );
    const line = new THREE.Line(geo, mat);
    line.frustumCulled = false;
    trailsGroup.add(line);

    return {
      line,
      positions,
      colors,
      points: [],
      baseColor: new THREE.Color(hex),
    };
  };

  const leftTrail = createTrailBuffer(0xf8fafc);
  const rightTrail = createTrailBuffer(0xf8fafc);
  const centerTrail = createTrailBuffer(0xf59e0b);

  let currentOptions: LineOptions = { ...initialOptions };

  const syncTrailGeometry = (trail: TrailLineBuffer) => {
    const n = trail.points.length;
    if (n < 2) {
      trail.line.visible = false;
      return;
    }
    trail.line.visible = true;
    const posAttr = trail.line.geometry.attributes.position as THREE.BufferAttribute;
    const colAttr = trail.line.geometry.attributes.color as THREE.BufferAttribute;

    for (let i = 0; i < MAX_TRAIL_PTS; i++) {
      const ptIdx = Math.min(i, n - 1);
      const pt = trail.points[ptIdx];
      const fade = i < n ? i / Math.max(1, n - 1) : 1;
      posAttr.setXYZ(i, pt.x, pt.y, pt.z);
      colAttr.setXYZ(
        i,
        trail.baseColor.r * fade,
        trail.baseColor.g * fade,
        trail.baseColor.b * fade,
      );
    }
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
    trail.line.geometry.setDrawRange(0, n);
  };

  const resetTrails = () => {
    leftTrail.points.length = 0;
    rightTrail.points.length = 0;
    centerTrail.points.length = 0;
    leftTrail.line.visible = false;
    rightTrail.line.visible = false;
    centerTrail.line.visible = false;
  };

  const applyOptions = (options: LineOptions) => {
    currentOptions = { ...options };

    // Route Line
    dashedRouteLine.visible = options.routeLine === 'dashed';
    solidRouteMesh.visible = options.routeLine === 'solid';
    beaconMesh.visible = options.routeLine === 'beacons';

    // Approach Line
    approachGroup.visible = options.approachLine !== 'off';
    centerlineGroup.visible = options.approachLine !== 'off';
    corridorGroup.visible = options.approachLine === 'ils-corridor';

    // Trail Line Colors & Visibility
    if (options.trailLine === 'off') {
      trailsGroup.visible = false;
      resetTrails();
    } else {
      trailsGroup.visible = true;
      if (options.trailLine === 'ribbon') {
        leftTrail.baseColor.setHex(0xe0f2fe);
        rightTrail.baseColor.setHex(0xe0f2fe);
        centerTrail.baseColor.setHex(0xf59e0b);
      } else if (options.trailLine === 'contrail') {
        leftTrail.baseColor.setHex(0xffffff);
        rightTrail.baseColor.setHex(0xffffff);
        centerTrail.points.length = 0;
        centerTrail.line.visible = false;
      } else if (options.trailLine === 'aerobatic') {
        leftTrail.baseColor.setHex(0xfbbf24);
        rightTrail.baseColor.setHex(0x38bdf8);
        centerTrail.baseColor.setHex(0xf43f5e);
      }
    }
  };

  applyOptions(initialOptions);

  const pushTrailSample = (
    leftTip: THREE.Vector3,
    rightTip: THREE.Vector3,
    tailTip: THREE.Vector3,
  ) => {
    if (currentOptions.trailLine === 'off') return;

    const pushTo = (trail: TrailLineBuffer, pt: THREE.Vector3) => {
      if (trail.points.length >= MAX_TRAIL_PTS) {
        trail.points.shift();
      }
      trail.points.push(pt.clone());
      syncTrailGeometry(trail);
    };

    pushTo(leftTrail, leftTip);
    pushTo(rightTrail, rightTip);
    if (currentOptions.trailLine === 'ribbon' || currentOptions.trailLine === 'aerobatic') {
      pushTo(centerTrail, tailTip);
    }
  };

  const update = (time: number) => {
    if (solidRouteMesh.visible) {
      solidRouteMat.opacity = 0.34 + Math.sin(time * 2.5) * 0.08;
    }
    if (beaconMesh.visible) {
      beaconMat.opacity = 0.72 + Math.sin(time * 3.2) * 0.18;
    }
  };

  return {
    group,
    applyOptions,
    pushTrailSample,
    resetTrails,
    update,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
