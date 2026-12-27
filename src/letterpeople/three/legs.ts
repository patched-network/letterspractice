// letterpeople/src/three/legs.ts
//
// Legs for a 3D letter: the counterpart of the SVG LegsAttachment. The feet
// are placed (planted, or stepping) and the hips follow the body's stance
// (Letter3D.setStance), so a letter can sway over feet that stay put.
//
// Everything is in the letter's root space: y up, the floor at 0, x centred
// on the letter. Add nothing here to the pose groups: a planted foot must not
// move with the body.

import * as THREE from "three";
import type { Letter3D } from "./letterMesh";
import { SHADOW_UNDER_LETTER } from "./locomotion";

export interface Legs3DOptions {
  /** Hip height above the floor: how far the body is raised. */
  length: number;
  /** How far outside its hip each foot stands. */
  spread?: number;
  /** How far the knees bow outward. */
  bow?: number;
  thickness?: number;
}

export interface FootOffset {
  /** From the foot's planted spot: along x and z, and off the floor. */
  x: number;
  y: number;
  z: number;
}

export interface Legs3D {
  readonly length: number;
  /**
   * Stand with the hips swayed by `hipDeg`, the body `rise` above its usual
   * height (negative: knees bent), and the feet off their planted spots by
   * the given offsets.
   */
  stand(hipDeg: number, rise: number, left?: FootOffset, right?: FootOffset): void;
}

const PLANTED: FootOffset = { x: 0, y: 0, z: 0 };
/** Legs start this far up inside the body, so no gap opens at the hip. */
const HIP_INSET = 3;
const LETTER_HEIGHT = 100;
const UP = new THREE.Vector3(0, 1, 0);

/** Give `letter` legs, standing. Disposed with the letter. */
export function createLegs3D(letter: Letter3D, options: Legs3DOptions): Legs3D {
  const { length, spread = 5, bow = 3, thickness = 4 } = options;
  const mat = new THREE.MeshStandardMaterial({ color: 0x1c1c1c, roughness: 0.45 });
  const radius = thickness / 2;
  // Unit-long limbs, stretched into place: no geometry is rebuilt per frame
  const limbGeom = new THREE.CylinderGeometry(radius, radius, 1, 12);
  const kneeGeom = new THREE.SphereGeometry(radius, 12, 8);
  const footGeom = new THREE.SphereGeometry(thickness, 16, 10);
  const footHeight = 0.6;

  const { attachments, viewBox } = letter.geometry;
  const centre = viewBox[0] + viewBox[2] / 2;
  const group = new THREE.Group();
  letter.root.add(group);

  const leg = (hipX: number, side: -1 | 1) => {
    const mesh = (geom: THREE.BufferGeometry) => {
      const m = new THREE.Mesh(geom, mat);
      m.renderOrder = SHADOW_UNDER_LETTER;
      group.add(m);
      return m;
    };
    const thigh = mesh(limbGeom);
    const shin = mesh(limbGeom);
    const knee = mesh(kneeGeom);
    const foot = mesh(footGeom);
    foot.scale.set(0.9, footHeight, 1.5);
    const hip = new THREE.Vector3();
    const ankle = new THREE.Vector3();
    const span = new THREE.Vector3();
    const stretch = (limb: THREE.Mesh, from: THREE.Vector3, to: THREE.Vector3) => {
      span.subVectors(to, from);
      const len = Math.max(0.01, span.length());
      limb.position.addVectors(from, to).multiplyScalar(0.5);
      limb.scale.y = len;
      limb.quaternion.setFromUnitVectors(UP, span.divideScalar(len));
    };
    return (sway: number, height: number, at: FootOffset) => {
      hip.set(hipX + sway, height + HIP_INSET, 0);
      foot.position.set(hipX + side * spread + at.x, thickness * footHeight + at.y, at.z + 2);
      ankle.copy(foot.position).setZ(at.z);
      // The shorter the leg stands, the more the knee gives, out and forward
      const give = Math.max(0, length - (height - at.y)) * 0.6;
      knee.position.addVectors(hip, ankle).multiplyScalar(0.5);
      knee.position.x += side * (bow + give * 0.5);
      knee.position.z += give;
      stretch(thigh, hip, knee.position);
      stretch(shin, knee.position, ankle);
    };
  };

  const left = leg(attachments.leftLeg!.x - centre, -1);
  const right = leg(attachments.rightLeg!.x - centre, 1);

  const stand: Legs3D["stand"] = (hipDeg, rise, l = PLANTED, r = PLANTED) => {
    const height = length + rise;
    const sway = Math.tan(THREE.MathUtils.degToRad(hipDeg)) * LETTER_HEIGHT;
    left(sway, height, l);
    right(sway, height, r);
    letter.setStance(hipDeg, height);
  };
  stand(0, 0);
  return { length, stand };
}
