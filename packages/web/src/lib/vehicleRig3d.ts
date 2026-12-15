import * as THREE from "three";
import type { VehicleKind } from "@t3-office/protocol";
import { cloneModel } from "./modelLoader.ts";

export interface AvatarVehicleVisuals {
  readonly root: THREE.Group;
  readonly skateboardRoot: THREE.Group;
  readonly skateboardBoardPivot: THREE.Group;
  readonly skateboardWheels: readonly THREE.Mesh[];
  readonly scooterRoot: THREE.Group;
  readonly scooterDeckPivot: THREE.Group;
  readonly scooterBarPivot: THREE.Group;
  readonly scooterWheels: readonly THREE.Mesh[];
  readonly leftSkate: THREE.Group;
  readonly rightSkate: THREE.Group;
  readonly skateWheels: readonly THREE.Mesh[];
  setVehicle(kind: VehicleKind | null): void;
}

export interface VehicleTrickPose {
  readonly jumpY: number;
  readonly bodyPitch: number;
  readonly bodyRoll: number;
  readonly bodyYaw: number;
  readonly leftLegX: number;
  readonly rightLegX: number;
  readonly leftLegZ: number;
  readonly rightLegZ: number;
  readonly leftKneeX: number;
  readonly rightKneeX: number;
  readonly leftArmX: number;
  readonly rightArmX: number;
  readonly leftArmZ: number;
  readonly rightArmZ: number;
  readonly leftElbowX?: number;
  readonly rightElbowX?: number;
  readonly boardOffsetY: number;
  readonly boardOffsetX: number;
  readonly boardRotX: number;
  readonly boardRotY: number;
  readonly boardRotZ: number;
  readonly scooterDeckRotY: number;
  readonly scooterBarRotY: number;
  readonly scooterWholeRotX: number;
  readonly scooterWholeRotZ: number;
}

export const VEHICLE_RIDE_LIFT: Record<VehicleKind, number> = {
  rollerblades: 0.11,
  skateboard: 0.12,
  scooter: 0.11,
};

function makeInlineSkate(
  alloyMat: THREE.Material,
  bootTrimMat: THREE.Material,
  wheelMat: THREE.Material,
  wheelsOut: THREE.Mesh[],
): THREE.Group {
  const skate = new THREE.Group();
  const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.116, 0.042, 0.24), bootTrimMat);
  cuff.position.set(0, 0.016, 0.0);
  skate.add(cuff);

  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.036, 0.28), alloyMat);
  rail.position.set(0, -0.022, 0.0);
  skate.add(rail);

  const wheelGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.026, 12);
  for (const wz of [-0.105, -0.035, 0.035, 0.105]) {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.rotation.z = Math.PI / 2;
    w.position.set(0, -0.058, wz);
    skate.add(w);
    wheelsOut.push(w);
  }
  return skate;
}

export function createAvatarVehicleVisuals(): AvatarVehicleVisuals {
  const root = new THREE.Group();
  const alloyMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.22,
    metalness: 0.88,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.38,
    metalness: 0.72,
  });
  const gripMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.92,
    metalness: 0.05,
  });
  const deckWoodMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.36,
    metalness: 0.12,
  });
  const skateWheelMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x06b6d4,
    emissiveIntensity: 0.45,
    roughness: 0.24,
  });
  const boardWheelMat = new THREE.MeshStandardMaterial({
    color: 0xf43f5e,
    emissive: 0xe11d48,
    emissiveIntensity: 0.35,
    roughness: 0.26,
  });
  const scooterDeckMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x059669,
    emissiveIntensity: 0.2,
    roughness: 0.28,
    metalness: 0.58,
  });
  const gripRedMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    roughness: 0.55,
  });

  const skateboardRoot = new THREE.Group();
  const skateboardBoardPivot = new THREE.Group();
  const skateboardWheels: THREE.Mesh[] = [];
  const glbBoard = cloneModel("vehicles/skateboard");
  if (glbBoard) {
    skateboardBoardPivot.position.set(0, 0.088, 0);
    glbBoard.position.set(0, -0.088, 0);
    glbBoard.traverse((child) => {
      if (child instanceof THREE.Mesh && child.name.startsWith("Wheel_")) {
        skateboardWheels.push(child);
      }
    });
    skateboardBoardPivot.add(glbBoard);
    skateboardRoot.add(skateboardBoardPivot);
  } else {
    skateboardBoardPivot.position.set(0, 0.094, 0.04);
    skateboardRoot.add(skateboardBoardPivot);

    const deckCore = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.028, 0.84), deckWoodMat);
    deckCore.castShadow = true;
    deckCore.receiveShadow = true;
    skateboardBoardPivot.add(deckCore);

    const deckGrip = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.008, 0.8), gripMat);
    deckGrip.position.y = 0.017;
    skateboardBoardPivot.add(deckGrip);

    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.026, 0.16), deckWoodMat);
    nose.position.set(0, 0.024, 0.46);
    nose.rotation.x = -0.28;
    skateboardBoardPivot.add(nose);

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.026, 0.16), deckWoodMat);
    tail.position.set(0, 0.024, -0.46);
    tail.rotation.x = 0.28;
    skateboardBoardPivot.add(tail);

    const boardWheelGeo = new THREE.CylinderGeometry(0.044, 0.044, 0.042, 12);
    for (const tz of [-0.26, 0.26]) {
      const hanger = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 0.08), alloyMat);
      hanger.position.set(0, -0.026, tz);
      skateboardBoardPivot.add(hanger);

      const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.28, 8), alloyMat);
      axle.rotation.z = Math.PI / 2;
      axle.position.set(0, -0.044, tz);
      skateboardBoardPivot.add(axle);

      for (const wx of [-0.14, 0.14]) {
        const wheel = new THREE.Mesh(boardWheelGeo, boardWheelMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(wx, -0.044, tz);
        skateboardBoardPivot.add(wheel);
        skateboardWheels.push(wheel);
      }
    }
  }
  skateboardRoot.visible = false;
  root.add(skateboardRoot);

  const scooterRoot = new THREE.Group();
  const scooterDeckPivot = new THREE.Group();
  const scooterBarPivot = new THREE.Group();
  const scooterWheels: THREE.Mesh[] = [];
  const glbScooter = cloneModel("vehicles/scooter");
  if (glbScooter) {
    scooterDeckPivot.position.set(0, 0, 0);
    scooterBarPivot.position.set(0, 0, 0);
    glbScooter.traverse((child) => {
      if (child instanceof THREE.Mesh && child.name.startsWith("Wheel_")) {
        scooterWheels.push(child);
      }
    });
    scooterDeckPivot.add(glbScooter);
    scooterRoot.add(scooterDeckPivot, scooterBarPivot);
  } else {
    scooterDeckPivot.position.set(0, 0.09, 0.43);
    scooterRoot.add(scooterDeckPivot);

    const scDeck = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.032, 0.68), scooterDeckMat);
    scDeck.position.set(0, 0, -0.34);
    scDeck.castShadow = true;
    scooterDeckPivot.add(scDeck);

    const scGrip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.008, 0.56), gripMat);
    scGrip.position.set(0, 0.018, -0.34);
    scooterDeckPivot.add(scGrip);

    const scWheelGeo = new THREE.CylinderGeometry(0.068, 0.068, 0.036, 14);

    const rearWheel = new THREE.Mesh(scWheelGeo, skateWheelMat);
    rearWheel.rotation.z = Math.PI / 2;
    rearWheel.position.set(0, -0.022, -0.68);
    scooterDeckPivot.add(rearWheel);
    scooterWheels.push(rearWheel);

    const fender = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.1), darkMetalMat);
    fender.position.set(0, 0.04, -0.64);
    scooterDeckPivot.add(fender);

    scooterBarPivot.position.set(0, 0.09, 0.43);
    scooterRoot.add(scooterBarPivot);

    const fork = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.14, 0.056), alloyMat);
    fork.position.set(0, 0.04, 0.02);
    scooterBarPivot.add(fork);

    const frontWheel = new THREE.Mesh(scWheelGeo, skateWheelMat);
    frontWheel.rotation.z = Math.PI / 2;
    frontWheel.position.set(0, -0.022, 0.04);
    scooterBarPivot.add(frontWheel);
    scooterWheels.push(frontWheel);

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.025, 0.845, 12), alloyMat);
    stem.position.set(0, 0.501, -0.0285);
    stem.rotation.x = -0.068;
    stem.castShadow = true;
    scooterBarPivot.add(stem);

    const clamp = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.08, 10), scooterDeckMat);
    clamp.position.set(0, 0.14, -0.004);
    scooterBarPivot.add(clamp);

    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.48, 12), darkMetalMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, 0.921, -0.057);
    scooterBarPivot.add(bar);

    for (const gx of [-0.209, 0.209]) {
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.11, 10), gripRedMat);
      grip.rotation.z = Math.PI / 2;
      grip.position.set(gx, 0.921, -0.057);
      scooterBarPivot.add(grip);
    }
  }
  scooterRoot.visible = false;
  root.add(scooterRoot);

  const skateWheels: THREE.Mesh[] = [];
  const glbLeftSkate = cloneModel("vehicles/rollerblade_left");
  const glbRightSkate = cloneModel("vehicles/rollerblade_right");
  const leftSkate = new THREE.Group();
  const rightSkate = new THREE.Group();
  if (glbLeftSkate && glbRightSkate) {
    glbLeftSkate.position.set(0, -0.11, 0);
    glbRightSkate.position.set(0, -0.11, 0);
    glbLeftSkate.traverse((child) => {
      if (child instanceof THREE.Mesh && child.name.startsWith("Wheel_")) skateWheels.push(child);
    });
    glbRightSkate.traverse((child) => {
      if (child instanceof THREE.Mesh && child.name.startsWith("Wheel_")) skateWheels.push(child);
    });
    leftSkate.add(glbLeftSkate);
    rightSkate.add(glbRightSkate);
    leftSkate.position.set(0, -0.4, 0.03);
    rightSkate.position.set(0, -0.4, 0.03);
  } else {
    leftSkate.add(makeInlineSkate(alloyMat, darkMetalMat, skateWheelMat, skateWheels));
    rightSkate.add(makeInlineSkate(alloyMat, darkMetalMat, skateWheelMat, skateWheels));
    leftSkate.position.set(0, -0.435, 0.036);
    rightSkate.position.set(0, -0.435, 0.036);
  }
  leftSkate.visible = false;
  rightSkate.visible = false;

  return {
    root,
    skateboardRoot,
    skateboardBoardPivot,
    skateboardWheels,
    scooterRoot,
    scooterDeckPivot,
    scooterBarPivot,
    scooterWheels,
    leftSkate,
    rightSkate,
    skateWheels,
    setVehicle(kind) {
      skateboardRoot.visible = kind === "skateboard";
      scooterRoot.visible = kind === "scooter";
      leftSkate.visible = kind === "rollerblades";
      rightSkate.visible = kind === "rollerblades";
    },
  };
}

function easeOutCubic(t: number): number {
  const inv = 1 - Math.max(0, Math.min(1, t));
  return 1 - inv * inv * inv;
}

export const AVATAR_COM_HEIGHT = 0.86;

export function computeTrickComCompensationY(pose: VehicleTrickPose): number {
  return AVATAR_COM_HEIGHT * (1 - Math.cos(pose.bodyPitch) * Math.cos(pose.bodyRoll));
}

export function computeVehicleTrickPose(
  vehicle: VehicleKind,
  trick: string,
  progress: number,
): VehicleTrickPose {
  const p = Math.max(0, Math.min(1, progress));
  const arc = Math.sin(p * Math.PI);
  const smooth = p * p * (3 - 2 * p);
  const base: VehicleTrickPose = {
    jumpY: 0,
    bodyPitch: 0,
    bodyRoll: 0,
    bodyYaw: 0,
    leftLegX: 0,
    rightLegX: 0,
    leftLegZ: 0,
    rightLegZ: 0,
    leftKneeX: 0,
    rightKneeX: 0,
    leftArmX: 0,
    rightArmX: 0,
    leftArmZ: 0,
    rightArmZ: 0,
    boardOffsetY: 0,
    boardOffsetX: 0,
    boardRotX: 0,
    boardRotY: 0,
    boardRotZ: 0,
    scooterDeckRotY: 0,
    scooterBarRotY: 0,
    scooterWholeRotX: 0,
    scooterWholeRotZ: 0,
  };

  if (vehicle === "rollerblades") {
    if (trick === "backflip_360") {
      return {
        ...base,
        jumpY: arc * 1.45,
        bodyPitch: -smooth * Math.PI * 2,
        bodyYaw: smooth * Math.PI * 2,
        leftLegX: -arc * 0.72,
        rightLegX: -arc * 0.72,
        leftKneeX: arc * 1.25,
        rightKneeX: arc * 1.25,
        leftArmX: -arc * 1.25,
        rightArmX: -arc * 1.25,
        leftArmZ: -arc * 0.45,
        rightArmZ: arc * 0.45,
      };
    }
    if (trick === "tornado_spin") {
      return {
        ...base,
        jumpY: arc * 0.96,
        bodyYaw: easeOutCubic(p) * Math.PI * 4,
        bodyRoll: Math.sin(p * Math.PI * 2) * 0.12,
        leftLegX: -arc * 0.32,
        rightLegX: arc * 0.45,
        rightKneeX: arc * 0.95,
        leftArmZ: -arc * 1.2,
        rightArmZ: arc * 1.2,
      };
    }
    if (trick === "moonwalk_glide") {
      return {
        ...base,
        jumpY: arc * 0.36,
        bodyPitch: -arc * 0.24,
        bodyYaw: Math.sin(p * Math.PI) * Math.PI,
        leftLegX: -arc * 0.42,
        rightLegX: arc * 0.42,
        leftKneeX: arc * 0.35,
        rightKneeX: arc * 0.35,
        leftArmX: -arc * 0.95,
        rightArmX: arc * 0.6,
        leftArmZ: -arc * 0.55,
        rightArmZ: arc * 0.55,
      };
    }
    return {
      ...base,
      jumpY: arc * 1.28,
      bodyPitch: arc * 0.14,
      leftLegZ: -arc * 0.78,
      rightLegZ: arc * 0.78,
      leftArmZ: -arc * 1.35,
      rightArmZ: arc * 1.35,
      leftArmX: -arc * 0.35,
      rightArmX: -arc * 0.35,
    };
  }

  if (vehicle === "skateboard") {
    if (trick === "kickflip") {
      return {
        ...base,
        jumpY: arc * 1.12,
        bodyPitch: arc * 0.12,
        leftLegX: -arc * 0.48,
        rightLegX: -arc * 0.42,
        leftKneeX: arc * 0.85,
        rightKneeX: arc * 0.78,
        leftArmZ: -arc * 0.85,
        rightArmZ: arc * 0.85,
        boardOffsetY: -arc * 0.08,
        boardRotZ: smooth * Math.PI * 2,
        boardRotX: Math.sin(p * Math.PI * 2) * 0.18,
      };
    }
    if (trick === "heelflip_360") {
      return {
        ...base,
        jumpY: arc * 1.26,
        bodyYaw: smooth * Math.PI * 2,
        leftLegX: -arc * 0.58,
        rightLegX: -arc * 0.58,
        leftKneeX: arc * 1.05,
        rightKneeX: arc * 1.05,
        leftArmZ: -arc * 1.05,
        rightArmZ: arc * 1.05,
        boardOffsetY: -arc * 0.09,
        boardRotZ: -smooth * Math.PI * 2,
        boardRotY: smooth * Math.PI * 2,
      };
    }
    if (trick === "christ_air") {
      return {
        ...base,
        jumpY: arc * 1.46,
        bodyPitch: -arc * 0.2,
        leftArmZ: -arc * 1.45,
        rightArmZ: arc * 1.45,
        leftLegX: arc * 0.18,
        rightLegX: arc * 0.18,
        boardOffsetX: arc * 0.48,
        boardOffsetY: arc * 0.5,
        boardRotZ: arc * 1.25,
        boardRotY: smooth * Math.PI * 2,
      };
    }
    return {
      ...base,
      jumpY: arc * 0.82,
      bodyYaw: easeOutCubic(p) * Math.PI * 3,
      bodyPitch: -arc * 0.18,
      leftArmZ: -arc * 1.1,
      rightArmZ: arc * 1.1,
      boardRotX: -arc * 0.32,
    };
  }

  if (trick === "tailwhip") {
    return {
      ...base,
      jumpY: arc * 1.22,
      leftLegX: -arc * 0.48,
      rightLegX: -arc * 0.48,
      leftKneeX: arc * 0.92,
      rightKneeX: arc * 0.92,
      leftArmX: -0.55,
      rightArmX: -0.55,
      leftElbowX: -0.3,
      rightElbowX: -0.3,
      scooterDeckRotY: smooth * Math.PI * 4,
    };
  }
  if (trick === "barspin_flip") {
    return {
      ...base,
      jumpY: arc * 1.5,
      bodyPitch: -smooth * Math.PI * 2,
      leftLegX: -arc * 0.45,
      rightLegX: -arc * 0.45,
      leftKneeX: arc * 0.88,
      rightKneeX: arc * 0.88,
      leftArmX: -0.55,
      rightArmX: -0.55,
      leftElbowX: -0.3,
      rightElbowX: -0.3,
      scooterBarRotY: smooth * Math.PI * 4,
    };
  }
  if (trick === "superman_grab") {
    return {
      ...base,
      jumpY: arc * 1.38,
      bodyPitch: arc * 0.38,
      leftLegX: arc * 0.78,
      rightLegX: arc * 0.78,
      leftKneeX: arc * 0.25,
      rightKneeX: arc * 0.25,
      leftArmX: -0.55,
      rightArmX: -0.55,
      leftElbowX: -0.3,
      rightElbowX: -0.3,
      scooterWholeRotX: -arc * 0.12,
    };
  }
  return {
    ...base,
    jumpY: arc * 1.28,
    bodyYaw: easeOutCubic(p) * Math.PI * 2,
    bodyRoll: Math.sin(p * Math.PI) * 0.14,
    leftLegX: -arc * 0.52,
    rightLegX: -arc * 0.52,
    leftKneeX: arc * 0.95,
    rightKneeX: arc * 0.95,
    leftArmX: -0.55,
    rightArmX: -0.55,
    leftElbowX: -0.3,
    rightElbowX: -0.3,
    scooterDeckRotY: smooth * Math.PI * 2,
    scooterBarRotY: -smooth * Math.PI * 2,
  };
}
