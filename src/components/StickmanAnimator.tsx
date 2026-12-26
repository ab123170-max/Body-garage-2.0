import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { AnimationArchetype, Exercise } from '../types/fitness';

interface Pt {
  x: number;
  y: number;
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function lerpPt(a: Pt, b: Pt, t: number): Pt {
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) };
}

function smooth(t: number): number {
  return 0.5 - 0.5 * Math.cos(Math.PI * t);
}

interface Pose {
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
  groundY?: number;
}

function buildPose(type: AnimationArchetype, p: number): Pose {
  // p runs smoothly 0 -> 1 -> 0
  const groundY = 178;

  switch (type) {
    case 'press_bench': {
      // Lying flat on bench, pressing barbell up/down
      const yHand = lerp(118, 66, p);
      const yElbow = lerp(132, 92, p);
      return {
        head: { x: 64, y: 128 },
        neck: { x: 78, y: 130 },
        pelvis: { x: 146, y: 132 },
        lShoulder: { x: 86, y: 130 },
        rShoulder: { x: 86, y: 128 },
        lElbow: { x: 88, y: yElbow },
        rElbow: { x: 96, y: yElbow },
        lHand: { x: 92, y: yHand },
        rHand: { x: 92, y: yHand },
        lKnee: { x: 174, y: 142 },
        rKnee: { x: 180, y: 142 },
        lFoot: { x: 182, y: groundY },
        rFoot: { x: 188, y: groundY },
        bench: { x1: 54, y1: 136, x2: 158, y2: 136 },
        bar: [{ x: 66, y: yHand }, { x: 118, y: yHand }],
        activeGlow: [{ x: 92, y: 125 }],
        groundY,
      };
    }

    case 'press_incline': {
      const hand = lerpPt({ x: 98, y: 98 }, { x: 98, y: 52 }, p);
      const elbow = lerpPt({ x: 86, y: 124 }, { x: 94, y: 82 }, p);
      return {
        head: { x: 74, y: 94 },
        neck: { x: 84, y: 108 },
        pelvis: { x: 128, y: 142 },
        lShoulder: { x: 88, y: 110 },
        rShoulder: { x: 96, y: 112 },
        lElbow: elbow,
        rElbow: { x: elbow.x + 8, y: elbow.y },
        lHand: hand,
        rHand: { x: hand.x + 12, y: hand.y },
        lKnee: { x: 162, y: 144 },
        rKnee: { x: 166, y: 146 },
        lFoot: { x: 172, y: groundY },
        rFoot: { x: 176, y: groundY },
        bench: { x1: 68, y1: 92, x2: 138, y2: 148 },
        bar: [{ x: hand.x - 10, y: hand.y }, { x: hand.x + 22, y: hand.y }],
        activeGlow: [{ x: 95, y: 108 }],
        groundY,
      };
    }

    case 'press_overhead': {
      const handY = lerp(74, 30, p);
      const elbowY = lerp(98, 56, p);
      return {
        head: { x: 120, y: 58 },
        neck: { x: 120, y: 74 },
        pelvis: { x: 120, y: 120 },
        lShoulder: { x: 100, y: 78 },
        rShoulder: { x: 140, y: 78 },
        lElbow: { x: 86, y: elbowY },
        rElbow: { x: 154, y: elbowY },
        lHand: { x: 94, y: handY },
        rHand: { x: 146, y: handY },
        lKnee: { x: 108, y: 149 },
        rKnee: { x: 132, y: 149 },
        lFoot: { x: 104, y: groundY },
        rFoot: { x: 136, y: groundY },
        bar: [{ x: 74, y: handY }, { x: 166, y: handY }],
        activeGlow: [{ x: 100, y: 76 }, { x: 140, y: 76 }],
        groundY,
      };
    }

    case 'fly_chest': {
      const spread = lerp(52, 8, p);
      const elbowY = lerp(88, 94, p);
      return {
        head: { x: 120, y: 56 },
        neck: { x: 120, y: 72 },
        pelvis: { x: 120, y: 118 },
        lShoulder: { x: 100, y: 78 },
        rShoulder: { x: 140, y: 78 },
        lElbow: { x: 120 - spread * 0.9, y: elbowY },
        rElbow: { x: 120 + spread * 0.9, y: elbowY },
        lHand: { x: 120 - spread, y: lerp(80, 96, p) },
        rHand: { x: 120 + spread, y: lerp(80, 96, p) },
        lKnee: { x: 108, y: 148 },
        rKnee: { x: 132, y: 148 },
        lFoot: { x: 104, y: groundY },
        rFoot: { x: 136, y: groundY },
        activeGlow: [{ x: 120, y: 88 }],
        groundY,
      };
    }

    case 'lateral_raise': {
      const angle = lerp(0.18, 1.48, p);
      const armLen = 46;
      const lx = 100 - Math.sin(angle) * armLen;
      const ly = 78 + Math.cos(angle) * armLen;
      const rx = 140 + Math.sin(angle) * armLen;
      const ry = 78 + Math.cos(angle) * armLen;
      return {
        head: { x: 120, y: 56 },
        neck: { x: 120, y: 72 },
        pelvis: { x: 120, y: 120 },
        lShoulder: { x: 100, y: 78 },
        rShoulder: { x: 140, y: 78 },
        lElbow: lerpPt({ x: 100, y: 78 }, { x: lx, y: ly }, 0.52),
        rElbow: lerpPt({ x: 140, y: 78 }, { x: rx, y: ry }, 0.52),
        lHand: { x: lx, y: ly },
        rHand: { x: rx, y: ry },
        lKnee: { x: 110, y: 149 },
        rKnee: { x: 130, y: 149 },
        lFoot: { x: 106, y: groundY },
        rFoot: { x: 134, y: groundY },
        activeGlow: [{ x: 98, y: 76 }, { x: 142, y: 76 }],
        groundY,
      };
    }

    case 'curl_bicep': {
      const hand = lerpPt({ x: 130, y: 126 }, { x: 134, y: 74 }, p);
      return {
        head: { x: 112, y: 56 },
        neck: { x: 112, y: 72 },
        pelvis: { x: 114, y: 122 },
        lShoulder: { x: 106, y: 78 },
        rShoulder: { x: 118, y: 78 },
        lElbow: { x: 112, y: 106 },
        rElbow: { x: 122, y: 106 },
        lHand: { x: hand.x - 10, y: hand.y },
        rHand: hand,
        lKnee: { x: 112, y: 150 },
        rKnee: { x: 122, y: 150 },
        lFoot: { x: 112, y: groundY },
        rFoot: { x: 124, y: groundY },
        activeGlow: [{ x: 122, y: 92 }],
        groundY,
      };
    }

    case 'extension_tricep': {
      const hand = lerpPt({ x: 134, y: 102 }, { x: 132, y: 142 }, p);
      return {
        head: { x: 108, y: 58 },
        neck: { x: 108, y: 74 },
        pelvis: { x: 104, y: 122 },
        lShoulder: { x: 102, y: 80 },
        rShoulder: { x: 114, y: 80 },
        lElbow: { x: 118, y: 108 },
        rElbow: { x: 122, y: 108 },
        lHand: { x: hand.x - 6, y: hand.y },
        rHand: hand,
        lKnee: { x: 108, y: 150 },
        rKnee: { x: 116, y: 150 },
        lFoot: { x: 104, y: groundY },
        rFoot: { x: 116, y: groundY },
        activeGlow: [{ x: 112, y: 96 }],
        groundY,
      };
    }

    case 'pullup': {
      const lift = lerp(0, 44, p);
      const yPelvis = 148 - lift;
      const yNeck = 96 - lift;
      const yHead = 80 - lift;
      return {
        head: { x: 120, y: yHead },
        neck: { x: 120, y: yNeck },
        pelvis: { x: 120, y: yPelvis },
        lShoulder: { x: 102, y: yNeck + 6 },
        rShoulder: { x: 138, y: yNeck + 6 },
        lElbow: lerpPt({ x: 96, y: 72 }, { x: 84, y: 76 }, p),
        rElbow: lerpPt({ x: 144, y: 72 }, { x: 156, y: 76 }, p),
        lHand: { x: 88, y: 36 },
        rHand: { x: 152, y: 36 },
        lKnee: { x: 112, y: yPelvis + 24 },
        rKnee: { x: 128, y: yPelvis + 24 },
        lFoot: { x: 116, y: yPelvis + 42 },
        rFoot: { x: 124, y: yPelvis + 42 },
        pullBar: { x1: 60, y1: 36, x2: 180, y2: 36 },
        activeGlow: [{ x: 105, y: yNeck + 18 }, { x: 135, y: yNeck + 18 }],
        groundY,
      };
    }

    case 'pulldown': {
      const barY = lerp(42, 86, p);
      const elY = lerp(64, 102, p);
      return {
        head: { x: 120, y: 66 },
        neck: { x: 120, y: 80 },
        pelvis: { x: 120, y: 128 },
        lShoulder: { x: 102, y: 84 },
        rShoulder: { x: 138, y: 84 },
        lElbow: { x: lerp(96, 86, p), y: elY },
        rElbow: { x: lerp(144, 154, p), y: elY },
        lHand: { x: 82, y: barY },
        rHand: { x: 158, y: barY },
        lKnee: { x: 106, y: 146 },
        rKnee: { x: 134, y: 146 },
        lFoot: { x: 106, y: groundY },
        rFoot: { x: 134, y: groundY },
        pullBar: { x1: 68, y1: barY, x2: 172, y2: barY },
        activeGlow: [{ x: 104, y: 98 }, { x: 136, y: 98 }],
        groundY,
      };
    }

    case 'row_bent': {
      const pull = lerp(0, 1, p);
      const hand = lerpPt({ x: 148, y: 138 }, { x: 124, y: 108 }, pull);
      const elbow = lerpPt({ x: 138, y: 112 }, { x: 104, y: 84 }, pull);
      return {
        head: { x: 148, y: 74 },
        neck: { x: 134, y: 82 },
        pelvis: { x: 92, y: 114 },
        lShoulder: { x: 128, y: 84 },
        rShoulder: { x: 136, y: 88 },
        lElbow: elbow,
        rElbow: { x: elbow.x + 6, y: elbow.y + 4 },
        lHand: hand,
        rHand: { x: hand.x + 8, y: hand.y },
        lKnee: { x: 100, y: 148 },
        rKnee: { x: 108, y: 148 },
        lFoot: { x: 94, y: groundY },
        rFoot: { x: 106, y: groundY },
        bar: [{ x: hand.x - 16, y: hand.y }, { x: hand.x + 24, y: hand.y }],
        activeGlow: [{ x: 114, y: 96 }],
        groundY,
      };
    }

    case 'squat': {
      const depth = p;
      const pelvis = lerpPt({ x: 116, y: 104 }, { x: 92, y: 140 }, depth);
      const neck = lerpPt({ x: 118, y: 60 }, { x: 116, y: 90 }, depth);
      const head = lerpPt({ x: 120, y: 44 }, { x: 124, y: 74 }, depth);
      const knee = lerpPt({ x: 118, y: 142 }, { x: 136, y: 142 }, depth);
      return {
        head,
        neck,
        pelvis,
        lShoulder: { x: neck.x - 6, y: neck.y + 4 },
        rShoulder: { x: neck.x + 6, y: neck.y + 4 },
        lElbow: { x: neck.x - 16, y: neck.y + 20 },
        rElbow: { x: neck.x + 10, y: neck.y + 20 },
        lHand: { x: neck.x - 12, y: neck.y + 2 },
        rHand: { x: neck.x + 8, y: neck.y + 2 },
        lKnee: knee,
        rKnee: { x: knee.x + 8, y: knee.y },
        lFoot: { x: 114, y: groundY },
        rFoot: { x: 124, y: groundY },
        bar: [{ x: neck.x - 24, y: neck.y + 4 }, { x: neck.x + 24, y: neck.y + 4 }],
        activeGlow: [lerpPt(pelvis, knee, 0.5)],
        groundY,
      };
    }

    case 'deadlift': {
      const hinge = p;
      const pelvis = lerpPt({ x: 106, y: 112 }, { x: 82, y: 126 }, hinge);
      const neck = lerpPt({ x: 110, y: 68 }, { x: 136, y: 92 }, hinge);
      const head = lerpPt({ x: 112, y: 52 }, { x: 150, y: 80 }, hinge);
      const hand = lerpPt({ x: 118, y: 118 }, { x: 134, y: 154 }, hinge);
      return {
        head,
        neck,
        pelvis,
        lShoulder: { x: neck.x - 4, y: neck.y + 4 },
        rShoulder: { x: neck.x + 4, y: neck.y + 6 },
        lElbow: lerpPt(neck, hand, 0.5),
        rElbow: lerpPt(neck, hand, 0.5),
        lHand: hand,
        rHand: { x: hand.x + 6, y: hand.y },
        lKnee: lerpPt({ x: 110, y: 148 }, { x: 104, y: 152 }, hinge),
        rKnee: lerpPt({ x: 116, y: 148 }, { x: 112, y: 152 }, hinge),
        lFoot: { x: 108, y: groundY },
        rFoot: { x: 118, y: groundY },
        bar: [{ x: hand.x - 16, y: hand.y }, { x: hand.x + 22, y: hand.y }],
        activeGlow: [lerpPt(pelvis, { x: 104, y: 150 }, 0.5)],
        groundY,
      };
    }

    case 'lunge': {
      const d = p;
      const yDrop = lerp(0, 30, d);
      return {
        head: { x: 116, y: 46 + yDrop },
        neck: { x: 116, y: 62 + yDrop },
        pelvis: { x: 114, y: 108 + yDrop },
        lShoulder: { x: 108, y: 68 + yDrop },
        rShoulder: { x: 122, y: 68 + yDrop },
        lElbow: { x: 104, y: 94 + yDrop },
        rElbow: { x: 126, y: 94 + yDrop },
        lHand: { x: 106, y: 116 + yDrop },
        rHand: { x: 126, y: 116 + yDrop },
        lKnee: { x: 144, y: lerp(142, 138, d) },
        rKnee: { x: 84, y: lerp(146, 170, d) },
        lFoot: { x: 148, y: groundY },
        rFoot: { x: 64, y: groundY },
        activeGlow: [{ x: 132, y: 126 + yDrop * 0.4 }],
        groundY,
      };
    }

    case 'leg_press': {
      const ext = lerp(0, 1, p);
      const foot = lerpPt({ x: 134, y: 122 }, { x: 168, y: 96 }, ext);
      const knee = lerpPt({ x: 104, y: 114 }, { x: 136, y: 118 }, ext);
      return {
        head: { x: 64, y: 96 },
        neck: { x: 74, y: 108 },
        pelvis: { x: 96, y: 142 },
        lShoulder: { x: 74, y: 110 },
        rShoulder: { x: 82, y: 112 },
        lElbow: { x: 84, y: 132 },
        rElbow: { x: 90, y: 132 },
        lHand: { x: 94, y: 144 },
        rHand: { x: 98, y: 144 },
        lKnee: knee,
        rKnee: { x: knee.x + 4, y: knee.y + 4 },
        lFoot: foot,
        rFoot: { x: foot.x + 4, y: foot.y + 4 },
        bench: { x1: 56, y1: 96, x2: 100, y2: 148 },
        activeGlow: [lerpPt({ x: 96, y: 142 }, knee, 0.5)],
        groundY,
      };
    }

    case 'leg_extension': {
      const foot = lerpPt({ x: 130, y: 168 }, { x: 176, y: 136 }, p);
      return {
        head: { x: 86, y: 68 },
        neck: { x: 86, y: 84 },
        pelvis: { x: 94, y: 132 },
        lShoulder: { x: 82, y: 88 },
        rShoulder: { x: 92, y: 88 },
        lElbow: { x: 86, y: 114 },
        rElbow: { x: 94, y: 114 },
        lHand: { x: 96, y: 132 },
        rHand: { x: 102, y: 132 },
        lKnee: { x: 134, y: 134 },
        rKnee: { x: 136, y: 136 },
        lFoot: foot,
        rFoot: { x: foot.x + 2, y: foot.y + 2 },
        bench: { x1: 78, y1: 138, x2: 132, y2: 138 },
        activeGlow: [{ x: 116, y: 130 }],
        groundY,
      };
    }

    case 'leg_curl': {
      const foot = lerpPt({ x: 176, y: 132 }, { x: 124, y: 172 }, p);
      return {
        head: { x: 86, y: 68 },
        neck: { x: 86, y: 84 },
        pelvis: { x: 94, y: 130 },
        lShoulder: { x: 82, y: 88 },
        rShoulder: { x: 92, y: 88 },
        lElbow: { x: 96, y: 110 },
        rElbow: { x: 102, y: 110 },
        lHand: { x: 118, y: 118 },
        rHand: { x: 122, y: 118 },
        lKnee: { x: 134, y: 132 },
        rKnee: { x: 136, y: 134 },
        lFoot: foot,
        rFoot: { x: foot.x + 2, y: foot.y + 2 },
        bench: { x1: 78, y1: 136, x2: 130, y2: 136 },
        activeGlow: [{ x: 124, y: 152 }],
        groundY,
      };
    }

    case 'hip_thrust': {
      const pelvisY = lerp(164, 124, p);
      return {
        head: { x: 64, y: 114 },
        neck: { x: 76, y: 124 },
        pelvis: { x: 122, y: pelvisY },
        lShoulder: { x: 78, y: 126 },
        rShoulder: { x: 82, y: 126 },
        lElbow: { x: 96, y: 138 },
        rElbow: { x: 100, y: 138 },
        lHand: { x: 120, y: pelvisY - 4 },
        rHand: { x: 124, y: pelvisY - 4 },
        lKnee: { x: 162, y: 128 },
        rKnee: { x: 166, y: 128 },
        lFoot: { x: 164, y: groundY },
        rFoot: { x: 168, y: groundY },
        bench: { x1: 42, y1: 128, x2: 86, y2: 128 },
        bar: [{ x: 106, y: pelvisY - 6 }, { x: 138, y: pelvisY - 6 }],
        activeGlow: [{ x: 122, y: pelvisY }],
        groundY,
      };
    }

    case 'calf_raise': {
      const lift = lerp(0, 14, p);
      return {
        head: { x: 120, y: 52 - lift },
        neck: { x: 120, y: 68 - lift },
        pelvis: { x: 120, y: 116 - lift },
        lShoulder: { x: 104, y: 74 - lift },
        rShoulder: { x: 136, y: 74 - lift },
        lElbow: { x: 100, y: 102 - lift },
        rElbow: { x: 140, y: 102 - lift },
        lHand: { x: 100, y: 126 - lift },
        rHand: { x: 140, y: 126 - lift },
        lKnee: { x: 110, y: 146 - lift },
        rKnee: { x: 130, y: 146 - lift },
        lFoot: { x: 112, y: groundY },
        rFoot: { x: 132, y: groundY },
        activeGlow: [{ x: 110, y: 162 - lift * 0.5 }, { x: 130, y: 162 - lift * 0.5 }],
        groundY,
      };
    }

    case 'dip': {
      const drop = lerp(0, 28, p);
      return {
        head: { x: 120, y: 58 + drop },
        neck: { x: 120, y: 74 + drop },
        pelvis: { x: 114, y: 120 + drop },
        lShoulder: { x: 104, y: 78 + drop },
        rShoulder: { x: 136, y: 78 + drop },
        lElbow: { x: 96, y: lerp(96, 86, p) },
        rElbow: { x: 144, y: lerp(96, 86, p) },
        lHand: { x: 98, y: 118 },
        rHand: { x: 142, y: 118 },
        lKnee: { x: 108, y: 146 + drop * 0.6 },
        rKnee: { x: 120, y: 146 + drop * 0.6 },
        lFoot: { x: 96, y: 162 + drop * 0.4 },
        rFoot: { x: 108, y: 162 + drop * 0.4 },
        pullBar: { x1: 84, y1: 118, x2: 156, y2: 118 },
        activeGlow: [{ x: 120, y: 86 + drop }],
        groundY,
      };
    }

    case 'plank': {
      const breathe = p * 2.5;
      return {
        head: { x: 54, y: 138 + breathe },
        neck: { x: 68, y: 142 + breathe },
        pelvis: { x: 128, y: 146 + breathe },
        lShoulder: { x: 74, y: 144 + breathe },
        rShoulder: { x: 78, y: 144 + breathe },
        lElbow: { x: 72, y: groundY - 4 },
        rElbow: { x: 78, y: groundY - 4 },
        lHand: { x: 54, y: groundY - 4 },
        rHand: { x: 58, y: groundY - 4 },
        lKnee: { x: 158, y: 158 },
        rKnee: { x: 162, y: 158 },
        lFoot: { x: 188, y: groundY },
        rFoot: { x: 192, y: groundY },
        activeGlow: [{ x: 108, y: 146 + breathe }],
        groundY,
      };
    }

    case 'crunch': {
      const curl = p;
      const head = lerpPt({ x: 68, y: 156 }, { x: 100, y: 118 }, curl);
      const neck = lerpPt({ x: 80, y: 160 }, { x: 108, y: 132 }, curl);
      return {
        head,
        neck,
        pelvis: { x: 138, y: 168 },
        lShoulder: { x: neck.x + 2, y: neck.y + 4 },
        rShoulder: { x: neck.x + 8, y: neck.y + 4 },
        lElbow: { x: head.x + 8, y: head.y + 8 },
        rElbow: { x: head.x + 14, y: head.y + 8 },
        lHand: { x: head.x + 4, y: head.y - 4 },
        rHand: { x: head.x + 8, y: head.y - 4 },
        lKnee: { x: 164, y: 138 },
        rKnee: { x: 168, y: 140 },
        lFoot: { x: 188, y: groundY },
        rFoot: { x: 192, y: groundY },
        activeGlow: [{ x: 122, y: 156 }],
        groundY,
      };
    }

    case 'mobility_stretch': {
      const open = p;
      return {
        head: { x: 120, y: 66 },
        neck: { x: 120, y: 80 },
        pelvis: { x: 114, y: 132 },
        lShoulder: { x: 104, y: 84 },
        rShoulder: { x: 136, y: 84 },
        lElbow: lerpPt({ x: 96, y: 108 }, { x: 76, y: 74 }, open),
        rElbow: lerpPt({ x: 144, y: 108 }, { x: 164, y: 74 }, open),
        lHand: lerpPt({ x: 100, y: 128 }, { x: 64, y: 56 }, open),
        rHand: lerpPt({ x: 140, y: 128 }, { x: 176, y: 56 }, open),
        lKnee: { x: 144, y: 152 },
        rKnee: { x: 86, y: 168 },
        lFoot: { x: 148, y: groundY },
        rFoot: { x: 62, y: groundY },
        activeGlow: [{ x: 120, y: 92 }],
        groundY,
      };
    }

    /* ======================== PLANK TRAINER (4) ======================== */
    case 'plank_knee': {
      const breathe = p * 1.8;
      const head = { x: 64, y: 130 + breathe };
      const neck = { x: 78, y: 136 + breathe };
      const pelvis = { x: 132, y: 152 + breathe * 0.7 };
      return {
        head,
        neck,
        pelvis,
        lShoulder: { x: 82, y: 139 + breathe },
        rShoulder: { x: 86, y: 140 + breathe },
        lElbow: { x: 80, y: groundY - 4 },
        rElbow: { x: 86, y: groundY - 4 },
        lHand: { x: 60, y: groundY - 4 },
        rHand: { x: 65, y: groundY - 4 },
        lKnee: { x: 162, y: groundY - 3 },
        rKnee: { x: 167, y: groundY - 3 },
        lFoot: { x: 190, y: groundY - 12 },
        rFoot: { x: 195, y: groundY - 12 },
        floorMat: { x1: 42, x2: 204 },
        alignmentLine: [neck, { x: 164, y: groundY - 3 }],
        activeGlow: [{ x: 112, y: 146 + breathe }],
        groundY,
      };
    }

    case 'plank_forearm': {
      const breathe = p * 1.8;
      const head = { x: 52, y: 136 + breathe };
      const neck = { x: 66, y: 142 + breathe };
      const pelvis = { x: 126, y: 146 + breathe * 0.6 };
      return {
        head,
        neck,
        pelvis,
        lShoulder: { x: 72, y: 144 + breathe },
        rShoulder: { x: 76, y: 145 + breathe },
        lElbow: { x: 70, y: groundY - 4 },
        rElbow: { x: 76, y: groundY - 4 },
        lHand: { x: 52, y: groundY - 4 },
        rHand: { x: 57, y: groundY - 4 },
        lKnee: { x: 158, y: 158 },
        rKnee: { x: 162, y: 159 },
        lFoot: { x: 188, y: groundY - 2 },
        rFoot: { x: 193, y: groundY - 2 },
        floorMat: { x1: 38, x2: 204 },
        alignmentLine: [neck, { x: 190, y: groundY - 4 }],
        activeGlow: [{ x: 106, y: 146 + breathe }],
        groundY,
      };
    }

    case 'plank_standard': {
      const breathe = p * 1.5;
      const neck = { x: 76, y: 116 + breathe };
      const pelvis = { x: 134, y: 138 + breathe * 0.6 };
      return {
        head: { x: 62, y: 107 + breathe },
        neck,
        pelvis,
        lShoulder: { x: 80, y: 120 + breathe },
        rShoulder: { x: 85, y: 122 + breathe },
        lElbow: { x: 78, y: 150 },
        rElbow: { x: 84, y: 150 },
        lHand: { x: 78, y: groundY - 2 },
        rHand: { x: 84, y: groundY - 2 },
        lKnee: { x: 162, y: 155 },
        rKnee: { x: 166, y: 156 },
        lFoot: { x: 192, y: groundY - 2 },
        rFoot: { x: 196, y: groundY - 2 },
        floorMat: { x1: 48, x2: 206 },
        alignmentLine: [neck, { x: 194, y: groundY - 4 }],
        activeGlow: [{ x: 112, y: 131 + breathe }],
        groundY,
      };
    }

    case 'plank_side': {
      const lift = p * 2.5;
      const neck = { x: 78, y: 118 - lift };
      const pelvis = { x: 132, y: 140 - lift };
      return {
        head: { x: 66, y: 108 - lift },
        neck,
        pelvis,
        lShoulder: { x: 80, y: 122 - lift }, // bottom arm supporting
        rShoulder: { x: 82, y: 114 - lift }, // top shoulder
        lElbow: { x: 76, y: groundY - 4 },
        lHand: { x: 58, y: groundY - 4 },
        rElbow: { x: 84, y: 84 - lift }, // top arm reaching up
        rHand: { x: 84, y: 58 - lift },
        lKnee: { x: 162, y: 156 - lift * 0.5 },
        rKnee: { x: 162, y: 152 - lift * 0.5 },
        lFoot: { x: 190, y: groundY - 2 },
        rFoot: { x: 190, y: groundY - 8 },
        floorMat: { x1: 44, x2: 204 },
        alignmentLine: [neck, { x: 190, y: groundY - 5 }],
        activeGlow: [{ x: 116, y: 140 - lift }],
        groundY,
      };
    }

    /* ======================== CHIN-UP TRAINER (5) ======================== */
    case 'scapular_pull': {
      // Arms stay straight; shoulders depress and chest lifts subtly
      const lift = lerp(0, 12, p);
      const yNeck = 96 - lift;
      const yPelvis = 148 - lift;
      return {
        head: { x: 120, y: 78 - lift },
        neck: { x: 120, y: yNeck },
        pelvis: { x: 120, y: yPelvis },
        lShoulder: { x: 102, y: yNeck + 5 },
        rShoulder: { x: 138, y: yNeck + 5 },
        lElbow: { x: 96, y: lerp(64, 62, p) },
        rElbow: { x: 144, y: lerp(64, 62, p) },
        lHand: { x: 92, y: 34 },
        rHand: { x: 148, y: 34 },
        lKnee: { x: 114, y: yPelvis + 24 },
        rKnee: { x: 126, y: yPelvis + 24 },
        lFoot: { x: 116, y: yPelvis + 42 },
        rFoot: { x: 124, y: yPelvis + 42 },
        pullBar: { x1: 60, y1: 34, x2: 180, y2: 34 },
        activeGlow: [{ x: 102, y: yNeck + 8 }, { x: 138, y: yNeck + 8 }],
        groundY,
      };
    }

    case 'chinup_hold': {
      // Isometric top position with chin cleanly above bar
      const tremor = Math.sin(p * Math.PI * 2) * 1.2;
      const yHead = 28 + tremor;
      const yNeck = 46 + tremor;
      const yPelvis = 98 + tremor;
      return {
        head: { x: 120, y: yHead },
        neck: { x: 120, y: yNeck },
        pelvis: { x: 120, y: yPelvis },
        lShoulder: { x: 102, y: yNeck + 6 },
        rShoulder: { x: 138, y: yNeck + 6 },
        lElbow: { x: 88, y: 74 + tremor },
        rElbow: { x: 152, y: 74 + tremor },
        lHand: { x: 96, y: 36 },
        rHand: { x: 144, y: 36 },
        lKnee: { x: 112, y: yPelvis + 24 },
        rKnee: { x: 128, y: yPelvis + 24 },
        lFoot: { x: 116, y: yPelvis + 44 },
        rFoot: { x: 124, y: yPelvis + 44 },
        pullBar: { x1: 60, y1: 36, x2: 180, y2: 36 },
        activeGlow: [{ x: 100, y: yNeck + 20 }, { x: 140, y: yNeck + 20 }],
        groundY,
      };
    }

    case 'chinup_negative': {
      // Starts at top (chin over bar), slowly lowers to dead hang
      const drop = lerp(0, 50, p);
      const yHead = 28 + drop;
      const yNeck = 46 + drop;
      const yPelvis = 98 + drop;
      return {
        head: { x: 120, y: yHead },
        neck: { x: 120, y: yNeck },
        pelvis: { x: 120, y: yPelvis },
        lShoulder: { x: 102, y: yNeck + 6 },
        rShoulder: { x: 138, y: yNeck + 6 },
        lElbow: lerpPt({ x: 88, y: 74 }, { x: 98, y: 68 }, p),
        rElbow: lerpPt({ x: 152, y: 74 }, { x: 142, y: 68 }, p),
        lHand: { x: 96, y: 36 },
        rHand: { x: 144, y: 36 },
        lKnee: { x: 114, y: yPelvis + 22 },
        rKnee: { x: 126, y: yPelvis + 22 },
        lFoot: { x: 116, y: Math.min(groundY - 4, yPelvis + 40) },
        rFoot: { x: 124, y: Math.min(groundY - 4, yPelvis + 40) },
        pullBar: { x1: 60, y1: 36, x2: 180, y2: 36 },
        activeGlow: [{ x: 104, y: yNeck + 18 }, { x: 136, y: yNeck + 18 }],
        groundY,
      };
    }

    case 'chinup_assisted': {
      // Resistance band looped from pull-up bar under the knee
      const lift = lerp(0, 44, p);
      const yHead = 76 - lift;
      const yNeck = 92 - lift;
      const yPelvis = 142 - lift;
      const lKnee = { x: 114, y: yPelvis + 20 };
      return {
        head: { x: 120, y: yHead },
        neck: { x: 120, y: yNeck },
        pelvis: { x: 120, y: yPelvis },
        lShoulder: { x: 102, y: yNeck + 6 },
        rShoulder: { x: 138, y: yNeck + 6 },
        lElbow: lerpPt({ x: 96, y: 70 }, { x: 86, y: 72 }, p),
        rElbow: lerpPt({ x: 144, y: 70 }, { x: 154, y: 72 }, p),
        lHand: { x: 96, y: 36 },
        rHand: { x: 144, y: 36 },
        lKnee,
        rKnee: { x: 126, y: yPelvis + 22 },
        lFoot: { x: 104, y: yPelvis + 30 },
        rFoot: { x: 124, y: yPelvis + 38 },
        pullBar: { x1: 60, y1: 36, x2: 180, y2: 36 },
        band: [{ x: 120, y: 36 }, { x: 120, y: lKnee.y + 4 }],
        activeGlow: [{ x: 104, y: yNeck + 16 }, { x: 136, y: yNeck + 16 }],
        groundY,
      };
    }

    case 'chinup_standard': {
      // Supinated underhand grip (hands closer together), full pull above bar
      const lift = lerp(0, 48, p);
      const yHead = 76 - lift;
      const yNeck = 92 - lift;
      const yPelvis = 144 - lift;
      return {
        head: { x: 120, y: yHead },
        neck: { x: 120, y: yNeck },
        pelvis: { x: 120, y: yPelvis },
        lShoulder: { x: 102, y: yNeck + 6 },
        rShoulder: { x: 138, y: yNeck + 6 },
        lElbow: lerpPt({ x: 96, y: 70 }, { x: 88, y: 74 }, p),
        rElbow: lerpPt({ x: 144, y: 70 }, { x: 152, y: 74 }, p),
        lHand: { x: 98, y: 36 },
        rHand: { x: 142, y: 36 },
        lKnee: { x: 113, y: yPelvis + 22 },
        rKnee: { x: 127, y: yPelvis + 22 },
        lFoot: { x: 116, y: Math.min(groundY - 2, yPelvis + 40) },
        rFoot: { x: 124, y: Math.min(groundY - 2, yPelvis + 40) },
        pullBar: { x1: 60, y1: 36, x2: 180, y2: 36 },
        activeGlow: [{ x: 105, y: yNeck + 16 }, { x: 135, y: yNeck + 16 }],
        groundY,
      };
    }

    /* ======================== SIT-UP TRAINER (5) ======================== */
    case 'dead_bug': {
      // Supine, lower back flat; opposite arm and leg extend smoothly
      const ext = p;
      return {
        head: { x: 64, y: 162 },
        neck: { x: 78, y: 166 },
        pelvis: { x: 134, y: 168 },
        lShoulder: { x: 82, y: 164 },
        rShoulder: { x: 86, y: 166 },
        // Opposite arm: left stays up, right extends back overhead
        lElbow: { x: 82, y: 138 },
        lHand: { x: 82, y: 112 },
        rElbow: lerpPt({ x: 86, y: 140 }, { x: 62, y: 154 }, ext),
        rHand: lerpPt({ x: 86, y: 114 }, { x: 40, y: 158 }, ext),
        // Opposite leg: right stays bent 90 deg, left extends straight near ground
        rKnee: { x: 138, y: 128 },
        rFoot: { x: 166, y: 128 },
        lKnee: lerpPt({ x: 134, y: 128 }, { x: 166, y: 158 }, ext),
        lFoot: lerpPt({ x: 162, y: 128 }, { x: 198, y: 164 }, ext),
        floorMat: { x1: 34, x2: 206 },
        activeGlow: [{ x: 112, y: 162 }],
        groundY,
      };
    }

    case 'situp_crunch': {
      const curl = p;
      const head = lerpPt({ x: 66, y: 160 }, { x: 96, y: 124 }, curl);
      const neck = lerpPt({ x: 78, y: 164 }, { x: 104, y: 138 }, curl);
      return {
        head,
        neck,
        pelvis: { x: 138, y: 168 },
        lShoulder: { x: neck.x + 2, y: neck.y + 4 },
        rShoulder: { x: neck.x + 8, y: neck.y + 4 },
        lElbow: { x: head.x + 8, y: head.y + 8 },
        rElbow: { x: head.x + 14, y: head.y + 8 },
        lHand: { x: head.x + 4, y: head.y - 4 },
        rHand: { x: head.x + 8, y: head.y - 4 },
        lKnee: { x: 166, y: 138 },
        rKnee: { x: 170, y: 140 },
        lFoot: { x: 188, y: groundY - 2 },
        rFoot: { x: 192, y: groundY - 2 },
        floorMat: { x1: 42, x2: 204 },
        activeGlow: [{ x: 118, y: 156 }],
        groundY,
      };
    }

    case 'reverse_crunch': {
      // Torso stays grounded, pelvis curls up pulling knees toward chest
      const curl = p;
      const pelvis = lerpPt({ x: 136, y: 168 }, { x: 122, y: 148 }, curl);
      const knee = lerpPt({ x: 154, y: 136 }, { x: 114, y: 116 }, curl);
      const foot = lerpPt({ x: 180, y: 142 }, { x: 138, y: 108 }, curl);
      return {
        head: { x: 64, y: 162 },
        neck: { x: 78, y: 166 },
        pelvis,
        lShoulder: { x: 84, y: 166 },
        rShoulder: { x: 88, y: 168 },
        lElbow: { x: 96, y: 172 },
        rElbow: { x: 102, y: 172 },
        lHand: { x: 118, y: groundY - 3 },
        rHand: { x: 122, y: groundY - 3 },
        lKnee: knee,
        rKnee: { x: knee.x + 4, y: knee.y + 3 },
        lFoot: foot,
        rFoot: { x: foot.x + 4, y: foot.y + 3 },
        floorMat: { x1: 42, x2: 204 },
        activeGlow: [{ x: 122, y: 158 }],
        groundY,
      };
    }

    case 'situp_standard': {
      // Full torso curl from flat to upright near knees
      const curl = p;
      const neck = lerpPt({ x: 76, y: 164 }, { x: 134, y: 106 }, curl);
      const head = lerpPt({ x: 60, y: 160 }, { x: 138, y: 88 }, curl);
      return {
        head,
        neck,
        pelvis: { x: 136, y: 168 },
        lShoulder: { x: neck.x, y: neck.y + 4 },
        rShoulder: { x: neck.x + 5, y: neck.y + 4 },
        lElbow: { x: head.x + 10, y: head.y + 8 },
        rElbow: { x: head.x + 14, y: head.y + 10 },
        lHand: { x: head.x + 4, y: head.y - 2 },
        rHand: { x: head.x + 8, y: head.y - 2 },
        lKnee: { x: 166, y: 138 },
        rKnee: { x: 170, y: 140 },
        lFoot: { x: 190, y: groundY - 2 },
        rFoot: { x: 194, y: groundY - 2 },
        floorMat: { x1: 42, x2: 204 },
        activeGlow: [{ x: 126, y: 148 }],
        groundY,
      };
    }

    case 'bicycle_crunch': {
      // Alternating elbow-to-opposite-knee drive
      const swing = (p - 0.5) * 2; // -1..1
      const c = Math.max(0, swing);
      const neck = lerpPt({ x: 84, y: 152 }, { x: 104, y: 130 }, Math.abs(swing));
      const head = lerpPt({ x: 72, y: 142 }, { x: 98, y: 114 }, Math.abs(swing));
      return {
        head,
        neck,
        pelvis: { x: 136, y: 168 },
        lShoulder: { x: neck.x, y: neck.y + 4 },
        rShoulder: { x: neck.x + 8, y: neck.y + 4 },
        lElbow: { x: neck.x + 14 + c * 12, y: neck.y - 2 },
        rElbow: { x: neck.x + 10 - c * 4, y: neck.y + 6 },
        lHand: { x: head.x + 6, y: head.y },
        rHand: { x: head.x + 10, y: head.y },
        lKnee: lerpPt({ x: 164, y: 146 }, { x: 124, y: 122 }, (swing + 1) / 2),
        rKnee: lerpPt({ x: 124, y: 122 }, { x: 168, y: 148 }, (swing + 1) / 2),
        lFoot: lerpPt({ x: 196, y: 142 }, { x: 146, y: 138 }, (swing + 1) / 2),
        rFoot: lerpPt({ x: 146, y: 138 }, { x: 198, y: 146 }, (swing + 1) / 2),
        floorMat: { x1: 42, x2: 204 },
        activeGlow: [{ x: 118, y: 150 }],
        groundY,
      };
    }

    /* ======================== PUSH-UP TRAINER (7) ======================== */
    case 'pushup_wall': {
      // Standing facing vertical wall on the right side
      const wallX = 166;
      const lean = p;
      const neck = lerpPt({ x: 118, y: 74 }, { x: 144, y: 84 }, lean);
      const pelvis = lerpPt({ x: 108, y: 120 }, { x: 122, y: 126 }, lean);
      const hand = { x: wallX - 2, y: 84 };
      return {
        head: lerpPt({ x: 120, y: 58 }, { x: 148, y: 68 }, lean),
        neck,
        pelvis,
        lShoulder: { x: neck.x, y: neck.y + 4 },
        rShoulder: { x: neck.x + 4, y: neck.y + 4 },
        lElbow: lerpPt({ x: 142, y: 86 }, { x: 146, y: 104 }, lean),
        rElbow: lerpPt({ x: 144, y: 88 }, { x: 148, y: 106 }, lean),
        lHand: hand,
        rHand: { x: hand.x, y: hand.y + 4 },
        lKnee: lerpPt({ x: 104, y: 148 }, { x: 112, y: 152 }, lean),
        rKnee: lerpPt({ x: 108, y: 148 }, { x: 116, y: 152 }, lean),
        lFoot: { x: 96, y: groundY },
        rFoot: { x: 102, y: groundY },
        wallX,
        activeGlow: [{ x: neck.x + 8, y: neck.y + 10 }],
        groundY,
      };
    }

    case 'pushup_incline': {
      // Hands elevated on bench at left, feet on floor at right
      const d = p;
      const neck = lerpPt({ x: 88, y: 98 }, { x: 86, y: 126 }, d);
      const pelvis = lerpPt({ x: 138, y: 134 }, { x: 140, y: 148 }, d);
      const hand = { x: 88, y: 132 };
      return {
        head: lerpPt({ x: 76, y: 86 }, { x: 72, y: 116 }, d),
        neck,
        pelvis,
        lShoulder: { x: neck.x, y: neck.y + 4 },
        rShoulder: { x: neck.x + 4, y: neck.y + 5 },
        lElbow: lerpPt({ x: 90, y: 118 }, { x: 108, y: 124 }, d),
        rElbow: lerpPt({ x: 94, y: 120 }, { x: 112, y: 126 }, d),
        lHand: hand,
        rHand: { x: hand.x + 4, y: hand.y },
        lKnee: lerpPt({ x: 164, y: 154 }, { x: 166, y: 162 }, d),
        rKnee: lerpPt({ x: 168, y: 154 }, { x: 170, y: 162 }, d),
        lFoot: { x: 192, y: groundY },
        rFoot: { x: 196, y: groundY },
        bench: { x1: 56, y1: 136, x2: 106, y2: 136 },
        alignmentLine: [neck, { x: 192, y: groundY - 2 }],
        activeGlow: [{ x: neck.x + 6, y: neck.y + 12 }],
        groundY,
      };
    }

    case 'pushup_knee': {
      // Knees resting on mat; torso lowers smoothly toward hands
      const d = p;
      const neck = lerpPt({ x: 76, y: 124 }, { x: 78, y: 154 }, d);
      const pelvis = lerpPt({ x: 124, y: 146 }, { x: 126, y: 164 }, d);
      return {
        head: lerpPt({ x: 64, y: 116 }, { x: 64, y: 146 }, d),
        neck,
        pelvis,
        lShoulder: { x: neck.x, y: neck.y + 4 },
        rShoulder: { x: neck.x + 5, y: neck.y + 4 },
        lElbow: lerpPt({ x: 78, y: 150 }, { x: 102, y: 154 }, d),
        rElbow: lerpPt({ x: 84, y: 150 }, { x: 106, y: 156 }, d),
        lHand: { x: 80, y: groundY - 2 },
        rHand: { x: 86, y: groundY - 2 },
        lKnee: { x: 162, y: groundY - 3 },
        rKnee: { x: 166, y: groundY - 3 },
        lFoot: { x: 192, y: groundY - 14 },
        rFoot: { x: 196, y: groundY - 14 },
        floorMat: { x1: 48, x2: 204 },
        alignmentLine: [neck, { x: 164, y: groundY - 3 }],
        activeGlow: [{ x: neck.x + 6, y: neck.y + 12 }],
        groundY,
      };
    }

    case 'pushup_standard': {
      const d = p;
      const neck = lerpPt({ x: 76, y: 116 }, { x: 76, y: 154 }, d);
      const pelvis = lerpPt({ x: 132, y: 138 }, { x: 132, y: 162 }, d);
      return {
        head: lerpPt({ x: 62, y: 108 }, { x: 60, y: 148 }, d),
        neck,
        pelvis,
        lShoulder: { x: neck.x, y: neck.y + 4 },
        rShoulder: { x: neck.x + 5, y: neck.y + 4 },
        lElbow: lerpPt({ x: 78, y: 148 }, { x: 102, y: 152 }, d),
        rElbow: lerpPt({ x: 84, y: 148 }, { x: 106, y: 154 }, d),
        lHand: { x: 80, y: groundY - 2 },
        rHand: { x: 86, y: groundY - 2 },
        lKnee: lerpPt({ x: 162, y: 156 }, { x: 164, y: 168 }, d),
        rKnee: lerpPt({ x: 166, y: 156 }, { x: 168, y: 168 }, d),
        lFoot: { x: 194, y: groundY - 2 },
        rFoot: { x: 198, y: groundY - 2 },
        alignmentLine: [neck, { x: 196, y: groundY - 4 }],
        activeGlow: [{ x: neck.x + 8, y: neck.y + 12 }],
        groundY,
      };
    }

    case 'pushup_wide': {
      // Wide-angle front-elevated view to clearly emphasize wide hands
      const d = p;
      const headY = lerp(84, 126, d);
      const neckY = lerp(96, 136, d);
      const shY = lerp(100, 140, d);
      const elY = lerp(136, 140, d);
      return {
        head: { x: 120, y: headY },
        neck: { x: 120, y: neckY },
        pelvis: { x: 120, y: lerp(128, 152, d) },
        lShoulder: { x: 98, y: shY },
        rShoulder: { x: 142, y: shY },
        lElbow: { x: lerp(78, 56, d), y: elY },
        rElbow: { x: lerp(162, 184, d), y: elY },
        lHand: { x: 64, y: groundY - 2 },
        rHand: { x: 176, y: groundY - 2 },
        lKnee: { x: 108, y: lerp(152, 162, d) },
        rKnee: { x: 132, y: lerp(152, 162, d) },
        lFoot: { x: 108, y: groundY - 2 },
        rFoot: { x: 132, y: groundY - 2 },
        activeGlow: [{ x: 120, y: shY + 6 }],
        groundY,
      };
    }

    case 'pushup_diamond': {
      // Front-perspective showing hands touching closely in diamond under sternum
      const d = p;
      const headY = lerp(82, 128, d);
      const neckY = lerp(94, 138, d);
      const shY = lerp(98, 142, d);
      return {
        head: { x: 120, y: headY },
        neck: { x: 120, y: neckY },
        pelvis: { x: 120, y: lerp(128, 152, d) },
        lShoulder: { x: 100, y: shY },
        rShoulder: { x: 140, y: shY },
        lElbow: { x: lerp(104, 88, d), y: lerp(136, 142, d) },
        rElbow: { x: lerp(136, 152, d), y: lerp(136, 142, d) },
        lHand: { x: 115, y: groundY - 2 },
        rHand: { x: 125, y: groundY - 2 },
        lKnee: { x: 108, y: lerp(152, 162, d) },
        rKnee: { x: 132, y: lerp(152, 162, d) },
        lFoot: { x: 108, y: groundY - 2 },
        rFoot: { x: 132, y: groundY - 2 },
        activeGlow: [{ x: 102, y: shY + 12 }, { x: 138, y: shY + 12 }],
        groundY,
      };
    }

    case 'pushup_decline': {
      // Feet elevated on bench on the right; head lower than hips
      const d = p;
      const neck = lerpPt({ x: 74, y: 122 }, { x: 74, y: 158 }, d);
      const pelvis = lerpPt({ x: 132, y: 122 }, { x: 132, y: 142 }, d);
      return {
        head: lerpPt({ x: 60, y: 116 }, { x: 58, y: 152 }, d),
        neck,
        pelvis,
        lShoulder: { x: neck.x, y: neck.y + 4 },
        rShoulder: { x: neck.x + 5, y: neck.y + 4 },
        lElbow: lerpPt({ x: 76, y: 152 }, { x: 100, y: 156 }, d),
        rElbow: lerpPt({ x: 82, y: 152 }, { x: 104, y: 158 }, d),
        lHand: { x: 78, y: groundY - 2 },
        rHand: { x: 84, y: groundY - 2 },
        lKnee: lerpPt({ x: 162, y: 126 }, { x: 162, y: 136 }, d),
        rKnee: lerpPt({ x: 166, y: 126 }, { x: 166, y: 136 }, d),
        lFoot: { x: 186, y: 132 },
        rFoot: { x: 190, y: 132 },
        bench: { x1: 166, y1: 136, x2: 208, y2: 136 },
        alignmentLine: [neck, { x: 186, y: 132 }],
        activeGlow: [{ x: neck.x + 6, y: neck.y + 10 }],
        groundY,
      };
    }

    /* ======================== SQUAT TRAINER (6) ======================== */
    case 'squat_chair': {
      // Sturdy chair behind lifter on the left; hips sit back to tap seat
      const d = p;
      const pelvis = lerpPt({ x: 122, y: 106 }, { x: 94, y: 132 }, d);
      const neck = lerpPt({ x: 126, y: 62 }, { x: 112, y: 88 }, d);
      const head = lerpPt({ x: 128, y: 46 }, { x: 118, y: 72 }, d);
      const knee = lerpPt({ x: 124, y: 142 }, { x: 140, y: 140 }, d);
      return {
        head,
        neck,
        pelvis,
        lShoulder: { x: neck.x - 4, y: neck.y + 4 },
        rShoulder: { x: neck.x + 4, y: neck.y + 4 },
        lElbow: lerpPt({ x: 134, y: 90 }, { x: 140, y: 94 }, d),
        rElbow: lerpPt({ x: 138, y: 92 }, { x: 144, y: 96 }, d),
        lHand: lerpPt({ x: 136, y: 112 }, { x: 162, y: 96 }, d),
        rHand: lerpPt({ x: 140, y: 114 }, { x: 166, y: 98 }, d),
        lKnee: knee,
        rKnee: { x: knee.x + 6, y: knee.y },
        lFoot: { x: 126, y: groundY },
        rFoot: { x: 134, y: groundY },
        chair: { x: 56, y: 136, w: 40, h: groundY - 136 },
        activeGlow: [lerpPt(pelvis, knee, 0.5)],
        groundY,
      };
    }

    case 'squat_bodyweight': {
      // Arms forward counterbalance, knees track cleanly over feet
      const d = p;
      const pelvis = lerpPt({ x: 116, y: 104 }, { x: 92, y: 140 }, d);
      const neck = lerpPt({ x: 118, y: 60 }, { x: 116, y: 92 }, d);
      const head = lerpPt({ x: 120, y: 44 }, { x: 124, y: 76 }, d);
      const knee = lerpPt({ x: 118, y: 142 }, { x: 138, y: 142 }, d);
      return {
        head,
        neck,
        pelvis,
        lShoulder: { x: neck.x - 4, y: neck.y + 4 },
        rShoulder: { x: neck.x + 4, y: neck.y + 4 },
        lElbow: lerpPt({ x: 122, y: 92 }, { x: 144, y: 94 }, d),
        rElbow: lerpPt({ x: 128, y: 94 }, { x: 148, y: 96 }, d),
        lHand: lerpPt({ x: 124, y: 114 }, { x: 168, y: 94 }, d),
        rHand: lerpPt({ x: 130, y: 116 }, { x: 172, y: 96 }, d),
        lKnee: knee,
        rKnee: { x: knee.x + 6, y: knee.y },
        lFoot: { x: 116, y: groundY },
        rFoot: { x: 124, y: groundY },
        activeGlow: [lerpPt(pelvis, knee, 0.5)],
        groundY,
      };
    }

    case 'squat_sumo': {
      // Front-view wide stance clearly distinguishing Sumo from standard squat
      const d = p;
      const pelvisY = lerp(108, 144, d);
      const neckY = lerp(64, 98, d);
      return {
        head: { x: 120, y: neckY - 16 },
        neck: { x: 120, y: neckY },
        pelvis: { x: 120, y: pelvisY },
        lShoulder: { x: 102, y: neckY + 5 },
        rShoulder: { x: 138, y: neckY + 5 },
        lElbow: { x: 104, y: neckY + 26 },
        rElbow: { x: 136, y: neckY + 26 },
        lHand: { x: 116, y: neckY + 40 },
        rHand: { x: 124, y: neckY + 40 },
        lKnee: { x: lerp(86, 66, d), y: lerp(142, 144, d) },
        rKnee: { x: lerp(154, 174, d), y: lerp(142, 144, d) },
        lFoot: { x: 64, y: groundY },
        rFoot: { x: 176, y: groundY },
        activeGlow: [{ x: 96, y: pelvisY + 8 }, { x: 144, y: pelvisY + 8 }],
        groundY,
      };
    }

    case 'squat_goblet': {
      // Dumbbell held upright snug against chest
      const d = p;
      const pelvis = lerpPt({ x: 114, y: 104 }, { x: 92, y: 142 }, d);
      const neck = lerpPt({ x: 118, y: 60 }, { x: 114, y: 92 }, d);
      const head = lerpPt({ x: 120, y: 44 }, { x: 120, y: 76 }, d);
      const knee = lerpPt({ x: 118, y: 142 }, { x: 138, y: 142 }, d);
      const dbPos = { x: neck.x + 14, y: neck.y + 18 };
      return {
        head,
        neck,
        pelvis,
        lShoulder: { x: neck.x - 4, y: neck.y + 4 },
        rShoulder: { x: neck.x + 4, y: neck.y + 4 },
        lElbow: { x: neck.x + 4, y: neck.y + 28 },
        rElbow: { x: neck.x + 10, y: neck.y + 28 },
        lHand: { x: dbPos.x - 2, y: dbPos.y },
        rHand: { x: dbPos.x + 2, y: dbPos.y },
        lKnee: knee,
        rKnee: { x: knee.x + 6, y: knee.y },
        lFoot: { x: 116, y: groundY },
        rFoot: { x: 124, y: groundY },
        dumbbells: [dbPos],
        activeGlow: [lerpPt(pelvis, knee, 0.5)],
        groundY,
      };
    }

    case 'squat_dumbbell': {
      // Dual dumbbells hanging vertically at outer thighs
      const d = p;
      const pelvis = lerpPt({ x: 116, y: 104 }, { x: 94, y: 140 }, d);
      const neck = lerpPt({ x: 118, y: 60 }, { x: 114, y: 92 }, d);
      const head = lerpPt({ x: 120, y: 44 }, { x: 122, y: 76 }, d);
      const knee = lerpPt({ x: 118, y: 142 }, { x: 138, y: 142 }, d);
      const lHand = { x: neck.x - 8, y: neck.y + 54 };
      const rHand = { x: neck.x + 12, y: neck.y + 54 };
      return {
        head,
        neck,
        pelvis,
        lShoulder: { x: neck.x - 5, y: neck.y + 4 },
        rShoulder: { x: neck.x + 5, y: neck.y + 4 },
        lElbow: { x: neck.x - 7, y: neck.y + 30 },
        rElbow: { x: neck.x + 9, y: neck.y + 30 },
        lHand,
        rHand,
        lKnee: knee,
        rKnee: { x: knee.x + 6, y: knee.y },
        lFoot: { x: 116, y: groundY },
        rFoot: { x: 124, y: groundY },
        dumbbells: [lHand, rHand],
        activeGlow: [lerpPt(pelvis, knee, 0.5)],
        groundY,
      };
    }

    case 'squat_bulgarian': {
      // Rear foot elevated on bench on left; deep single-leg drop on front right leg
      const d = p;
      const drop = lerp(0, 32, d);
      return {
        head: { x: 124, y: 46 + drop },
        neck: { x: 122, y: 62 + drop },
        pelvis: { x: 118, y: 108 + drop },
        lShoulder: { x: 116, y: 68 + drop },
        rShoulder: { x: 128, y: 68 + drop },
        lElbow: { x: 112, y: 94 + drop },
        rElbow: { x: 130, y: 94 + drop },
        lHand: { x: 114, y: 118 + drop },
        rHand: { x: 132, y: 118 + drop },
        // Front working leg (right)
        rKnee: { x: 156, y: lerp(144, 142, d) },
        rFoot: { x: 158, y: groundY },
        // Rear elevated leg (left)
        lKnee: { x: 96, y: lerp(140, 168, d) },
        lFoot: { x: 74, y: 134 },
        bench: { x1: 48, y1: 138, x2: 90, y2: 138 },
        activeGlow: [{ x: 142, y: 128 + drop * 0.4 }],
        groundY,
      };
    }

    case 'cardio_run':
    default: {
      const s = (p - 0.5) * 2; // -1 to 1
      return {
        head: { x: 124, y: 56 + Math.abs(s) * 4 },
        neck: { x: 120, y: 72 + Math.abs(s) * 4 },
        pelvis: { x: 114, y: 118 + Math.abs(s) * 4 },
        lShoulder: { x: 116, y: 76 },
        rShoulder: { x: 124, y: 76 },
        lElbow: { x: 116 + s * 18, y: 98 },
        rElbow: { x: 124 - s * 18, y: 98 },
        lHand: { x: 128 + s * 28, y: 90 },
        rHand: { x: 112 - s * 28, y: 90 },
        lKnee: { x: 116 + s * 26, y: 146 },
        rKnee: { x: 116 - s * 26, y: 146 },
        lFoot: { x: 106 + s * 36, y: groundY - Math.max(0, -s * 10) },
        rFoot: { x: 106 - s * 36, y: groundY - Math.max(0, s * 10) },
        activeGlow: [{ x: 116, y: 138 }],
        groundY,
      };
    }
  }
}

export interface StickmanDemoProps {
  animationType: AnimationArchetype;
  label: string;
  primaryMuscle: string;
  tempo: string;
  isIsometric?: boolean;
  compact?: boolean;
  autoPlay?: boolean;
  showControls?: boolean;
  onRepComplete?: () => void;
  externalPhase?: number;
  externalCycleLabel?: string;
  externalTempoLabel?: string;
  initialSpeed?: number;
}

export function StickmanDemo({
  animationType,
  label,
  primaryMuscle,
  tempo,
  isIsometric = false,
  compact = false,
  autoPlay = true,
  showControls = true,
  onRepComplete,
  externalPhase,
  externalCycleLabel,
  externalTempoLabel,
  initialSpeed = 1,
}: StickmanDemoProps) {
  const [playing, setPlaying] = useState(autoPlay);
  const [speed, setSpeed] = useState<number>(initialSpeed);
  const [phase, setPhase] = useState(0);
  const [cycleLabel, setCycleLabel] = useState<string>(isIsometric ? 'Bracing Hold' : 'Start Position');
  const lastTimeRef = useRef<number | null>(null);
  const progRef = useRef(0);
  const prevCycleRef = useRef(0);
  const controlled = typeof externalPhase === 'number';

  useEffect(() => {
    setSpeed(initialSpeed);
  }, [initialSpeed, animationType]);

  useEffect(() => {
    setPlaying(autoPlay);
    progRef.current = 0;
    setPhase(0);
  }, [animationType, autoPlay]);

  useEffect(() => {
    if (controlled || !playing) {
      lastTimeRef.current = null;
      return;
    }

    let rafId = 0;
    const cycleMs = (animationType === 'chinup_negative' ? 4600 : 3600) / speed;

    const tick = (now: number) => {
      if (lastTimeRef.current === null) lastTimeRef.current = now;
      const dt = Math.min(80, now - lastTimeRef.current);
      lastTimeRef.current = now;

      progRef.current += dt / cycleMs;
      const cycleCount = Math.floor(progRef.current);
      if (cycleCount > prevCycleRef.current) {
        prevCycleRef.current = cycleCount;
        onRepComplete?.();
      }
      const raw = progRef.current % 1;
      let p = 0;
      if (isIsometric) {
        p = 0.5 + 0.5 * Math.sin(raw * Math.PI * 2);
        setCycleLabel('Bracing Hold');
      } else if (animationType === 'chinup_negative') {
        if (raw < 0.14) {
          p = 0;
          setCycleLabel('Start Position');
        } else if (raw < 0.88) {
          p = smooth((raw - 0.14) / 0.74);
          setCycleLabel('Slow Lowering');
        } else {
          p = 1;
          setCycleLabel('End Position');
        }
      } else if (raw < 0.12) {
        p = 0;
        setCycleLabel('Start Position');
      } else if (raw < 0.44) {
        p = smooth((raw - 0.12) / 0.32);
        setCycleLabel('Movement Phase');
      } else if (raw < 0.58) {
        p = 1;
        setCycleLabel('End / Hold');
      } else if (raw < 0.92) {
        p = 1 - smooth((raw - 0.58) / 0.34);
        setCycleLabel('Return Phase');
      } else {
        p = 0;
        setCycleLabel('Start Position');
      }
      setPhase(p);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [controlled, playing, speed, onRepComplete, isIsometric, animationType]);

  const activePhase = controlled ? Math.max(0, Math.min(1, externalPhase)) : phase;
  const activeLabel = externalCycleLabel || cycleLabel;
  const activeTempoLabel = externalTempoLabel || tempo;
  const pose = buildPose(animationType, activePhase);
  const strokeMain = 'currentColor';

  return (
    <div className="rounded-2xl bg-[#EBECEF] dark:bg-[#0E1116] border border-[#E2E5EA] dark:border-[#262C36] overflow-hidden">
      <div className={`relative w-full ${compact ? 'h-40' : 'h-56 md:h-64'} flex items-center justify-center text-[#1C2027] dark:text-[#E5E9F0]`}>
        <div className="absolute top-3 left-3.5 text-[11px] font-medium text-[#5A6270] dark:text-[#949BA6] flex items-center gap-1.5">
          <span className="font-mono-num text-orange-600 dark:text-orange-400 font-semibold">{activeLabel}</span>
          <span aria-hidden="true">·</span>
          <span>Tempo {activeTempoLabel}</span>
        </div>

        <svg viewBox="0 0 240 200" className="w-full h-full max-w-[320px] select-none" aria-label={`Animated demonstration for ${label}`}>
          {/* Floor line */}
          <line x1="28" y1={pose.groundY || 178} x2="212" y2={pose.groundY || 178} stroke="currentColor" strokeOpacity="0.18" strokeWidth="2" strokeLinecap="round" />

          {/* Optional floor mat */}
          {pose.floorMat && (
            <line x1={pose.floorMat.x1} y1={(pose.groundY || 178) - 1} x2={pose.floorMat.x2} y2={(pose.groundY || 178) - 1} stroke="#F97316" strokeOpacity="0.32" strokeWidth="4" strokeLinecap="round" />
          )}

          {/* Optional wall (Wall Push-Up) */}
          {pose.wallX && (
            <g>
              <line x1={pose.wallX} y1="24" x2={pose.wallX} y2={pose.groundY || 178} stroke="#64748B" strokeWidth="5" strokeLinecap="round" />
              <line x1={pose.wallX + 6} y1="28" x2={pose.wallX + 6} y2={pose.groundY || 178} stroke="#64748B" strokeOpacity="0.25" strokeWidth="2" strokeDasharray="4 4" />
            </g>
          )}

          {/* Optional chair (Chair Squat) */}
          {pose.chair && (
            <g stroke="#64748B" strokeWidth="4" strokeLinecap="round">
              <line x1={pose.chair.x} y1={pose.chair.y - 44} x2={pose.chair.x} y2={pose.groundY || 178} />
              <line x1={pose.chair.x} y1={pose.chair.y} x2={pose.chair.x + pose.chair.w} y2={pose.chair.y} />
              <line x1={pose.chair.x + pose.chair.w - 2} y1={pose.chair.y} x2={pose.chair.x + pose.chair.w - 2} y2={pose.groundY || 178} />
            </g>
          )}

          {/* Optional bench */}
          {pose.bench && (
            <g stroke="#64748B" strokeWidth="5" strokeLinecap="round">
              <line x1={pose.bench.x1} y1={pose.bench.y1} x2={pose.bench.x2} y2={pose.bench.y2} />
              <line x1={pose.bench.x1 + 10} y1={pose.bench.y1 + 2} x2={pose.bench.x1 + 10} y2={pose.groundY || 178} strokeWidth="3" strokeOpacity="0.55" />
              <line x1={pose.bench.x2 - 12} y1={pose.bench.y2 + 2} x2={pose.bench.x2 - 12} y2={pose.groundY || 178} strokeWidth="3" strokeOpacity="0.55" />
            </g>
          )}

          {/* Optional pull-up / dip bar */}
          {pose.pullBar && (
            <line x1={pose.pullBar.x1} y1={pose.pullBar.y1} x2={pose.pullBar.x2} y2={pose.pullBar.y2} stroke="#F97316" strokeOpacity="0.8" strokeWidth="4" strokeLinecap="round" />
          )}

          {/* Optional assistance resistance band */}
          {pose.band && (
            <line x1={pose.band[0].x} y1={pose.band[0].y} x2={pose.band[1].x} y2={pose.band[1].y} stroke="#10B981" strokeWidth="3" strokeDasharray="5 3" strokeLinecap="round" />
          )}

          {/* Dashed neutral alignment line */}
          {pose.alignmentLine && (
            <line
              x1={pose.alignmentLine[0].x}
              y1={pose.alignmentLine[0].y}
              x2={pose.alignmentLine[1].x}
              y2={pose.alignmentLine[1].y}
              stroke="#10B981"
              strokeOpacity="0.55"
              strokeWidth="1.5"
              strokeDasharray="4 4"
            />
          )}

          {/* Active target muscle highlight */}
          {pose.activeGlow?.map((pt, i) => (
            <circle key={i} cx={pt.x} cy={pt.y} r="14" fill="#F97316" fillOpacity={0.2 + phase * 0.22} />
          ))}

          {/* Limbs (back side slightly dimmer) */}
          <g stroke={strokeMain} strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" opacity="0.52">
            <line x1={pose.pelvis.x} y1={pose.pelvis.y} x2={pose.lKnee.x} y2={pose.lKnee.y} />
            <line x1={pose.lKnee.x} y1={pose.lKnee.y} x2={pose.lFoot.x} y2={pose.lFoot.y} />
            <line x1={pose.lShoulder.x} y1={pose.lShoulder.y} x2={pose.lElbow.x} y2={pose.lElbow.y} />
            <line x1={pose.lElbow.x} y1={pose.lElbow.y} x2={pose.lHand.x} y2={pose.lHand.y} />
          </g>

          {/* Torso */}
          <line x1={pose.neck.x} y1={pose.neck.y} x2={pose.pelvis.x} y2={pose.pelvis.y} stroke={strokeMain} strokeWidth="7" strokeLinecap="round" />

          {/* Limbs (front side crisp) */}
          <g stroke={strokeMain} strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round">
            <line x1={pose.pelvis.x} y1={pose.pelvis.y} x2={pose.rKnee.x} y2={pose.rKnee.y} />
            <line x1={pose.rKnee.x} y1={pose.rKnee.y} x2={pose.rFoot.x} y2={pose.rFoot.y} />
            <line x1={pose.rShoulder.x} y1={pose.rShoulder.y} x2={pose.rElbow.x} y2={pose.rElbow.y} />
            <line x1={pose.rElbow.x} y1={pose.rElbow.y} x2={pose.rHand.x} y2={pose.rHand.y} />
          </g>

          {/* Head */}
          <circle cx={pose.head.x} cy={pose.head.y} r="10.5" fill={strokeMain} />

          {/* Dumbbells (Goblet / Dumbbell Squat) */}
          {pose.dumbbells?.map((d, i) => (
            <g key={i}>
              <rect x={d.x - 5} y={d.y - 9} width="10" height="18" rx="3" fill="#EA580C" />
              <line x1={d.x - 7} y1={d.y - 5} x2={d.x + 7} y2={d.y - 5} stroke="#FDBA74" strokeWidth="2" />
              <line x1={d.x - 7} y1={d.y + 5} x2={d.x + 7} y2={d.y + 5} stroke="#FDBA74" strokeWidth="2" />
            </g>
          ))}

          {/* Barbell / weight bar */}
          {pose.bar && (
            <g>
              <line x1={pose.bar[0].x} y1={pose.bar[0].y} x2={pose.bar[1].x} y2={pose.bar[1].y} stroke="#F97316" strokeWidth="4" strokeLinecap="round" />
              <circle cx={pose.bar[0].x} cy={pose.bar[0].y} r="6.5" fill="#EA580C" />
              <circle cx={pose.bar[1].x} cy={pose.bar[1].y} r="6.5" fill="#EA580C" />
            </g>
          )}
        </svg>

        <div className="absolute bottom-3 right-3.5 text-[11px] text-[#5A6270] dark:text-[#949BA6]">
          Target: <span className="font-semibold text-[#111318] dark:text-[#F2F4F7]">{primaryMuscle}</span>
        </div>
      </div>

      {showControls && (
        <div className="flex items-center justify-between gap-2 px-3.5 py-2 border-t border-[#E2E5EA] dark:border-[#262C36] bg-white/60 dark:bg-[#13161B]">
          <div className="flex items-center gap-1">
            <button
              onClick={() => setPlaying((v) => !v)}
              className="min-h-[36px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 text-[#111318] dark:text-[#F2F4F7] hover:bg-slate-200/70 dark:hover:bg-[#1C2027] transition-colors"
            >
              {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {playing ? 'Pause' : 'Play'}
            </button>
            <button
              onClick={() => {
                progRef.current = 0;
                setPhase(0);
                setPlaying(true);
              }}
              aria-label="Replay animation from start"
              className="min-h-[36px] px-2.5 flex items-center justify-center gap-1 rounded-lg text-xs font-semibold text-[#5A6270] dark:text-[#949BA6] hover:bg-slate-200/70 dark:hover:bg-[#1C2027] transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Replay</span>
            </button>
          </div>
          <div className="flex items-center gap-1">
            {[0.5, 0.75, 1, 1.5].map((s) => (
              <button
                key={s}
                onClick={() => setSpeed(s)}
                title={s <= 0.75 ? `Slow motion (${s}×)` : `Speed ${s}×`}
                className={`min-h-[32px] px-2 rounded-md text-[11px] font-mono-num font-semibold transition-colors ${
                  speed === s
                    ? 'bg-orange-600 text-white'
                    : 'text-[#5A6270] dark:text-[#949BA6] hover:bg-slate-200/70 dark:hover:bg-[#1C2027]'
                }`}
              >
                {s === 0.5 ? 'Slow 0.5×' : `${s}×`}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function StickmanAnimator({
  exercise,
  compact = false,
  autoPlay = true,
  showControls = true,
  onRepComplete,
  externalPhase,
  externalCycleLabel,
  externalTempoLabel,
  initialSpeed = 1,
}: {
  exercise: Exercise;
  compact?: boolean;
  autoPlay?: boolean;
  showControls?: boolean;
  onRepComplete?: () => void;
  externalPhase?: number;
  externalCycleLabel?: string;
  externalTempoLabel?: string;
  initialSpeed?: number;
}) {
  return (
    <StickmanDemo
      animationType={exercise.animationType}
      label={exercise.name}
      primaryMuscle={exercise.primaryMuscle}
      tempo={exercise.tempo}
      isIsometric={exercise.animationType === 'plank' || exercise.tempo.toLowerCase().includes('isometric')}
      compact={compact}
      autoPlay={autoPlay}
      showControls={showControls}
      onRepComplete={onRepComplete}
      externalPhase={externalPhase}
      externalCycleLabel={externalCycleLabel}
      externalTempoLabel={externalTempoLabel}
      initialSpeed={initialSpeed}
    />
  );
}
