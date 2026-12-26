import { AnimationArchetype } from '../types/fitness';
import { CameraAngle, MistakeKind } from './stickmanEducationEngine';

export interface Pt {
  x: number;
  y: number;
}

export interface MuscleNode {
  x: number;
  y: number;
  rx: number;
  ry: number;
  label?: string;
  role: 'primary' | 'secondary';
  angle?: number;
}

export interface EnhancedPose {
  head: Pt;
  neck: Pt;
  pelvis: Pt;
  lShoulder: Pt;
  rShoulder: Pt;
  lElbow: Pt;
  rElbow: Pt;
  lHand: Pt;
  rHand: Pt;
  lKnee: Pt;
  rKnee: Pt;
  lFoot: Pt;
  rFoot: Pt;
  bar?: [Pt, Pt];
  bench?: { x1: number; y1: number; x2: number; y2: number };
  pullBar?: { x1: number; y1: number; x2: number; y2: number };
  wallX?: number;
  chair?: { x: number; y: number; w: number; h: number };
  band?: [Pt, Pt];
  dumbbells?: Pt[];
  alignmentLine?: [Pt, Pt];
  floorMat?: { x1: number; x2: number };
  activeGlow?: Pt[];
  muscleNodes?: MuscleNode[];
  groundY: number;
  spineLine?: [Pt, Pt];
  jointAngleReadout?: { vertex: Pt; a: Pt; b: Pt; label: string };
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpPt(a: Pt, b: Pt, t: number): Pt {
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) };
}

export function computeJointAngleDeg(vertex: Pt, a: Pt, b: Pt): number {
  const v1x = a.x - vertex.x;
  const v1y = a.y - vertex.y;
  const v2x = b.x - vertex.x;
  const v2y = b.y - vertex.y;
  const mag = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
  if (mag < 0.001) return 180;
  const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / mag));
  return Math.round((Math.acos(cos) * 180) / Math.PI);
}

/**
 * Generates an anatomical Front or Back perspective projection when the user
 * switches cameras away from the pose's native angle, so every single exercise
 * genuinely shows Front, Side, and Back mechanics.
 */
export function applyCameraPerspective(
  basePose: EnhancedPose,
  type: AnimationArchetype,
  camera: CameraAngle,
  p: number
): EnhancedPose {
  const gY = basePose.groundY;
  const isHorizontal =
    type.startsWith('plank_') ||
    type === 'plank' ||
    type === 'press_bench' ||
    type === 'hip_thrust' ||
    type.startsWith('pushup_knee') ||
    type.startsWith('pushup_standard') ||
    type.startsWith('pushup_incline') ||
    type.startsWith('pushup_decline') ||
    type === 'crunch' ||
    type === 'situp_crunch' ||
    type === 'situp_standard' ||
    type === 'dead_bug' ||
    type === 'reverse_crunch';

  const midX = 120;

  if (camera === 'side') {
    // Native side view + attach smart anatomical muscle nodes
    return attachMuscleNodes(basePose, type, 'side', p);
  }

  // Front or Back bilateral symmetric view
  const isBack = camera === 'back';
  const sign = isBack ? -1 : 1;

  // Standing vertical movements (squat, deadlift, curls, presses, rows, pullups, lunges, calf raise)
  if (!isHorizontal) {
    const shHalf = 19;
    const pelvHalf = 9;
    const headY = basePose.head.y;
    const neckY = basePose.neck.y;
    const pelvisY = basePose.pelvis.y;
    const kneeY = (basePose.lKnee.y + basePose.rKnee.y) / 2;
    const footY = gY;
    const armSpread = type === 'lateral_raise' || type === 'fly_chest' || type === 'mobility_stretch';

    // Pull arm geometry symmetrically from basePose delta
    const lElbowX = armSpread ? basePose.lElbow.x : midX - shHalf - Math.abs(basePose.lElbow.x - basePose.lShoulder.x) * 0.6;
    const rElbowX = armSpread ? basePose.rElbow.x : midX + shHalf + Math.abs(basePose.rElbow.x - basePose.rShoulder.x) * 0.6;
    const lHandX = armSpread ? basePose.lHand.x : midX - (type.includes('pullup') || type.includes('pulldown') || type.includes('chinup') ? 28 : shHalf + 2);
    const rHandX = armSpread ? basePose.rHand.x : midX + (type.includes('pullup') || type.includes('pulldown') || type.includes('chinup') ? 28 : shHalf + 2);

    const stanceHalf = type === 'squat_sumo' ? 46 : type.includes('squat') || type === 'deadlift' ? 22 : 16;
    const kneeOut = type === 'squat_sumo' ? 46 + p * 8 : type.includes('squat') ? stanceHalf + p * 6 : stanceHalf;

    const proj: EnhancedPose = {
      ...basePose,
      head: { x: midX, y: headY },
      neck: { x: midX, y: neckY },
      pelvis: { x: midX, y: pelvisY },
      lShoulder: { x: midX - shHalf, y: neckY + 5 },
      rShoulder: { x: midX + shHalf, y: neckY + 5 },
      lElbow: { x: lElbowX, y: basePose.lElbow.y },
      rElbow: { x: rElbowX, y: basePose.rElbow.y },
      lHand: { x: lHandX, y: basePose.lHand.y },
      rHand: { x: rHandX, y: basePose.rHand.y },
      lKnee: { x: midX - kneeOut, y: kneeY },
      rKnee: { x: midX + kneeOut, y: kneeY },
      lFoot: { x: midX - stanceHalf, y: footY },
      rFoot: { x: midX + stanceHalf, y: footY },
      bar: basePose.bar ? [{ x: midX - 44, y: basePose.bar[0].y }, { x: midX + 44, y: basePose.bar[1].y }] : undefined,
      dumbbells: basePose.dumbbells ? [{ x: lHandX, y: basePose.lHand.y }, { x: rHandX, y: basePose.rHand.y }] : undefined,
      spineLine: isBack ? [{ x: midX, y: neckY + 4 }, { x: midX, y: pelvisY }] : undefined,
      alignmentLine: [{ x: midX, y: headY - 6 }, { x: midX, y: gY - 2 }],
      activeGlow: [{ x: midX + sign * 0, y: lerp(neckY, pelvisY, 0.35) }],
      groundY: gY,
    };

    // Suppress bench side bars in front/back view so silhouette stays crisp
    if (pelvHalf > 0 && type === 'row_bent') {
      proj.neck = { x: midX, y: basePose.neck.y };
      proj.head = { x: midX, y: basePose.head.y };
    }

    return attachMuscleNodes(proj, type, camera, p);
  }

  // Horizontal movements (plank, bench press, push-up, crunch, hip thrust) viewed from Front or Back head-on
  const liftY = (basePose.neck.y + basePose.pelvis.y) / 2;
  const shoulderY = Math.min(gY - 18, Math.max(70, liftY - 6));
  const handSpread = type.includes('wide') ? 54 : type.includes('diamond') ? 8 : 34;
  const elbowSpread = type === 'press_bench' ? 42 : handSpread + 8;
  const handY = type === 'press_bench' ? basePose.lHand.y : gY - 2;
  const elbowY = type === 'press_bench' ? basePose.lElbow.y : lerp(shoulderY + 26, shoulderY + 4, p);

  const horizProj: EnhancedPose = {
    head: { x: midX, y: shoulderY - 14 },
    neck: { x: midX, y: shoulderY },
    pelvis: { x: midX, y: Math.min(gY - 12, shoulderY + 20) },
    lShoulder: { x: midX - 20, y: shoulderY + 2 },
    rShoulder: { x: midX + 20, y: shoulderY + 2 },
    lElbow: { x: midX - elbowSpread, y: elbowY },
    rElbow: { x: midX + elbowSpread, y: elbowY },
    lHand: { x: midX - handSpread, y: handY },
    rHand: { x: midX + handSpread, y: handY },
    lKnee: { x: midX - 14, y: Math.min(gY - 8, shoulderY + 34) },
    rKnee: { x: midX + 14, y: Math.min(gY - 8, shoulderY + 34) },
    lFoot: { x: midX - 14, y: gY - 2 },
    rFoot: { x: midX + 14, y: gY - 2 },
    bar: basePose.bar ? [{ x: midX - 50, y: handY }, { x: midX + 50, y: handY }] : undefined,
    bench: basePose.bench ? { x1: midX - 24, y1: shoulderY + 10, x2: midX + 24, y2: shoulderY + 10 } : undefined,
    floorMat: basePose.floorMat,
    spineLine: isBack ? [{ x: midX, y: shoulderY + 2 }, { x: midX, y: Math.min(gY - 12, shoulderY + 20) }] : undefined,
    alignmentLine: [{ x: midX, y: shoulderY - 18 }, { x: midX, y: gY - 2 }],
    groundY: gY,
  };

  return attachMuscleNodes(horizProj, type, camera, p);
}

/**
 * Applies a realistic biomechanical mistake distortion so the stickman animates
 * the EXACT common mistake side-by-side against the correct form.
 */
export function applyMistakeDistortion(
  pose: EnhancedPose,
  mistake: MistakeKind,
  p: number
): { distorted: EnhancedPose; errorMarker: Pt; errorLabel: string } {
  const d: EnhancedPose = {
    ...pose,
    head: { ...pose.head },
    neck: { ...pose.neck },
    pelvis: { ...pose.pelvis },
    lShoulder: { ...pose.lShoulder },
    rShoulder: { ...pose.rShoulder },
    lElbow: { ...pose.lElbow },
    rElbow: { ...pose.rElbow },
    lHand: { ...pose.lHand },
    rHand: { ...pose.rHand },
    lKnee: { ...pose.lKnee },
    rKnee: { ...pose.rKnee },
    lFoot: { ...pose.lFoot },
    rFoot: { ...pose.rFoot },
  };

  switch (mistake) {
    case 'hip_sag': {
      d.pelvis.y = Math.min(d.groundY - 6, d.pelvis.y + 18 + p * 4);
      d.lKnee.y = Math.min(d.groundY - 4, d.lKnee.y + 8);
      d.rKnee.y = Math.min(d.groundY - 4, d.rKnee.y + 8);
      return { distorted: d, errorMarker: { x: d.pelvis.x, y: d.pelvis.y }, errorLabel: 'Hips Sagging' };
    }
    case 'lumbar_round': {
      d.neck.y += 10 * (0.4 + 0.6 * p);
      d.head.y += 14 * (0.4 + 0.6 * p);
      d.pelvis.x -= 8;
      d.spineLine = [d.neck, { x: (d.neck.x + d.pelvis.x) / 2 - 12, y: (d.neck.y + d.pelvis.y) / 2 - 10 }];
      return {
        distorted: d,
        errorMarker: { x: (d.neck.x + d.pelvis.x) / 2, y: (d.neck.y + d.pelvis.y) / 2 - 6 },
        errorLabel: 'Rounded Back',
      };
    }
    case 'elbow_flare': {
      d.lElbow.x -= 18;
      d.rElbow.x += 18;
      d.lElbow.y -= 10;
      d.rElbow.y -= 10;
      return { distorted: d, errorMarker: { x: d.rElbow.x, y: d.rElbow.y }, errorLabel: 'Elbows Flared' };
    }
    case 'knee_cave': {
      d.lKnee.x += 16 * (0.3 + 0.7 * p);
      d.rKnee.x -= 16 * (0.3 + 0.7 * p);
      return {
        distorted: d,
        errorMarker: { x: (d.lKnee.x + d.rKnee.x) / 2, y: d.lKnee.y },
        errorLabel: 'Knees Caving In',
      };
    }
    case 'momentum_swing': {
      const sway = Math.sin(p * Math.PI) * 16;
      d.neck.x -= sway;
      d.head.x -= sway * 1.15;
      d.lShoulder.x -= sway;
      d.rShoulder.x -= sway;
      return { distorted: d, errorMarker: { x: d.neck.x, y: d.neck.y }, errorLabel: 'Body Swing' };
    }
    case 'neck_crane': {
      d.head.y -= 12;
      d.head.x += 8;
      return { distorted: d, errorMarker: { x: d.head.x, y: d.head.y }, errorLabel: 'Neck Strained' };
    }
    case 'shoulder_shrug': {
      d.lShoulder.y -= 11;
      d.rShoulder.y -= 11;
      d.neck.y -= 6;
      return { distorted: d, errorMarker: { x: d.rShoulder.x, y: d.rShoulder.y }, errorLabel: 'Shoulders Shrugged' };
    }
    case 'partial_rom':
    default: {
      // Shorten movement range visually toward start position
      d.lHand.y = lerp(d.lHand.y, d.lShoulder.y, 0.35);
      d.rHand.y = lerp(d.rHand.y, d.rShoulder.y, 0.35);
      return { distorted: d, errorMarker: { x: d.rHand.x, y: d.rHand.y }, errorLabel: 'Short Range' };
    }
  }
}

/**
 * Attaches anatomically accurate PRIMARY & SECONDARY muscle contraction nodes
 * directly on the moving stickman joints so muscles glow & pulse as they work.
 */
function attachMuscleNodes(
  pose: EnhancedPose,
  type: AnimationArchetype,
  camera: CameraAngle,
  p: number
): EnhancedPose {
  const pulse = 0.8 + p * 0.45;
  const nodes: MuscleNode[] = [];
  const midChest = lerpPt(pose.lShoulder, pose.rShoulder, 0.5);
  const midCore = lerpPt(pose.neck, pose.pelvis, 0.58);
  const lUpperArm = lerpPt(pose.lShoulder, pose.lElbow, 0.55);
  const rUpperArm = lerpPt(pose.rShoulder, pose.rElbow, 0.55);
  const lThigh = lerpPt(pose.pelvis, pose.lKnee, 0.52);
  const rThigh = lerpPt(pose.pelvis, pose.rKnee, 0.52);
  const lCalf = lerpPt(pose.lKnee, pose.lFoot, 0.48);
  const rCalf = lerpPt(pose.rKnee, pose.rFoot, 0.48);

  const isPress = type === 'press_bench' || type === 'press_incline' || type.startsWith('pushup_') || type === 'fly_chest' || type === 'dip';
  const isPull = type === 'pullup' || type === 'pulldown' || type === 'row_bent' || type.startsWith('chinup_') || type === 'scapular_pull';
  const isShoulder = type === 'press_overhead' || type === 'lateral_raise';
  const isBicep = type === 'curl_bicep';
  const isTricep = type === 'extension_tricep';
  const isSquat = type.startsWith('squat') || type === 'lunge' || type === 'leg_press' || type === 'leg_extension';
  const isHinge = type === 'deadlift' || type === 'hip_thrust' || type === 'leg_curl';
  const isCore = type.startsWith('plank') || type === 'crunch' || type.startsWith('situp') || type === 'dead_bug' || type === 'reverse_crunch' || type === 'bicycle_crunch';

  if (isPress) {
    nodes.push({ x: midChest.x, y: midChest.y + 8, rx: 11 * pulse, ry: 7 * pulse, role: 'primary', label: 'Chest' });
    nodes.push({ x: rUpperArm.x, y: rUpperArm.y, rx: 5 * pulse, ry: 8 * pulse, role: 'secondary', label: 'Triceps' });
    if (camera !== 'side') {
      nodes.push({ x: lUpperArm.x, y: lUpperArm.y, rx: 5 * pulse, ry: 8 * pulse, role: 'secondary' });
    }
  } else if (isPull) {
    nodes.push({ x: midChest.x - (camera === 'side' ? 6 : 10), y: midChest.y + 14, rx: 8 * pulse, ry: 12 * pulse, role: 'primary', label: 'Lats' });
    if (camera !== 'side') {
      nodes.push({ x: midChest.x + 10, y: midChest.y + 14, rx: 8 * pulse, ry: 12 * pulse, role: 'primary' });
    }
    nodes.push({ x: rUpperArm.x, y: rUpperArm.y, rx: 5 * pulse, ry: 7 * pulse, role: 'secondary', label: 'Biceps' });
  } else if (isShoulder) {
    nodes.push({ x: pose.lShoulder.x, y: pose.lShoulder.y + 2, rx: 7 * pulse, ry: 7 * pulse, role: 'primary', label: 'Delts' });
    nodes.push({ x: pose.rShoulder.x, y: pose.rShoulder.y + 2, rx: 7 * pulse, ry: 7 * pulse, role: 'primary' });
    nodes.push({ x: rUpperArm.x, y: rUpperArm.y, rx: 4.5 * pulse, ry: 7 * pulse, role: 'secondary', label: 'Triceps' });
  } else if (isBicep) {
    nodes.push({ x: rUpperArm.x, y: rUpperArm.y, rx: 6 * pulse, ry: 9 * pulse, role: 'primary', label: 'Biceps' });
    if (camera !== 'side') nodes.push({ x: lUpperArm.x, y: lUpperArm.y, rx: 6 * pulse, ry: 9 * pulse, role: 'primary' });
    nodes.push({ x: lerpPt(pose.rElbow, pose.rHand, 0.5).x, y: lerpPt(pose.rElbow, pose.rHand, 0.5).y, rx: 4 * pulse, ry: 6 * pulse, role: 'secondary', label: 'Forearms' });
  } else if (isTricep) {
    nodes.push({ x: rUpperArm.x - 2, y: rUpperArm.y, rx: 6 * pulse, ry: 9 * pulse, role: 'primary', label: 'Triceps' });
    if (camera !== 'side') nodes.push({ x: lUpperArm.x + 2, y: lUpperArm.y, rx: 6 * pulse, ry: 9 * pulse, role: 'primary' });
  } else if (isSquat) {
    nodes.push({ x: rThigh.x, y: rThigh.y, rx: 7 * pulse, ry: 12 * pulse, role: 'primary', label: 'Quads' });
    if (camera !== 'side') nodes.push({ x: lThigh.x, y: lThigh.y, rx: 7 * pulse, ry: 12 * pulse, role: 'primary' });
    nodes.push({ x: pose.pelvis.x, y: pose.pelvis.y + 2, rx: 9 * pulse, ry: 7 * pulse, role: 'secondary', label: 'Glutes' });
  } else if (isHinge) {
    nodes.push({ x: pose.pelvis.x, y: pose.pelvis.y + 2, rx: 10 * pulse, ry: 7 * pulse, role: 'primary', label: 'Glutes' });
    nodes.push({ x: rThigh.x, y: rThigh.y, rx: 6.5 * pulse, ry: 12 * pulse, role: 'primary', label: 'Hamstrings' });
    if (camera !== 'side') nodes.push({ x: lThigh.x, y: lThigh.y, rx: 6.5 * pulse, ry: 12 * pulse, role: 'primary' });
  } else if (type === 'calf_raise') {
    nodes.push({ x: lCalf.x, y: lCalf.y, rx: 5.5 * pulse, ry: 10 * pulse, role: 'primary', label: 'Calves' });
    nodes.push({ x: rCalf.x, y: rCalf.y, rx: 5.5 * pulse, ry: 10 * pulse, role: 'primary' });
  } else if (isCore) {
    nodes.push({ x: midCore.x, y: midCore.y, rx: 11 * pulse, ry: 6.5 * pulse, role: 'primary', label: 'Core' });
    nodes.push({ x: pose.pelvis.x, y: pose.pelvis.y + 2, rx: 8 * pulse, ry: 5 * pulse, role: 'secondary', label: 'Glutes' });
  } else {
    nodes.push({ x: rThigh.x, y: rThigh.y, rx: 6.5 * pulse, ry: 11 * pulse, role: 'primary', label: 'Legs' });
    nodes.push({ x: midCore.x, y: midCore.y, rx: 8 * pulse, ry: 5.5 * pulse, role: 'secondary', label: 'Core' });
  }

  // Attach primary live joint-angle readout
  let jointAngleReadout: EnhancedPose['jointAngleReadout'];
  if (isSquat || type === 'calf_raise') {
    jointAngleReadout = { vertex: pose.rKnee, a: pose.pelvis, b: pose.rFoot, label: 'Knee' };
  } else if (isHinge) {
    jointAngleReadout = { vertex: pose.pelvis, a: pose.neck, b: pose.rKnee, label: 'Hip' };
  } else if (isPress || isBicep || isTricep || isPull) {
    jointAngleReadout = { vertex: pose.rElbow, a: pose.rShoulder, b: pose.rHand, label: 'Elbow' };
  } else if (isCore) {
    jointAngleReadout = { vertex: pose.pelvis, a: pose.neck, b: pose.rKnee, label: 'Line' };
  }

  return {
    ...pose,
    muscleNodes: nodes,
    jointAngleReadout,
  };
}
