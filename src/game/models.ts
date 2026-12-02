import * as THREE from 'three';

export interface PatrolVehicleRig {
  group: THREE.Group;
  wheels: THREE.Group[];
  lidarSpinner: THREE.Group;
  thrusterLeft: THREE.Mesh;
  thrusterRight: THREE.Mesh;
  hullMaterial: THREE.MeshStandardMaterial;
  driverDoorPivot: THREE.Group;
  driverSeatAnchor: THREE.Object3D;
  driverDoorStandAnchor: THREE.Object3D;
  passengerDoorStandAnchor: THREE.Object3D;
  setDoorOpenAmount: (amount: number) => void;
  setHeadlights?: (on: boolean) => void;
  dispose: () => void;
}

/**
 * Builds a grounded multi-part composite Patrol Interceptor vehicle pivoted at bottom-center (y=0).
 * Includes articulated driver-side door pivot, cabin driver seat + steering column, and wheel/thruster rigs.
 */
export function createPatrolInterceptor(contactShadowMap: THREE.CanvasTexture): PatrolVehicleRig {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];

  // Materials with >=0.25 roughness/metalness contrast between adjacent parts
  const hullMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.24,
    metalness: 0.84,
  });
  const carbonTrimMat = new THREE.MeshStandardMaterial({
    color: 0x161b24,
    roughness: 0.82,
    metalness: 0.12,
  });
  const canopyMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.08,
    metalness: 0.15,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    transparent: true,
    opacity: 0.56,
  });
  const seatMat = new THREE.MeshStandardMaterial({
    color: 0x1e2430,
    roughness: 0.78,
    metalness: 0.08,
  });
  const alloyMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.22,
    metalness: 0.92,
  });
  const accentCyanMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    emissive: 0x0284c7,
    emissiveIntensity: 1.6,
    roughness: 0.25,
    metalness: 0.1,
  });
  const headLightMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xe0f2fe,
    emissiveIntensity: 1.7,
    roughness: 0.2,
    metalness: 0.1,
  });
  const tailAmberMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 1.5,
    roughness: 0.25,
    metalness: 0.1,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x11141a,
    roughness: 0.88,
    metalness: 0.04,
  });
  disposables.push(
    hullMat,
    carbonTrimMat,
    canopyMat,
    seatMat,
    alloyMat,
    accentCyanMat,
    headLightMat,
    tailAmberMat,
    tireMat
  );

  // 1. Primary Silhouette: Sculpted Beveled Chassis (ExtrudeGeometry)
  const hullShape = new THREE.Shape();
  hullShape.moveTo(-2.15, 0.22);
  hullShape.lineTo(1.75, 0.22);
  hullShape.lineTo(2.25, 0.52);
  hullShape.lineTo(1.9, 0.82);
  hullShape.lineTo(0.85, 0.95);
  hullShape.lineTo(-1.35, 0.98);
  hullShape.lineTo(-2.2, 0.72);
  hullShape.closePath();

  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 1.68,
    bevelEnabled: true,
    bevelThickness: 0.1,
    bevelSize: 0.08,
    bevelSegments: 2,
  });
  hullGeo.center();
  hullGeo.rotateY(-Math.PI / 2);
  disposables.push(hullGeo);

  const hullMesh = new THREE.Mesh(hullGeo, hullMat);
  hullMesh.position.y = 0.72;
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  group.add(hullMesh);

  // 2. Lower Carbon Splitter & Skid Plate
  const splitterGeo = new THREE.BoxGeometry(1.94, 0.16, 4.42);
  disposables.push(splitterGeo);
  const splitter = new THREE.Mesh(splitterGeo, carbonTrimMat);
  splitter.position.set(0, 0.36, 0.02);
  splitter.castShadow = true;
  group.add(splitter);

  // 3. Cabin Roof, Glass Pillars & Interior Cockpit (Driver Seat + Steering Wheel)
  const roofGeo = new THREE.BoxGeometry(1.34, 0.09, 1.54);
  const glassGeo = new THREE.BoxGeometry(1.38, 0.38, 1.98);
  const seatBackGeo = new THREE.BoxGeometry(0.46, 0.56, 0.12);
  const seatCushionGeo = new THREE.BoxGeometry(0.46, 0.1, 0.44);
  const wheelGeo = new THREE.TorusGeometry(0.14, 0.022, 8, 16);
  disposables.push(roofGeo, glassGeo, seatBackGeo, seatCushionGeo, wheelGeo);

  const roofMesh = new THREE.Mesh(roofGeo, hullMat);
  roofMesh.position.set(0, 1.44, -0.26);
  roofMesh.castShadow = true;
  group.add(roofMesh);

  const canopy = new THREE.Mesh(glassGeo, canopyMat);
  canopy.position.set(0, 1.22, -0.22);
  group.add(canopy);

  // Interior Driver Seat (+X left side when facing +Z) & Passenger Seat
  [0.34, -0.34].forEach((sx) => {
    const cushion = new THREE.Mesh(seatCushionGeo, seatMat);
    cushion.position.set(sx, 0.58, -0.18);
    const back = new THREE.Mesh(seatBackGeo, seatMat);
    back.position.set(sx, 0.88, -0.4);
    back.rotation.x = -0.18;
    group.add(cushion, back);
  });

  // Driver Steering Wheel
  const steeringWheel = new THREE.Mesh(wheelGeo, carbonTrimMat);
  steeringWheel.position.set(0.34, 0.94, 0.32);
  steeringWheel.rotation.x = 0.42;
  group.add(steeringWheel);

  // Articulated Driver-Side Hinged Door (+X side)
  const driverDoorPivot = new THREE.Group();
  driverDoorPivot.position.set(0.84, 0.62, 0.48); // Front hinge pillar on left side

  const doorLowerGeo = new THREE.BoxGeometry(0.1, 0.48, 1.12);
  const doorFrameTopGeo = new THREE.BoxGeometry(0.06, 0.06, 0.98);
  const doorPillarGeo = new THREE.BoxGeometry(0.06, 0.36, 0.08);
  const mirrorGeo = new THREE.BoxGeometry(0.14, 0.08, 0.1);
  disposables.push(doorLowerGeo, doorFrameTopGeo, doorPillarGeo, mirrorGeo);

  const doorLower = new THREE.Mesh(doorLowerGeo, hullMat);
  doorLower.position.set(0, 0.12, -0.56);
  doorLower.castShadow = true;

  const doorTrim = new THREE.Mesh(doorFrameTopGeo, carbonTrimMat);
  doorTrim.position.set(-0.02, 0.72, -0.56);

  const doorPillarB = new THREE.Mesh(doorPillarGeo, carbonTrimMat);
  doorPillarB.position.set(-0.02, 0.54, -1.04);

  const doorMirror = new THREE.Mesh(mirrorGeo, carbonTrimMat);
  doorMirror.position.set(0.09, 0.42, -0.1);

  driverDoorPivot.add(doorLower, doorTrim, doorPillarB, doorMirror);
  group.add(driverDoorPivot);

  // Seat & Door Stand Anchors (local space)
  const driverSeatAnchor = new THREE.Object3D();
  driverSeatAnchor.position.set(0.34, 0.08, -0.14);
  group.add(driverSeatAnchor);

  const driverDoorStandAnchor = new THREE.Object3D();
  driverDoorStandAnchor.position.set(1.62, 0, -0.15);
  group.add(driverDoorStandAnchor);

  const passengerDoorStandAnchor = new THREE.Object3D();
  passengerDoorStandAnchor.position.set(-1.62, 0, -0.15);
  group.add(passengerDoorStandAnchor);

  // Canopy roof rack spine
  const spineGeo = new THREE.BoxGeometry(0.46, 0.08, 1.48);
  disposables.push(spineGeo);
  const spine = new THREE.Mesh(spineGeo, alloyMat);
  spine.position.set(0, 1.5, -0.25);
  group.add(spine);

  // 4. Accent Detail: Front LED Lightbar
  const headBarGeo = new THREE.BoxGeometry(1.66, 0.09, 0.12);
  disposables.push(headBarGeo);
  const headBar = new THREE.Mesh(headBarGeo, headLightMat);
  headBar.position.set(0, 0.68, 2.24);
  group.add(headBar);

  // 5. Rear Spoiler Wing & Support Pylons
  const wingGeo = new THREE.BoxGeometry(1.92, 0.08, 0.44);
  const pylonGeo = new THREE.BoxGeometry(0.08, 0.28, 0.24);
  disposables.push(wingGeo, pylonGeo);
  const wing = new THREE.Mesh(wingGeo, carbonTrimMat);
  wing.position.set(0, 1.26, -1.96);
  wing.castShadow = true;
  group.add(wing);

  [-0.62, 0.62].forEach((px) => {
    const pylon = new THREE.Mesh(pylonGeo, alloyMat);
    pylon.position.set(px, 1.12, -1.94);
    group.add(pylon);
  });

  // 6 & 7. Twin Rear Turbine Exhaust Pods (LatheGeometry)
  const podProfile = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.18, 0),
    new THREE.Vector2(0.22, 0.16),
    new THREE.Vector2(0.16, 0.44),
    new THREE.Vector2(0.09, 0.44),
  ];
  const podGeo = new THREE.LatheGeometry(podProfile, 16);
  podGeo.rotateX(-Math.PI / 2);
  const thrusterCoreGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.08, 12);
  thrusterCoreGeo.rotateX(Math.PI / 2);
  disposables.push(podGeo, thrusterCoreGeo);

  const podLeft = new THREE.Mesh(podGeo, alloyMat);
  podLeft.position.set(-0.46, 0.56, -2.02);
  group.add(podLeft);

  const podRight = new THREE.Mesh(podGeo, alloyMat);
  podRight.position.set(0.46, 0.56, -2.02);
  group.add(podRight);

  const thrusterLeft = new THREE.Mesh(thrusterCoreGeo, tailAmberMat);
  thrusterLeft.position.set(-0.46, 0.56, -2.26);
  group.add(thrusterLeft);

  const thrusterRight = new THREE.Mesh(thrusterCoreGeo, tailAmberMat);
  thrusterRight.position.set(0.46, 0.56, -2.26);
  group.add(thrusterRight);

  // 8. Roof Telemetry LiDAR Spinner
  const lidarSpinner = new THREE.Group();
  lidarSpinner.position.set(0, 1.6, -0.35);
  const lidarPodGeo = new THREE.CylinderGeometry(0.17, 0.21, 0.14, 16);
  const lidarEyeGeo = new THREE.BoxGeometry(0.24, 0.06, 0.08);
  disposables.push(lidarPodGeo, lidarEyeGeo);
  const lidarPod = new THREE.Mesh(lidarPodGeo, carbonTrimMat);
  const lidarEye = new THREE.Mesh(lidarEyeGeo, accentCyanMat);
  lidarEye.position.z = 0.14;
  lidarSpinner.add(lidarPod, lidarEye);
  group.add(lidarSpinner);

  // 9. Four Articulated Wheel Assemblies (tire + alloy hub + glowing brake ring)
  const tireGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.3, 20);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.32, 12);
  rimGeo.rotateZ(Math.PI / 2);
  const calRingGeo = new THREE.TorusGeometry(0.2, 0.025, 8, 16);
  calRingGeo.rotateY(Math.PI / 2);
  disposables.push(tireGeo, rimGeo, calRingGeo);

  const wheelPositions: [number, number, number][] = [
    [-1.02, 0.42, 1.38],
    [1.02, 0.42, 1.38],
    [-1.02, 0.42, -1.36],
    [1.02, 0.42, -1.36],
  ];

  const wheels: THREE.Group[] = [];
  wheelPositions.forEach(([wx, wy, wz]) => {
    const wGroup = new THREE.Group();
    wGroup.position.set(wx, wy, wz);
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, alloyMat);
    const cal = new THREE.Mesh(calRingGeo, accentCyanMat);
    cal.position.x = wx > 0 ? 0.12 : -0.12;
    wGroup.add(tire, rim, cal);
    group.add(wGroup);
    wheels.push(wGroup);
  });

  // 10. Grounded Soft Radial Contact Shadow Plane
  const shadowGeo = new THREE.PlaneGeometry(3.2, 5.4);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowMap,
    transparent: true,
    depthWrite: false,
    opacity: 0.62,
  });
  disposables.push(shadowGeo, shadowMat);
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.y = 0.025;
  group.add(contactShadow);

  const setDoorOpenAmount = (amount: number) => {
    const clamped = Math.max(0, Math.min(1, amount));
    // Negative rotation around Y swings rear of driver door outward toward +X
    driverDoorPivot.rotation.y = -clamped * 1.12;
  };

  const setHeadlights = (on: boolean) => {
    headLightMat.emissiveIntensity = on ? 2.4 : 0.15;
  };

  return {
    group,
    wheels,
    lidarSpinner,
    thrusterLeft,
    thrusterRight,
    hullMaterial: hullMat,
    driverDoorPivot,
    driverSeatAnchor,
    driverDoorStandAnchor,
    passengerDoorStandAnchor,
    setDoorOpenAmount,
    setHeadlights,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

/**
 * Builds the Apex GT Supercar — a sleek low-slung red metallic coastal coupe with articulated driver door.
 */
export function createStreetSupercar(contactShadowMap: THREE.CanvasTexture): PatrolVehicleRig {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];

  const hullMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.18,
    metalness: 0.88,
  });
  const carbonMat = new THREE.MeshStandardMaterial({
    color: 0x11151d,
    roughness: 0.78,
    metalness: 0.15,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b1220,
    roughness: 0.06,
    metalness: 0.18,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.58,
  });
  const alloyMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.2,
    metalness: 0.94,
  });
  const headLightMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfef08a,
    emissiveIntensity: 1.9,
    roughness: 0.15,
    metalness: 0.1,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 1.8,
    roughness: 0.2,
    metalness: 0.1,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x0f1218,
    roughness: 0.88,
    metalness: 0.04,
  });
  disposables.push(hullMat, carbonMat, glassMat, alloyMat, headLightMat, tailMat, tireMat);

  // Wedge coupe body
  const shape = new THREE.Shape();
  shape.moveTo(-2.15, 0.2);
  shape.lineTo(1.88, 0.2);
  shape.lineTo(2.26, 0.44);
  shape.lineTo(1.65, 0.74);
  shape.lineTo(0.42, 0.88);
  shape.lineTo(-1.42, 0.92);
  shape.lineTo(-2.18, 0.68);
  shape.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 1.76,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  bodyGeo.center();
  bodyGeo.rotateY(-Math.PI / 2);
  disposables.push(bodyGeo);

  const hullMesh = new THREE.Mesh(bodyGeo, hullMat);
  hullMesh.position.y = 0.62;
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  group.add(hullMesh);

  // Splitter & Roof
  const splitterGeo = new THREE.BoxGeometry(1.98, 0.1, 4.5);
  const roofGeo = new THREE.BoxGeometry(1.36, 0.08, 1.38);
  const glassGeo = new THREE.BoxGeometry(1.38, 0.32, 1.82);
  const seatGeo = new THREE.BoxGeometry(0.46, 0.52, 0.42);
  const wheelGeo = new THREE.TorusGeometry(0.13, 0.02, 8, 14);
  disposables.push(splitterGeo, roofGeo, glassGeo, seatGeo, wheelGeo);

  const splitter = new THREE.Mesh(splitterGeo, carbonMat);
  splitter.position.set(0, 0.28, 0.02);
  group.add(splitter);

  const roof = new THREE.Mesh(roofGeo, carbonMat);
  roof.position.set(0, 1.24, -0.22);
  roof.castShadow = true;
  group.add(roof);

  const canopy = new THREE.Mesh(glassGeo, glassMat);
  canopy.position.set(0, 1.06, -0.2);
  group.add(canopy);

  [0.34, -0.34].forEach((sx) => {
    const seat = new THREE.Mesh(seatGeo, carbonMat);
    seat.position.set(sx, 0.66, -0.24);
    group.add(seat);
  });
  const steeringWheel = new THREE.Mesh(wheelGeo, carbonMat);
  steeringWheel.position.set(0.34, 0.84, 0.28);
  steeringWheel.rotation.x = 0.42;
  group.add(steeringWheel);

  // Articulated Driver Door (+X)
  const driverDoorPivot = new THREE.Group();
  driverDoorPivot.position.set(0.86, 0.55, 0.46);
  const doorGeo = new THREE.BoxGeometry(0.09, 0.44, 1.1);
  const mirrorGeo = new THREE.BoxGeometry(0.14, 0.07, 0.09);
  disposables.push(doorGeo, mirrorGeo);
  const doorMesh = new THREE.Mesh(doorGeo, hullMat);
  doorMesh.position.set(0, 0.1, -0.55);
  doorMesh.castShadow = true;
  const mirror = new THREE.Mesh(mirrorGeo, carbonMat);
  mirror.position.set(0.08, 0.36, -0.08);
  driverDoorPivot.add(doorMesh, mirror);
  group.add(driverDoorPivot);

  const driverSeatAnchor = new THREE.Object3D();
  driverSeatAnchor.position.set(0.34, 0.04, -0.14);
  const driverDoorStandAnchor = new THREE.Object3D();
  driverDoorStandAnchor.position.set(1.62, 0, -0.15);
  const passengerDoorStandAnchor = new THREE.Object3D();
  passengerDoorStandAnchor.position.set(-1.62, 0, -0.15);
  group.add(driverSeatAnchor, driverDoorStandAnchor, passengerDoorStandAnchor);

  // Twin Headlights & Rear Tail Lightbar + Spoiler
  const hlGeo = new THREE.BoxGeometry(0.38, 0.08, 0.1);
  const tailGeo = new THREE.BoxGeometry(1.72, 0.08, 0.1);
  const wingGeo = new THREE.BoxGeometry(1.94, 0.06, 0.36);
  const exhaustGeo = new THREE.CylinderGeometry(0.07, 0.08, 0.12, 10);
  exhaustGeo.rotateX(Math.PI / 2);
  disposables.push(hlGeo, tailGeo, wingGeo, exhaustGeo);

  [-0.66, 0.66].forEach((hx) => {
    const hl = new THREE.Mesh(hlGeo, headLightMat);
    hl.position.set(hx, 0.54, 2.24);
    group.add(hl);
  });
  const tailStrip = new THREE.Mesh(tailGeo, tailMat);
  tailStrip.position.set(0, 0.72, -2.18);
  group.add(tailStrip);

  const wing = new THREE.Mesh(wingGeo, carbonMat);
  wing.position.set(0, 1.06, -2.02);
  wing.castShadow = true;
  group.add(wing);

  const thrusterLeft = new THREE.Mesh(exhaustGeo, tailMat);
  thrusterLeft.position.set(-0.48, 0.36, -2.22);
  const thrusterRight = new THREE.Mesh(exhaustGeo, tailMat);
  thrusterRight.position.set(0.48, 0.36, -2.22);
  group.add(thrusterLeft, thrusterRight);

  // Hidden dummy spinner to preserve unified PatrolVehicleRig interface cleanly
  const lidarSpinner = new THREE.Group();
  lidarSpinner.visible = false;
  group.add(lidarSpinner);

  // Wheels
  const tireGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.32, 20);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.27, 0.27, 0.33, 12);
  rimGeo.rotateZ(Math.PI / 2);
  disposables.push(tireGeo, rimGeo);

  const wheels: THREE.Group[] = [];
  [
    [-1.02, 0.4, 1.38],
    [1.02, 0.4, 1.38],
    [-1.02, 0.4, -1.36],
    [1.02, 0.4, -1.36],
  ].forEach(([wx, wy, wz]) => {
    const wg = new THREE.Group();
    wg.position.set(wx, wy, wz);
    const t = new THREE.Mesh(tireGeo, tireMat);
    t.castShadow = true;
    const r = new THREE.Mesh(rimGeo, alloyMat);
    wg.add(t, r);
    group.add(wg);
    wheels.push(wg);
  });

  const shadowGeo = new THREE.PlaneGeometry(3.2, 5.2);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowMap,
    transparent: true,
    depthWrite: false,
    opacity: 0.62,
  });
  disposables.push(shadowGeo, shadowMat);
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.y = 0.025;
  group.add(contactShadow);

  return {
    group,
    wheels,
    lidarSpinner,
    thrusterLeft,
    thrusterRight,
    hullMaterial: hullMat,
    driverDoorPivot,
    driverSeatAnchor,
    driverDoorStandAnchor,
    passengerDoorStandAnchor,
    setDoorOpenAmount: (amount: number) => {
      driverDoorPivot.rotation.y = -Math.max(0, Math.min(1, amount)) * 1.12;
    },
    setHeadlights: (on: boolean) => {
      headLightMat.emissiveIntensity = on ? 2.6 : 0.15;
    },
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

export interface PolicePursuitRig {
  group: THREE.Group;
  wheels: THREE.Group[];
  cabinOfficers: THREE.Group;
  setSirenPhase: (t: number) => void;
  setWrecked: (wrecked: boolean) => void;
  dispose: () => void;
}

/**
 * Builds an active Metro PD Police Cruiser with alternating red/blue roof beacons,
 * translucent windows showing seated officers inside, and charred wreck transition.
 */
export function createPolicePursuitUnit(contactShadowMap: THREE.CanvasTexture): PolicePursuitRig {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];

  const navyMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.5 });
  const doorWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.3, metalness: 0.3 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e293b,
    roughness: 0.12,
    metalness: 0.2,
    transparent: true,
    opacity: 0.42,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x11141a, roughness: 0.88, metalness: 0.05 });
  const officerSuitMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.72, metalness: 0.1 });
  const officerSkinMat = new THREE.MeshStandardMaterial({ color: 0xd4a373, roughness: 0.65 });
  const redBeaconMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  const blueBeaconMat = new THREE.MeshStandardMaterial({
    color: 0x3b82f6,
    emissive: 0x2563eb,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  disposables.push(
    navyMat,
    doorWhiteMat,
    glassMat,
    tireMat,
    officerSuitMat,
    officerSkinMat,
    redBeaconMat,
    blueBeaconMat
  );

  const hullGeo = new THREE.BoxGeometry(1.9, 0.62, 4.35);
  const doorBandGeo = new THREE.BoxGeometry(1.94, 0.56, 1.65);
  const cabinGeo = new THREE.BoxGeometry(1.52, 0.52, 2.05);
  const beaconGeo = new THREE.BoxGeometry(0.55, 0.14, 0.26);
  const pushBarGeo = new THREE.BoxGeometry(1.4, 0.34, 0.18);
  const officerTorsoGeo = new THREE.BoxGeometry(0.42, 0.44, 0.26);
  const officerHeadGeo = new THREE.SphereGeometry(0.14, 8, 8);
  const officerCapGeo = new THREE.CylinderGeometry(0.15, 0.16, 0.08, 8);
  disposables.push(
    hullGeo,
    doorBandGeo,
    cabinGeo,
    beaconGeo,
    pushBarGeo,
    officerTorsoGeo,
    officerHeadGeo,
    officerCapGeo
  );

  const hull = new THREE.Mesh(hullGeo, navyMat);
  hull.position.y = 0.66;
  hull.castShadow = true;
  const doorBand = new THREE.Mesh(doorBandGeo, doorWhiteMat);
  doorBand.position.set(0, 0.66, -0.05);
  const cabin = new THREE.Mesh(cabinGeo, glassMat);
  cabin.position.set(0, 1.2, -0.15);
  const roofCap = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.08, 1.9), doorWhiteMat);
  disposables.push(roofCap.geometry);
  roofCap.position.set(0, 1.48, -0.15);
  const pushBar = new THREE.Mesh(pushBarGeo, navyMat);
  pushBar.position.set(0, 0.56, 2.24);

  const redLight = new THREE.Mesh(beaconGeo, redBeaconMat);
  redLight.position.set(-0.29, 1.58, -0.12);
  const blueLight = new THREE.Mesh(beaconGeo, blueBeaconMat);
  blueLight.position.set(0.29, 1.58, -0.12);

  // Two seated Metro PD Officers visible inside cruiser cabin while driving
  const cabinOfficers = new THREE.Group();
  [-0.36, 0.36].forEach((ox) => {
    const oGrp = new THREE.Group();
    oGrp.position.set(ox, 1.0, 0.02);
    const torso = new THREE.Mesh(officerTorsoGeo, officerSuitMat);
    torso.position.y = 0.05;
    const head = new THREE.Mesh(officerHeadGeo, officerSkinMat);
    head.position.y = 0.34;
    const cap = new THREE.Mesh(officerCapGeo, officerSuitMat);
    cap.position.y = 0.44;
    oGrp.add(torso, head, cap);
    cabinOfficers.add(oGrp);
  });

  group.add(hull, doorBand, cabin, roofCap, pushBar, redLight, blueLight, cabinOfficers);

  const tireGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.28, 14);
  tireGeo.rotateZ(Math.PI / 2);
  disposables.push(tireGeo);
  const wheels: THREE.Group[] = [];
  [
    [-0.95, 0.38, 1.35],
    [0.95, 0.38, 1.35],
    [-0.95, 0.38, -1.35],
    [0.95, 0.38, -1.35],
  ].forEach(([wx, wy, wz]) => {
    const wg = new THREE.Group();
    wg.position.set(wx, wy, wz);
    wg.add(new THREE.Mesh(tireGeo, tireMat));
    group.add(wg);
    wheels.push(wg);
  });

  const shadowGeo = new THREE.PlaneGeometry(3.0, 5.2);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowMap,
    transparent: true,
    depthWrite: false,
    opacity: 0.55,
  });
  disposables.push(shadowGeo, shadowMat);
  const sh = new THREE.Mesh(shadowGeo, shadowMat);
  sh.position.y = 0.03;
  group.add(sh);

  let isWrecked = false;

  return {
    group,
    wheels,
    cabinOfficers,
    setSirenPhase: (t: number) => {
      if (isWrecked) {
        redBeaconMat.emissiveIntensity = 0;
        blueBeaconMat.emissiveIntensity = 0;
        return;
      }
      const pulse = Math.sin(t * 14) > 0;
      redBeaconMat.emissiveIntensity = pulse ? 3.2 : 0.25;
      blueBeaconMat.emissiveIntensity = pulse ? 0.25 : 3.2;
    },
    setWrecked: (wrecked: boolean) => {
      isWrecked = wrecked;
      if (wrecked) {
        navyMat.color.setHex(0x18181b);
        doorWhiteMat.color.setHex(0x27272a);
        glassMat.opacity = 0.72;
        glassMat.color.setHex(0x09090b);
        redBeaconMat.emissiveIntensity = 0;
        blueBeaconMat.emissiveIntensity = 0;
      } else {
        navyMat.color.setHex(0x0f172a);
        doorWhiteMat.color.setHex(0xf1f5f9);
        glassMat.opacity = 0.42;
        glassMat.color.setHex(0x1e293b);
      }
    },
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

/**
 * Builds an enterable open-bay architectural landmark (Respray Garage / Hospital / Precinct / Bank)
 * pivoted at y=0 with open front entrance facing +Z.
 */
export function createEnterableServiceBay(
  kind: 'garage' | 'hospital' | 'precinct' | 'bank',
  geometriesToTrack: THREE.BufferGeometry[],
  materialsToTrack: THREE.Material[]
): THREE.Group {
  const group = new THREE.Group();
  const wallColor =
    kind === 'hospital'
      ? 0xe2e8f0
      : kind === 'precinct'
      ? 0x1e293b
      : kind === 'bank'
      ? 0x334155
      : 0x27272a;
  const accentHex =
    kind === 'hospital'
      ? 0x10b981
      : kind === 'precinct'
      ? 0x3b82f6
      : kind === 'bank'
      ? 0xf59e0b
      : 0xf97316;

  const wallMat = new THREE.MeshStandardMaterial({
    color: wallColor,
    roughness: 0.72,
    metalness: 0.18,
  });
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.55,
    metalness: 0.25,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 1.5,
    roughness: 0.25,
    metalness: 0.2,
  });
  materialsToTrack.push(wallMat, floorMat, accentMat);

  const track = <T extends THREE.BufferGeometry>(g: T): T => {
    geometriesToTrack.push(g);
    return g;
  };

  // Floor pad (16 x 16)
  const pad = new THREE.Mesh(track(new THREE.BoxGeometry(16, 0.24, 16)), floorMat);
  pad.position.y = 0.12;
  pad.receiveShadow = true;
  group.add(pad);

  // Back wall
  const backWall = new THREE.Mesh(track(new THREE.BoxGeometry(16, 6.2, 0.8)), wallMat);
  backWall.position.set(0, 3.1, -7.6);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  group.add(backWall);

  // Left & Right side walls (leaving wide open front bay facing +Z!)
  [-7.6, 7.6].forEach((sx) => {
    const sideWall = new THREE.Mesh(track(new THREE.BoxGeometry(0.8, 6.2, 16)), wallMat);
    sideWall.position.set(sx, 3.1, 0);
    sideWall.castShadow = true;
    sideWall.receiveShadow = true;
    group.add(sideWall);
  });

  // Roof deck & Glowing Sign Marquee Strip over open bay
  const roof = new THREE.Mesh(track(new THREE.BoxGeometry(16.4, 0.65, 16.4)), wallMat);
  roof.position.set(0, 6.45, 0);
  roof.castShadow = true;
  group.add(roof);

  const marquee = new THREE.Mesh(track(new THREE.BoxGeometry(13.8, 0.45, 0.4)), accentMat);
  marquee.position.set(0, 5.9, 8.1);
  group.add(marquee);

  // Interior Service Pad Ring
  const padRing = new THREE.Mesh(track(new THREE.TorusGeometry(2.6, 0.1, 8, 28)), accentMat);
  padRing.rotation.x = Math.PI / 2;
  padRing.position.set(0, 0.26, -1.2);
  group.add(padRing);

  // Corner Support Pillars
  [-7.4, 7.4].forEach((px) => {
    const col = new THREE.Mesh(track(new THREE.BoxGeometry(0.95, 6.2, 0.95)), accentMat);
    col.position.set(px, 3.1, 7.5);
    group.add(col);
  });

  return group;
}

export interface BuildingMaterials {
  podiumMat: THREE.MeshStandardMaterial;
  facadeMat: THREE.MeshStandardMaterial;
  crownMetalMat: THREE.MeshStandardMaterial;
  accentAmberMat: THREE.MeshStandardMaterial;
  accentCyanMat: THREE.MeshStandardMaterial;
}

/**
 * Creates a 4-to-5 part composite architectural skyscraper pivoted at y=0.
 */
export function createCompositeTower(
  width: number,
  depth: number,
  height: number,
  mats: BuildingMaterials,
  accentType: 'cyan' | 'amber',
  geometriesToTrack: THREE.BufferGeometry[]
): THREE.Group {
  const tower = new THREE.Group();

  // 1. Concrete Podium Base
  const podiumH = Math.min(8, height * 0.22);
  const podiumGeo = new THREE.BoxGeometry(width + 2.2, podiumH, depth + 2.2);
  geometriesToTrack.push(podiumGeo);
  const podium = new THREE.Mesh(podiumGeo, mats.podiumMat);
  podium.position.y = podiumH / 2;
  podium.castShadow = true;
  podium.receiveShadow = true;
  tower.add(podium);

  // 2. Main Glazed Tower Shaft
  const shaftH = height * 0.62;
  const shaftGeo = new THREE.BoxGeometry(width, shaftH, depth);
  geometriesToTrack.push(shaftGeo);
  const shaft = new THREE.Mesh(shaftGeo, mats.facadeMat);
  shaft.position.y = podiumH + shaftH / 2;
  shaft.castShadow = true;
  shaft.receiveShadow = true;
  tower.add(shaft);

  // 3. Upper Setback Crown
  const crownH = height * 0.16;
  const crownGeo = new THREE.BoxGeometry(width * 0.72, crownH, depth * 0.72);
  geometriesToTrack.push(crownGeo);
  const crown = new THREE.Mesh(crownGeo, mats.crownMetalMat);
  crown.position.y = podiumH + shaftH + crownH / 2;
  crown.castShadow = true;
  tower.add(crown);

  // 4. Illuminated Architectural Belt Trim
  const trimGeo = new THREE.BoxGeometry(width * 0.76, 0.75, depth * 0.76);
  geometriesToTrack.push(trimGeo);
  const trim = new THREE.Mesh(
    trimGeo,
    accentType === 'cyan' ? mats.accentCyanMat : mats.accentAmberMat
  );
  trim.position.y = podiumH + shaftH + crownH + 0.35;
  tower.add(trim);

  // 5. Rooftop Communications Mast & HVAC Chiller Units
  if (height > 32) {
    const mastGeo = new THREE.CylinderGeometry(0.18, 0.38, 7.5, 8);
    const hvacGeo = new THREE.BoxGeometry(width * 0.24, 1.4, depth * 0.22);
    geometriesToTrack.push(mastGeo, hvacGeo);
    const mast = new THREE.Mesh(mastGeo, mats.crownMetalMat);
    mast.position.set(width * 0.14, podiumH + shaftH + crownH + 4.0, 0);
    const hvac = new THREE.Mesh(hvacGeo, mats.podiumMat);
    hvac.position.set(-width * 0.16, podiumH + shaftH + crownH + 0.7, 0);
    tower.add(mast, hvac);
  }

  return tower;
}

/**
 * Creates a composite 4-part collectible Telemetry Beacon pivoted at y=0.
 */
export function createTelemetryBeacon(
  contactShadowMap: THREE.CanvasTexture,
  geometriesToTrack: THREE.BufferGeometry[],
  materialsToTrack: THREE.Material[]
): { group: THREE.Group; core: THREE.Mesh; ring: THREE.Mesh } {
  const group = new THREE.Group();

  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.65,
    metalness: 0.45,
  });
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 1.8,
    roughness: 0.15,
    metalness: 0.25,
  });
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.9,
    roughness: 0.25,
    metalness: 0.85,
  });
  const shadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowMap,
    transparent: true,
    depthWrite: false,
    opacity: 0.55,
  });
  materialsToTrack.push(baseMat, coreMat, ringMat, shadowMat);

  // 1. Lathe Pedestal Pad
  const pedPts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(1.4, 0),
    new THREE.Vector2(1.2, 0.22),
    new THREE.Vector2(0.75, 0.35),
    new THREE.Vector2(0, 0.35),
  ];
  const pedGeo = new THREE.LatheGeometry(pedPts, 18);
  const coreGeo = new THREE.OctahedronGeometry(0.68, 0);
  const ringGeo = new THREE.TorusGeometry(1.12, 0.08, 10, 28);
  const shadowGeo = new THREE.PlaneGeometry(3.2, 3.2);
  shadowGeo.rotateX(-Math.PI / 2);
  geometriesToTrack.push(pedGeo, coreGeo, ringGeo, shadowGeo);

  const ped = new THREE.Mesh(pedGeo, baseMat);
  ped.receiveShadow = true;
  group.add(ped);

  const core = new THREE.Mesh(coreGeo, coreMat);
  core.position.y = 1.65;
  core.castShadow = true;
  group.add(core);

  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.position.y = 1.65;
  group.add(ring);

  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.position.y = 0.03;
  group.add(shadow);

  return { group, core, ring };
}
