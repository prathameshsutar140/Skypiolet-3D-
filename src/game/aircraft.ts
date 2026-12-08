import * as THREE from 'three';
import { createAircraftPanelBumpTexture, createPropellerBlurTexture } from './textures';
import { LiverySpec, PlaneModelId } from './types';

export interface BuiltAircraft {
  root: THREE.Group;
  propellers: THREE.Object3D[];
  leftAileron: THREE.Object3D;
  rightAileron: THREE.Object3D;
  elevator: THREE.Object3D;
  rudder: THREE.Object3D;
  gearBottomOffset: number; // distance from aircraft origin (0,0,0) down to bottom of tires
  wingTipLeft: THREE.Object3D;
  wingTipRight: THREE.Object3D;
  tailTip: THREE.Object3D;
  dispose: () => void;
}

function makeWingShape(spanHalf: number, rootChord: number, tipChord: number, sweepBack: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(0, -rootChord * 0.5);
  s.lineTo(spanHalf, -tipChord * 0.5 + sweepBack);
  s.lineTo(spanHalf, tipChord * 0.5 + sweepBack);
  s.lineTo(0, rootChord * 0.5);
  s.closePath();
  return s;
}

function makeFinShape(height: number, baseChord: number, tipChord: number, sweep: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(baseChord, 0);
  s.lineTo(sweep + tipChord, height);
  s.lineTo(sweep, height);
  s.closePath();
  return s;
}

export function buildAircraft(
  modelId: PlaneModelId,
  livery: LiverySpec,
  isSoftwareGl: boolean,
  maxAnisotropy = 4,
): BuiltAircraft {
  const root = new THREE.Group();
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

  const panelBumpTex = createAircraftPanelBumpTexture(maxAnisotropy);
  const propBlurTex = createPropellerBlurTexture();
  textures.push(panelBumpTex, propBlurTex);

  // Materials with realistic panel-line bump & clearcoat contrast
  const bodyMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(livery.primary),
      roughness: 0.24,
      metalness: 0.16,
      clearcoat: 0.85,
      clearcoatRoughness: 0.14,
      bumpMap: panelBumpTex,
      bumpScale: 0.012,
    }),
  );

  const secondaryMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(livery.secondary),
      roughness: 0.26,
      metalness: 0.24,
      clearcoat: 0.65,
      clearcoatRoughness: 0.18,
      bumpMap: panelBumpTex,
      bumpScale: 0.01,
    }),
  );

  const accentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(livery.accent),
      roughness: 0.22,
      metalness: 0.55,
    }),
  );

  const metalMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xdbe4ef,
      roughness: 0.16,
      metalness: 0.94,
      clearcoat: 0.4,
    }),
  );

  const darkMetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.45,
      metalness: 0.78,
    }),
  );

  const cockpitInteriorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.82,
      metalness: 0.12,
    }),
  );

  const pilotHelmetMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xf8fafc,
      roughness: 0.2,
      metalness: 0.1,
      clearcoat: 0.8,
    }),
  );

  const tireMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0b101b,
      roughness: 0.92,
      metalness: 0.04,
    }),
  );

  const canopyMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd,
      roughness: 0.06,
      metalness: 0.08,
      transmission: isSoftwareGl ? 0 : 0.78,
      transparent: true,
      opacity: isSoftwareGl ? 0.5 : 0.88,
      ior: 1.5,
      thickness: 0.35,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      depthWrite: false,
    }),
  );

  const navRedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 1.8,
      roughness: 0.25,
    }),
  );

  const navGreenMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x22c55e,
      emissiveIntensity: 1.8,
      roughness: 0.25,
    }),
  );

  const strobeWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfef9c3,
      emissiveIntensity: 2.0,
      roughness: 0.2,
    }),
  );

  const propellers: THREE.Object3D[] = [];

  const createPropeller = (scale = 1): THREE.Group => {
    const propGroup = new THREE.Group();
    const spinnerGeo = trackGeo(new THREE.ConeGeometry(0.24 * scale, 0.52 * scale, 20));
    spinnerGeo.rotateX(-Math.PI / 2);
    const spinner = new THREE.Mesh(spinnerGeo, metalMat);
    spinner.position.z = -0.17 * scale;
    spinner.castShadow = true;
    propGroup.add(spinner);

    // Chrome base collar
    const collarGeo = trackGeo(new THREE.CylinderGeometry(0.24 * scale, 0.25 * scale, 0.09 * scale, 20));
    collarGeo.rotateX(Math.PI / 2);
    const collar = new THREE.Mesh(collarGeo, accentMat);
    collar.position.z = 0.06 * scale;
    propGroup.add(collar);

    const bladeGeo = trackGeo(new THREE.BoxGeometry(0.13 * scale, 1.9 * scale, 0.035 * scale));
    const blade1 = new THREE.Mesh(bladeGeo, darkMetalMat);
    blade1.rotation.y = 0.24;
    propGroup.add(blade1);

    const blade2 = new THREE.Mesh(bladeGeo, darkMetalMat);
    blade2.rotation.z = Math.PI / 2;
    blade2.rotation.x = 0.24;
    propGroup.add(blade2);

    // Realistic radial prop motion blur disc
    const discGeo = trackGeo(new THREE.CircleGeometry(1.02 * scale, 28));
    const discMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: propBlurTex,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const disc = new THREE.Mesh(discGeo, discMat);
    disc.position.z = -0.02 * scale;
    propGroup.add(disc);

    return propGroup;
  };

  // Fuselage Lathe profile
  const fuseProfile: THREE.Vector2[] =
    modelId === 'kestrel'
      ? [
          new THREE.Vector2(0.0, -3.15),
          new THREE.Vector2(0.27, -2.88),
          new THREE.Vector2(0.46, -1.9),
          new THREE.Vector2(0.51, -0.3),
          new THREE.Vector2(0.42, 1.35),
          new THREE.Vector2(0.21, 2.72),
          new THREE.Vector2(0.08, 3.25),
          new THREE.Vector2(0.0, 3.3),
        ]
      : modelId === 'albatross'
        ? [
            new THREE.Vector2(0.0, -3.25),
            new THREE.Vector2(0.36, -2.98),
            new THREE.Vector2(0.58, -1.8),
            new THREE.Vector2(0.62, 0.2),
            new THREE.Vector2(0.46, 1.85),
            new THREE.Vector2(0.22, 3.12),
            new THREE.Vector2(0.08, 3.55),
            new THREE.Vector2(0.0, 3.6),
          ]
        : [
            new THREE.Vector2(0.0, -2.8),
            new THREE.Vector2(0.34, -2.52),
            new THREE.Vector2(0.52, -1.5),
            new THREE.Vector2(0.54, 0.1),
            new THREE.Vector2(0.38, 1.5),
            new THREE.Vector2(0.18, 2.7),
            new THREE.Vector2(0.06, 3.05),
            new THREE.Vector2(0.0, 3.1),
          ];

  const fuseGeo = trackGeo(new THREE.LatheGeometry(fuseProfile, 28));
  fuseGeo.rotateX(Math.PI / 2);
  const fuselage = new THREE.Mesh(fuseGeo, bodyMat);
  fuselage.scale.set(1.0, modelId === 'albatross' ? 0.98 : 1.06, 1.0);
  fuselage.castShadow = true;
  fuselage.receiveShadow = true;
  root.add(fuselage);

  // Racing stripe / cowling band
  const stripeGeo = trackGeo(
    new THREE.CylinderGeometry(
      modelId === 'albatross' ? 0.635 : 0.555,
      modelId === 'albatross' ? 0.59 : 0.51,
      1.65,
      24,
      1,
      true,
    ),
  );
  stripeGeo.rotateX(Math.PI / 2);
  const stripe = new THREE.Mesh(stripeGeo, secondaryMat);
  stripe.position.set(0, 0.02, -0.85);
  stripe.castShadow = true;
  root.add(stripe);

  // Nose intake scoop + dual exhaust stubs
  const scoopGeo = trackGeo(new THREE.BoxGeometry(0.34, 0.14, 0.5));
  const scoop = new THREE.Mesh(scoopGeo, darkMetalMat);
  scoop.position.set(0, -0.34, -2.15);
  root.add(scoop);

  const exhaustGeo = trackGeo(new THREE.CylinderGeometry(0.04, 0.05, 0.42, 8));
  exhaustGeo.rotateX(Math.PI * 0.42);
  [-0.3, 0.3].forEach((ex) => {
    const pipe = new THREE.Mesh(exhaustGeo, darkMetalMat);
    pipe.position.set(ex, -0.32, -1.65);
    root.add(pipe);
  });

  // Cockpit interior tub, glare shield, and pilot helmet silhouette
  const canopyZ = modelId === 'kestrel' ? -0.3 : -0.6;
  const canopyY = modelId === 'kestrel' ? 0.34 : 0.38;

  const tubGeo = trackGeo(new THREE.BoxGeometry(0.56, 0.22, 1.1));
  const tub = new THREE.Mesh(tubGeo, cockpitInteriorMat);
  tub.position.set(0, canopyY - 0.04, canopyZ);
  root.add(tub);

  const seatGeo = trackGeo(new THREE.BoxGeometry(0.34, 0.38, 0.14));
  const seat = new THREE.Mesh(seatGeo, cockpitInteriorMat);
  seat.position.set(0, canopyY + 0.14, canopyZ + 0.22);
  seat.rotation.x = -0.15;
  root.add(seat);

  const helmetGeo = trackGeo(new THREE.SphereGeometry(0.14, 14, 10));
  const helmet = new THREE.Mesh(helmetGeo, pilotHelmetMat);
  helmet.position.set(0, canopyY + 0.27, canopyZ + 0.1);
  root.add(helmet);

  const visorGeo = trackGeo(new THREE.SphereGeometry(0.142, 12, 8, -0.8, 1.6, 0.7, 0.8));
  const visor = new THREE.Mesh(visorGeo, darkMetalMat);
  visor.position.copy(helmet.position);
  visor.rotation.y = Math.PI;
  root.add(visor);

  // Canopy Glass + Frame
  const canopyGeo = trackGeo(
    new THREE.SphereGeometry(
      modelId === 'kestrel' ? 0.41 : 0.47,
      22,
      14,
      0,
      Math.PI * 2,
      0,
      Math.PI * 0.56,
    ),
  );
  const canopy = new THREE.Mesh(canopyGeo, canopyMat);
  canopy.scale.set(0.92, 0.95, modelId === 'kestrel' ? 2.1 : 1.85);
  canopy.position.set(0, canopyY, canopyZ);
  canopy.renderOrder = 2;
  root.add(canopy);

  const canopyBowGeo = trackGeo(new THREE.TorusGeometry(modelId === 'kestrel' ? 0.38 : 0.44, 0.025, 8, 18, Math.PI));
  const canopyBow = new THREE.Mesh(canopyBowGeo, darkMetalMat);
  canopyBow.position.set(0, canopyY + 0.03, canopyZ - 0.18);
  root.add(canopyBow);

  // Main Wings (beveled ExtrudeGeometry)
  const wingHalf = modelId === 'albatross' ? 4.8 : modelId === 'kestrel' ? 3.85 : 4.25;
  const rootChord = modelId === 'albatross' ? 1.55 : 1.4;
  const tipChord = modelId === 'kestrel' ? 0.68 : 0.9;
  const sweep = modelId === 'kestrel' ? 0.58 : 0.25;
  const wingY = modelId === 'cetus' ? 0.44 : modelId === 'albatross' ? 0.25 : -0.12;

  const wingShape = makeWingShape(wingHalf, rootChord, tipChord, sweep);
  const wingGeo = trackGeo(
    new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.11,
      bevelEnabled: true,
      bevelThickness: 0.045,
      bevelSize: 0.045,
      bevelSegments: 3,
    }),
  );
  wingGeo.rotateX(Math.PI / 2);

  const rightWing = new THREE.Mesh(wingGeo, bodyMat);
  rightWing.position.set(0, wingY + 0.05, -0.35);
  rightWing.rotation.z = modelId === 'kestrel' ? 0.04 : 0.025;
  rightWing.castShadow = true;
  rightWing.receiveShadow = true;
  root.add(rightWing);

  const leftWing = new THREE.Mesh(wingGeo, bodyMat);
  leftWing.scale.x = -1;
  leftWing.position.set(0, wingY + 0.05, -0.35);
  leftWing.rotation.z = -(modelId === 'kestrel' ? 0.04 : 0.025);
  leftWing.castShadow = true;
  leftWing.receiveShadow = true;
  root.add(leftWing);

  // High-wing bracing struts on Cetus Trainer
  if (modelId === 'cetus') {
    const braceGeo = trackGeo(new THREE.CylinderGeometry(0.03, 0.03, 2.05, 8));
    [-1, 1].forEach((side) => {
      const brace = new THREE.Mesh(braceGeo, metalMat);
      brace.position.set(side * 1.45, 0.05, -0.32);
      brace.rotation.z = side * 1.12;
      root.add(brace);
    });
  }

  // Wingtip accent bands & winglets
  const bandGeo = trackGeo(new THREE.BoxGeometry(1.1, 0.15, tipChord * 0.95));
  const rightBand = new THREE.Mesh(bandGeo, secondaryMat);
  rightBand.position.set(wingHalf * 0.72, wingY + 0.05, -0.35 + sweep * 0.72);
  root.add(rightBand);

  const leftBand = new THREE.Mesh(bandGeo, secondaryMat);
  leftBand.position.set(-wingHalf * 0.72, wingY + 0.05, -0.35 + sweep * 0.72);
  root.add(leftBand);

  // Animated Ailerons
  const aileronGeo = trackGeo(new THREE.BoxGeometry(wingHalf * 0.42, 0.06, 0.22));
  const leftAileron = new THREE.Mesh(aileronGeo, accentMat);
  leftAileron.position.set(-wingHalf * 0.62, wingY + 0.02, -0.35 + rootChord * 0.45 + sweep * 0.5);
  root.add(leftAileron);

  const rightAileron = new THREE.Mesh(aileronGeo, accentMat);
  rightAileron.position.set(wingHalf * 0.62, wingY + 0.02, -0.35 + rootChord * 0.45 + sweep * 0.5);
  root.add(rightAileron);

  // Pitot tube under left wing
  const pitotGeo = trackGeo(new THREE.CylinderGeometry(0.014, 0.018, 0.42, 6));
  pitotGeo.rotateX(Math.PI / 2);
  const pitot = new THREE.Mesh(pitotGeo, metalMat);
  pitot.position.set(-wingHalf * 0.45, wingY - 0.1, -0.95);
  root.add(pitot);

  // Wingtip Navigation Lights & Trail Anchors
  const tipLightGeo = trackGeo(new THREE.SphereGeometry(0.11, 10, 8));
  const wingTipLeft = new THREE.Mesh(tipLightGeo, navRedMat);
  wingTipLeft.position.set(-wingHalf - 0.05, wingY + 0.12, -0.35 + sweep);
  root.add(wingTipLeft);

  const wingTipRight = new THREE.Mesh(tipLightGeo, navGreenMat);
  wingTipRight.position.set(wingHalf + 0.05, wingY + 0.12, -0.35 + sweep);
  root.add(wingTipRight);

  // Tail Stabilizers
  const tailZ = modelId === 'albatross' ? 2.65 : 2.3;
  const hStabShape = makeWingShape(1.55, 0.75, 0.45, 0.28);
  const hStabGeo = trackGeo(
    new THREE.ExtrudeGeometry(hStabShape, {
      depth: 0.06,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.025,
      bevelSegments: 2,
    }),
  );
  hStabGeo.rotateX(Math.PI / 2);

  const hStabR = new THREE.Mesh(hStabGeo, secondaryMat);
  hStabR.position.set(0, 0.18, tailZ);
  hStabR.castShadow = true;
  root.add(hStabR);

  const hStabL = new THREE.Mesh(hStabGeo, secondaryMat);
  hStabL.scale.x = -1;
  hStabL.position.set(0, 0.18, tailZ);
  hStabL.castShadow = true;
  root.add(hStabL);

  const elevatorGeo = trackGeo(new THREE.BoxGeometry(2.6, 0.05, 0.2));
  const elevator = new THREE.Mesh(elevatorGeo, accentMat);
  elevator.position.set(0, 0.15, tailZ + 0.42);
  root.add(elevator);

  // Vertical Tail Fin
  const finShape = makeFinShape(1.35, 1.05, 0.48, 0.45);
  const finGeo = trackGeo(
    new THREE.ExtrudeGeometry(finShape, {
      depth: 0.07,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.025,
      bevelSegments: 2,
    }),
  );
  finGeo.rotateY(-Math.PI / 2);
  const fin = new THREE.Mesh(finGeo, secondaryMat);
  fin.position.set(0.035, 0.14, tailZ - 0.3);
  fin.castShadow = true;
  root.add(fin);

  const rudderGeo = trackGeo(new THREE.BoxGeometry(0.06, 1.0, 0.22));
  const rudder = new THREE.Mesh(rudderGeo, accentMat);
  rudder.position.set(0, 0.72, tailZ + 0.65);
  root.add(rudder);

  // Tail Beacon Strobe
  const tailBeacon = new THREE.Mesh(tipLightGeo, strobeWhiteMat);
  tailBeacon.scale.setScalar(0.8);
  tailBeacon.position.set(0, 1.52, tailZ + 0.35);
  root.add(tailBeacon);

  const tailTip = new THREE.Object3D();
  tailTip.position.set(0, 0.1, tailZ + 0.85);
  root.add(tailTip);

  // Engine Cowlings & Propellers
  if (modelId === 'albatross') {
    const nacelleGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.34, 1.45, 18));
    nacelleGeo.rotateX(Math.PI / 2);
    [-1.75, 1.75].forEach((nx) => {
      const nacelle = new THREE.Mesh(nacelleGeo, secondaryMat);
      nacelle.position.set(nx, wingY - 0.04, -0.82);
      nacelle.castShadow = true;
      root.add(nacelle);

      const prop = createPropeller(0.85);
      prop.position.set(nx, wingY - 0.04, -1.58);
      root.add(prop);
      propellers.push(prop);
    });
  } else {
    const prop = createPropeller(modelId === 'kestrel' ? 1.08 : 0.98);
    prop.position.set(0, 0, modelId === 'kestrel' ? -3.14 : -2.8);
    root.add(prop);
    propellers.push(prop);
  }

  // Tricycle Landing Gear (oleo struts, chrome collars, wheel hubs & tires)
  const gearY = -0.62;
  const wheelRadius = 0.21;
  const strutGeo = trackGeo(new THREE.CylinderGeometry(0.042, 0.036, 0.58, 10));
  const oleoGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 0.18, 10));
  const wheelGeo = trackGeo(new THREE.CylinderGeometry(wheelRadius, wheelRadius, 0.15, 18));
  wheelGeo.rotateZ(Math.PI / 2);
  const hubGeo = trackGeo(new THREE.CylinderGeometry(0.09, 0.09, 0.17, 14));
  hubGeo.rotateZ(Math.PI / 2);

  // Nose wheel
  const noseStrut = new THREE.Mesh(strutGeo, metalMat);
  noseStrut.position.set(0, -0.38, -1.7);
  noseStrut.rotation.x = 0.15;
  root.add(noseStrut);

  const noseWheel = new THREE.Mesh(wheelGeo, tireMat);
  noseWheel.position.set(0, gearY, -1.75);
  noseWheel.castShadow = true;
  root.add(noseWheel);

  const noseHub = new THREE.Mesh(hubGeo, metalMat);
  noseHub.position.copy(noseWheel.position);
  root.add(noseHub);

  // Main wheels
  [-0.82, 0.82].forEach((gx) => {
    const mainStrut = new THREE.Mesh(strutGeo, metalMat);
    mainStrut.position.set(gx * 0.78, -0.36, 0.15);
    mainStrut.rotation.z = gx > 0 ? 0.34 : -0.34;
    root.add(mainStrut);

    const oleo = new THREE.Mesh(oleoGeo, darkMetalMat);
    oleo.position.set(gx * 0.88, -0.49, 0.15);
    oleo.rotation.z = gx > 0 ? 0.34 : -0.34;
    root.add(oleo);

    const mainWheel = new THREE.Mesh(wheelGeo, tireMat);
    mainWheel.position.set(gx, gearY, 0.15);
    mainWheel.castShadow = true;
    root.add(mainWheel);

    const hub = new THREE.Mesh(hubGeo, metalMat);
    hub.position.copy(mainWheel.position);
    root.add(hub);
  });

  const gearBottomOffset = Math.abs(gearY - wheelRadius);

  return {
    root,
    propellers,
    leftAileron,
    rightAileron,
    elevator,
    rudder,
    gearBottomOffset,
    wingTipLeft,
    wingTipRight,
    tailTip,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
