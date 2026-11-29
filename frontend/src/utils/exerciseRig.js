// The animated characters of the exercise screen (SceneExercise.jsx), ported unchanged from the teammate's
// prototype (exercise.html). The drawings are in data/closedDoorArt.js.
import gsap from 'gsap';
import { CLOSED_DOOR_SVGS as SVGS } from '../data/closedDoorArt';
/* ------------------------------------------------------------------
 Mini rig: every Figma layer (coscia_dx, testa, ...) is wrapped in a
 <g>. Bones rotate/translate/scale around a pivot and pass that on to
 their children. Arms and legs are two-segment limbs solved with IK
 (shoulder-elbow-wrist, hip-knee-ankle), so they always stay attached
 and bend at the joint. GSAP animates plain state objects; one
 gsap.ticker callback turns them into poses.
------------------------------------------------------------------ */
const NS = 'http://www.w3.org/2000/svg';
const D2R = Math.PI / 180;
const rnd = (a, b) => gsap.utils.random(a, b);

function mul(m, n) {
return [m[0]*n[0]+m[2]*n[1], m[1]*n[0]+m[3]*n[1], m[0]*n[2]+m[2]*n[3], m[1]*n[2]+m[3]*n[3],
        m[0]*n[4]+m[2]*n[5]+m[4], m[1]*n[4]+m[3]*n[5]+m[5]];
}
function localMatrix(b) {
const c = Math.cos(b.r*D2R), s = Math.sin(b.r*D2R), sx = b.sx*b.s, sy = b.sy*b.s;
const a = c*sx, bb = s*sx, cc = -s*sy, d = c*sy, px = b.p[0], py = b.p[1];
return [a, bb, cc, d, b.x + px - (a*px + cc*py), b.y + py - (bb*px + d*py)];
}
const apply = (m, p) => [m[0]*p[0] + m[2]*p[1] + m[4], m[1]*p[0] + m[3]*p[1] + m[5]];
function invert(m) {
const det = m[0]*m[3] - m[1]*m[2];
return [m[3]/det, -m[1]/det, -m[2]/det, m[0]/det, (m[2]*m[5] - m[3]*m[4])/det, (m[1]*m[4] - m[0]*m[5])/det];
}
const ang = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]);
const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);

class Rig {
constructor(parent, key, place, bones) {
  this.g = document.createElementNS(NS, 'g');
  this.g.setAttribute('fill', 'none');
  this.g.setAttribute('transform', `translate(${place[0]} ${place[1]}) scale(${place[2] || 1} ${place[3] || place[2] || 1})`);
  this.g.innerHTML = SVGS[key];
  parent.appendChild(this.g);
  const parts = {};
  for (const el of [...this.g.children]) {
    const w = document.createElementNS(NS, 'g');
    el.replaceWith(w); w.appendChild(el);
    if (el.id) parts[el.id] = w;
  }
  this.g.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
  this.b = {}; this.order = [];
  for (const [name, def] of Object.entries(bones || {})) {
    const bone = { p: def.p || [0, 0], parent: def.parent || null, r: 0, x: 0, y: 0, s: 1, sx: 1, sy: 1,
                   els: (def.parts || []).map(id => parts[id]).filter(Boolean), m: null };
    this.b[name] = bone; this.order.push(bone);
  }
}
reset() { for (const b of this.order) Object.assign(b, { r: 0, x: 0, y: 0, s: 1, sx: 1, sy: 1 }); this.render(); }
render() {
  for (const b of this.order) {
    const l = localMatrix(b);
    b.m = b.parent ? mul(this.b[b.parent].m, l) : l;
    const t = `matrix(${b.m.map(v => +v.toFixed(4)).join(' ')})`;
    for (const el of b.els) el.setAttribute('transform', t);
  }
}
}

/* ---------------- two-segment limbs ---------------- */
// J = [joint A, middle joint, end joint] in the layer's rest pose
function makeLimb(J) {
const L1 = dist(J[0], J[1]), L2 = dist(J[1], J[2]);
const limb = { J, L1, L2, sgn: 1 };
const k1 = solveKnee(limb, J[0], J[2]); limb.sgn = -1;
const k2 = solveKnee(limb, J[0], J[2]);
limb.sgn = dist(k1, J[1]) < dist(k2, J[1]) ? 1 : -1;   // keep the bend direction drawn in Figma
return limb;
}
function solveKnee(L, P, Q) {
const d = Math.min(Math.max(dist(P, Q), Math.abs(L.L1 - L.L2) + 0.01), L.L1 + L.L2 - 0.01);
const c = (L.L1*L.L1 + d*d - L.L2*L.L2) / (2*L.L1*d);
const a = ang(P, Q) + L.sgn * Math.acos(Math.max(-1, Math.min(1, c)));
return [P[0] + L.L1*Math.cos(a), P[1] + L.L1*Math.sin(a)];
}
function setSeg(bone, P0, Q0, P1, Q1) {
bone.p = P0; bone.r = (ang(P1, Q1) - ang(P0, Q0)) / D2R;
bone.x = P1[0] - P0[0]; bone.y = P1[1] - P0[1];
}
// places both segments; returns where the end joint really is (target may be out of reach)
function poseLimb(L, b1, b2, P, Q) {
const K = solveKnee(L, P, Q);
const a = ang(K, Q), E = [K[0] + L.L2*Math.cos(a), K[1] + L.L2*Math.sin(a)];
setSeg(b1, L.J[0], L.J[1], P, K);
setSeg(b2, L.J[1], L.J[2], K, E);
return E;
}

/* ---------------- skeletons (pivots/joints in each layer's Figma coordinates) ---------------- */
const BONES = {
girl: {
  root:  { p: [100, 238] },
  torso: { p: [105, 238], parent: 'root',  parts: ['busto', 'spalla_dx', 'spalla_sx', 'Vector_26'] },
  head:  { p: [112, 158], parent: 'torso', parts: ['capelli', 'collo', 'testa', 'capelli1'] },
  stack: { p: [225, 240], parent: 'torso', parts: ['Vector', 'mano_dx', 'mano_sx'] },
  ball:  { p: [247, 192], parent: 'stack', parts: ['Vector_6'] },
  tri:   { p: [250, 96],  parent: 'ball',  parts: ['Vector_25'] },
  upL: { parts: ['braccio_sx'] },  foreL: { parts: ['avambraccio_sx'] },
  upR: { parts: ['braccio_dx'] },  foreR: { parts: ['avambraccio_dx'] },
  thighR: { parts: ['coscia_dx'] }, calfR: { parts: ['polpaccio_dx'] },
  thighL: { parts: ['coscia_sx'] }, calfL: { parts: ['polpaccio_sx'] }
},
girlWalk: {
  root:  { p: [100, 207] },
  torso: { p: [103, 207], parent: 'root',  parts: ['busto', 'spalla_dx', 'spalla_sx', 'Vector_24'] },
  head:  { p: [112, 140], parent: 'torso', parts: ['capelli', 'collo', 'testa', 'capelli1', 'Vector_27'] },
  stack: { p: [205, 205], parent: 'torso', parts: ['Vector', 'mano_dx', 'mano_sx'] },
  ball:  { p: [232, 170], parent: 'stack', parts: ['Vector_6'] },
  tri:   { p: [236, 84],  parent: 'ball',  parts: ['Vector_23'] },
  upL: { parts: ['braccio_sx'] },  foreL: { parts: ['avambraccio_sx'] },
  upR: { parts: ['braccio_dx'] },  foreR: { parts: ['avambraccio_dx'] },
  thighR: { parts: ['coscia_dx'] }, calfR: { parts: ['polpaccio_dx'] }, footR: { parts: ['piede_dx'] },
  thighL: { parts: ['coscia_sx'] }, calfL: { parts: ['polpaccio_sx'] }, footL: { parts: ['piede_sx'] }
},
boySit: {
  torso:  { p: [312, 292], parts: ['busto', 'spalla_dx', 'collo', 'Group_8', 'Vector_37'] },
  head:   { p: [300, 172], parent: 'torso', parts: ['testa'] },
  arm:    { p: [250, 205], parent: 'torso', parts: ['braccio_dx', 'Group', 'dita_dx', 'Group_10'] },
  pencil: { p: [160, 128], parent: 'arm',   parts: ['Group_3'] },
  armL:   { p: [355, 225], parent: 'torso', parts: ['braccio_sx', 'avambraccio_sx'] }
},
boyStand: {
  torso:  { p: [95, 162], parts: ['busto', 'collo', 'Vector_3', 'Vector_4', 'spalla_sx'] },
  head:   { p: [96, 64],  parent: 'torso', parts: ['testa'] },
  armL:   { p: [40, 100], parent: 'torso', parts: ['braccio_sx', 'avambraccio_sx', 'mano_sx'] },
  pencil: { p: [80, 204], parent: 'armL',  parts: ['matita'] },
  handR:  { p: [147, 167], parent: 'torso', parts: ['mano_dx', 'Group_3'] }
},
boyDoor: {
  body:  { p: [110, 368], parts: ['coscia_dx', 'polpaccio_dx', 'coscia_sx', 'polpaccio_sx', 'collo', 'busto', 'spalla_sx', 'spalla_dx', 'linea_gamba', 'linea_vita'] },
  head:  { p: [105, 46],  parent: 'body', parts: ['testa'] },
  armL:  { p: [72, 100],  parent: 'body', parts: ['braccio_sx', 'avambraccio_sx', 'dita_sx'] },
  armR:  { p: [150, 96],  parent: 'body', parts: ['braccio_dx', 'avambraccio_dx', 'mano_dx'] }
},
doorOpen: { panel: { p: [101, 240], parts: ['anta'] } },
door: {}
};

// joints: [shoulder, elbow, wrist] and [hip, knee, ankle]
const JOINTS = {
girl: {
  armL: makeLimb([[82, 192], [115, 236], [170, 191]]),
  armR: makeLimb([[147, 186], [171, 232], [255, 258]]),
  legL: makeLimb([[92, 236], [73, 339], [58, 430]]),
  legR: makeLimb([[110, 238], [155, 338], [137, 428]])
},
girlWalk: {
  armL: makeLimb([[85, 168], [115, 207], [164, 168]]),
  armR: makeLimb([[143, 166], [165, 205], [240, 225]]),
  legL: makeLimb([[97, 203], [81, 302], [33.2, 356.7]]),
  legR: makeLimb([[110, 208], [140, 301], [135, 376]])
}
};
// feet of the walking pose: ankle, rest tilt, ankle→toe / ankle→heel when flat, sole height
const FEET = {
L: { A0: [33.2, 356.7], rest: 45.6, toe: 43, heel: 18, h: 28, G: 407 },
R: { A0: [135, 376],    rest: 0,    toe: 50, heel: 23, h: 31, G: 407 }
};
// ankle position for a foot at ground x "ax", lifted by "lift", pitched (deg, + = heel up)
function footAnkle(F, ax, lift, pitch) {
const c = Math.cos(pitch*D2R), s = Math.sin(pitch*D2R);
let o, v;
if (pitch >= 0) { o = [ax + F.toe, F.G]; v = [-F.toe, -F.h]; }   // rolling over the toes
else            { o = [ax - F.heel, F.G]; v = [F.heel, -F.h]; }  // landing on the heel
return [o[0] + v[0]*c - v[1]*s, o[1] + v[0]*s + v[1]*c - lift];
}

/* ---------------- Elena: balancing the stack ---------------- */
function balanceState() { return { tilt: 0, slide: 0, lift: 0, shift: 0, sway: 0, look: 0, bob: 0 }; }

// Smooth side-to-side struggle: the stack tips and slides, hips and torso counter,
// knees bend when she is furthest off balance. A = max tilt in degrees.
function balanceDrive(st, A, track) {
let dir = Math.random() < 0.5 ? 1 : -1;
const go = () => {
  dir *= -1;
  const k = rnd(0.55, 1), dur = rnd(0.95, 1.45);
  track(gsap.to(st, { tilt: dir * k * A, slide: dir * k * A * 1.4, duration: dur, ease: 'sine.inOut' }));
  track(gsap.to(st, { lift: rnd(0, A * 0.6), duration: dur / 2, ease: 'sine.inOut', yoyo: true, repeat: 1 }));
  track(gsap.to(st, { shift: -dir * k * A * 0.5, duration: dur * 1.1, ease: 'sine.inOut' }));
  track(gsap.delayedCall(dur * rnd(0.8, 0.95), go));
};
go();
st.sway = -1; st.look = -2.5; st.bob = 0;
track(gsap.to(st, { sway: 1, duration: 2.3, yoyo: true, repeat: -1, ease: 'sine.inOut' }));
track(gsap.to(st, { look: 3, duration: 1.9, yoyo: true, repeat: -1, ease: 'sine.inOut' }));
}

function girlPose(R, J, st, lag, opt = {}) {
const B = R.b, t = st.tilt;
lag.a += (t - lag.a) * 0.07;
lag.b += (lag.a - lag.b) * 0.055;
B.root.x = t * 0.5 + st.shift + (opt.x || 0);
B.root.y = 2.5 + Math.abs(lag.a) * 0.9 + st.bob + (opt.y || 0);     // knees bend when off balance
B.torso.r = -t * 0.45 + st.sway + (opt.lean || 0);
B.head.r = -t * 0.75 + st.look - (opt.lean || 0) * 0.6;
B.stack.r = t * 0.9; B.stack.x = st.slide; B.stack.y = -st.lift;
B.ball.r = (lag.a - t) * 2; B.ball.x = (t - lag.a) * -2.4;          // the ball rolls behind the box
B.tri.r = (lag.b - lag.a) * 3.4 + lag.b * 0.5;                       // the triangle wobbles last
const rootM = localMatrix(B.root);
const torsoM = mul(rootM, localMatrix(B.torso));
const stackM = mul(torsoM, localMatrix(B.stack));
poseLimb(J.armL, B.upL, B.foreL, apply(torsoM, J.armL.J[0]), apply(stackM, J.armL.J[2]));
poseLimb(J.armR, B.upR, B.foreR, apply(torsoM, J.armR.J[0]), apply(stackM, J.armR.J[2]));
const aL = opt.ankleL || J.legL.J[2], aR = opt.ankleR || J.legR.J[2];
const eL = poseLimb(J.legL, B.thighL, B.calfL, apply(rootM, J.legL.J[0]), aL);
const eR = poseLimb(J.legR, B.thighR, B.calfR, apply(rootM, J.legR.J[0]), aR);
R.render();
return [eL, eR];
}

/* ---------------- Tommaso writing ---------------- */
function writeDrive(st, track) {
const wiggle = () => track(gsap.to(st, { wig: rnd(-3, 3), duration: rnd(0.06, 0.13), ease: 'sine.inOut', onComplete: wiggle }));
const line = () => track(gsap.to(st, { px: 1, duration: rnd(1.6, 2.6), ease: 'none', onComplete: () => {
  track(gsap.to(st, { lift: 5, duration: 0.18, yoyo: true, repeat: 1, ease: 'power1.out' }));
  track(gsap.to(st, { px: 0, duration: 0.45, ease: 'power2.inOut', onComplete: () => {
    if (Math.random() < 0.35) {
      track(gsap.to(st, { look: 5, duration: 0.5, ease: 'power2.out', yoyo: true, repeat: 1, repeatDelay: rnd(0.4, 0.9), onComplete: line }));
    } else track(gsap.delayedCall(rnd(0.15, 0.5), line));
  } }));
} }));
wiggle(); line();
st.br = 0;
track(gsap.to(st, { br: 1, duration: 1.8, yoyo: true, repeat: -1, ease: 'sine.inOut' }));
}
function writePose(R, st) {
const B = R.b, d = st.px * 16;
B.arm.x = d * 0.92; B.arm.y = d * 0.39 - st.lift; B.arm.r = st.wig * 0.35;
B.pencil.r = st.wig;
B.head.r = -2 + st.px * 2.5 + st.look;
B.torso.sy = 1 + st.br * 0.012;
B.armL.r = st.br * 0.6;
R.render();
}

/* ---------------- scenes ---------------- */
const active = new Set();
gsap.ticker.add(() => { for (const s of active) s.tick(); });

function makeScene(build) {
const sc = { tweens: [], running: false };
const track = t => { sc.tweens.push(t); return t; };
Object.assign(sc, build(track));
sc.start = () => { if (sc.running) return; sc.running = true; sc.init(); active.add(sc); };
sc.stop = () => {
  if (!sc.running) return;
  sc.running = false; active.delete(sc);
  sc.tweens.forEach(t => t.kill()); sc.tweens = [];
  sc.reset();
};
return sc;
}

// Elena struggling with the stack + Tommaso writing (top picture and middle card)
function storyScene(svg, place) {
return makeScene(track => {
  new Rig(svg, 'door', place.door, BONES.door);
  const girl = new Rig(svg, 'girl', place.girl, BONES.girl);
  const boy = new Rig(svg, 'boySit', place.boy, BONES.boySit);
  boy.g.classList.add('boy');
  let st, lag, w;
  return {
    boyG: boy.g,
    init() {
      st = balanceState(); lag = { a: 0, b: 0 }; w = { px: 0, wig: 0, lift: 0, look: 0, br: 0 };
      balanceDrive(st, 8, track); writeDrive(w, track);
    },
    tick() { girlPose(girl, JOINTS.girl, st, lag); writePose(boy, w); },
    reset() { girl.reset(); boy.reset(); }
  };
});
}

// Left card: Elena balancing an even wobblier stack, Tommaso tapping the pencil on his palm
function balanceScene(svg) {
return makeScene(track => {
  new Rig(svg, 'door', [552, 138, 0.853, 0.852], BONES.door);
  const girl = new Rig(svg, 'girl', [297, 170, 0.85, 0.853], BONES.girl);
  const boy = new Rig(svg, 'boyStand', [39, 182], BONES.boyStand);
  let st, lag, idle;
  return {
    init() {
      st = balanceState(); lag = { a: 0, b: 0 }; idle = { br: 0, head: 0, palm: 0, pen: 0 };
      balanceDrive(st, 10, track);
      track(gsap.to(idle, { br: 1, duration: 1.9, yoyo: true, repeat: -1, ease: 'sine.inOut' }));
      const look = () => track(gsap.to(idle, { head: rnd(-4, 3), duration: rnd(0.8, 1.6), ease: 'sine.inOut', delay: rnd(0.4, 1.6), onComplete: look }));
      // like a baseball bat: the left hand keeps the grip, the pencil swings
      // out of the right palm and drops back into it, small bounce
      const tap = () => {
        const out = -rnd(6, 11);
        track(gsap.to(idle, { pen: out, duration: rnd(0.3, 0.45), ease: 'sine.out' }));
        track(gsap.to(idle, { pen: 0, duration: 0.17, ease: 'power2.in', delay: 0.42, onComplete: () => {
          track(gsap.to(idle, { palm: 2, duration: 0.07, ease: 'power1.out', yoyo: true, repeat: 1 }));
          track(gsap.to(idle, { pen: -1.4, duration: 0.09, ease: 'power1.out', yoyo: true, repeat: 1 }));
          track(gsap.delayedCall(Math.random() < 0.3 ? 0.12 : rnd(0.35, 0.9), tap));
        } }));
      };
      look(); tap();
    },
    tick() {
      girlPose(girl, JOINTS.girl, st, lag);
      const B = boy.b;
      B.torso.sy = 1 + idle.br * 0.014; B.torso.y = -idle.br * 0.6;
      B.head.r = idle.head + idle.pen * 0.15;
      B.pencil.r = idle.pen; B.handR.r = idle.palm; B.armL.r = idle.pen * 0.08;
      boy.render();
    },
    reset() { girl.reset(); boy.reset(); }
  };
});
}

// Right card: Tommaso pulls the door open, Elena walks through it while balancing
function doorScene(svg) {
return makeScene(track => {
  const boy = new Rig(svg, 'boyDoor', [-276, 199], BONES.boyDoor);
  const door = new Rig(svg, 'doorOpen', [0, 137], BONES.doorOpen);
  const girl = new Rig(svg, 'girlWalk', [3, 160], BONES.girlWalk);
  const post = document.createElementNS(NS, 'path');
  post.setAttribute('d', 'M292 408H275.4L275 176.1L292 157V408Z');
  post.setAttribute('fill', '#3324C4');
  svg.appendChild(post);
  const H0 = [219, 157], SH = [150, 96];
  const V0 = [H0[0] - SH[0], H0[1] - SH[1]];
  let st, lag, d, w;
  return {
    init() {
      st = balanceState(); lag = { a: 0, b: 0 };
      d = { s: 0.6, look: 0, swing: 0 };
      w = { ph: 0 };
      balanceDrive(st, 5, track);
      // the door
      track(gsap.to(d, { s: 1, duration: 2.4, ease: 'power2.inOut', delay: 0.4 }));
      track(gsap.to(d, { s: 0.965, duration: 1.7, yoyo: true, repeat: -1, ease: 'sine.inOut', delay: 2.9 }));
      track(gsap.to(d, { look: 6, duration: 1.2, ease: 'sine.inOut', delay: 2.2 }));
      d.swing = -2; track(gsap.to(d, { swing: 2, duration: 1.5, yoyo: true, repeat: -1, ease: 'sine.inOut' }));
      // three steps through the door, driven by one phase value (1 = one step)
      track(gsap.to(w, { ph: GAIT.steps.length, duration: 3.3, ease: 'power1.inOut', delay: 1.2 }));
    },
    tick() {
      // door and the hand that pulls it
      door.b.panel.sx = d.s; door.render();
      const dx = 169.4 * (1 - d.s);
      const B = boy.b;
      B.body.r = dx * 0.13;
      const M = localMatrix(B.body);
      const q = apply(invert(M), [H0[0] + dx, H0[1]]);
      const wv = [q[0] - SH[0], q[1] - SH[1]];
      B.armR.r = (Math.atan2(wv[1], wv[0]) - Math.atan2(V0[1], V0[0])) / D2R;
      B.armR.s = Math.hypot(wv[0], wv[1]) / Math.hypot(V0[0], V0[1]);
      B.head.r = d.look - dx * 0.05;
      B.armL.r = -B.body.r * 0.6 + d.swing;
      boy.render();
      // Elena: balance + walk (thigh, calf and foot each placed separately)
      const g = gait(w.ph), fl = g.L, fr = g.R;
      const aL = footAnkle(FEET.L, fl.x, fl.lift, fl.pitch), aR = footAnkle(FEET.R, fr.x, fr.lift, fr.pitch);
      const [eL, eR] = girlPose(girl, JOINTS.girlWalk, st, lag, { x: g.X, y: g.bob, lean: g.lean, ankleL: aL, ankleR: aR });
      const G = girl.b;
      setFoot(G.footL, FEET.L, eL, fl.pitch); setFoot(G.footR, FEET.R, eR, fr.pitch);
      girl.render();
    },
    reset() { boy.reset(); girl.reset(); door.reset(); }
  };
});
}
/* Walk cycle. Each step: the back foot peels off (heel rises, then toe-off),
 swings forward on a smooth arc, lands on the heel and rolls flat, while the
 hips glide forward, dipping at double support and rising over the planted leg. */
const GAIT = {
steps: [ // swing foot, from → to (ankle x on the ground), pitch at toe-off, lift
  { f: 'L', from: 0.3, to: 175, p0: 45.6, h: 16 },
  { f: 'R', from: 135, to: 215, p0: 30, h: 14 },
  { f: 'L', from: 175, to: 205, p0: 20, h: 9 }
],
rest: { L: [0.3, 45.6], R: [135, 0] },
X: 105, swingA: 0.14, swingB: 0.86, land: -14, settle: 0.3, peel: 0.4
};
const smooth = u => u * u * (3 - 2 * u);
const easeIO = u => -(Math.cos(Math.PI * u) - 1) / 2;
function footAt(f, ph) {
const S = GAIT.steps;
let x = GAIT.rest[f][0], pitch = GAIT.rest[f][1], lift = 0;
for (let i = 0; i < S.length; i++) {
  const s = S[i]; if (s.f !== f) continue;
  const a = i === 0 ? 0 : i + GAIT.swingA, b = i + GAIT.swingB;
  if (ph < a) {                                    // planted, heel peels up before lift-off
    const k = (ph - (a - GAIT.peel)) / GAIT.peel;
    if (k > 0) pitch = s.p0 * smooth(Math.min(1, k));
    return { x, lift, pitch };
  }
  if (ph <= b) {                                   // swing
    const u = (ph - a) / (b - a);
    return { x: s.from + (s.to - s.from) * easeIO(u),
             lift: s.h * Math.sin(Math.PI * Math.pow(u, 0.85)),
             pitch: s.p0 + (GAIT.land - s.p0) * smooth(u) };
  }
  x = s.to;                                        // landed: heel strike, roll to flat
  const k = (ph - b) / GAIT.settle;
  pitch = k < 1 ? GAIT.land * (1 - smooth(k)) : 0;
}
return { x, lift, pitch };
}
function gait(ph) {
const n = GAIT.steps.length, f = ph - Math.floor(ph);
const env = Math.max(0, Math.min(1, ph / 0.35, (n - ph) / 0.35));
return {
  X: GAIT.X * ph / n,
  bob: env * 4 * Math.cos(Math.PI * f) ** 2,           // low at double support, high mid-step
  lean: env * 3 + env * 0.8 * Math.sin(2 * Math.PI * f), // leans into the walk
  L: footAt('L', ph), R: footAt('R', ph)
};
}
function setFoot(bone, F, A, pitch) {
bone.p = F.A0; bone.r = pitch - F.rest; bone.x = A[0] - F.A0[0]; bone.y = A[1] - F.A0[1];
}


/* ---------------- the pictures of "The closed door" ---------------- */
// The big picture at the top (Elena balancing her boxes, Tommaso writing) and the three cards:
// 0 = Tommaso taps his pencil, 1 = he keeps writing, 2 = he opens the door and Elena walks through.
// heroChars / cardChars are the <g class="chars"> of each <svg>. Each scene has start() and stop() (stop puts the
// drawing back as it was drawn). destroy() stops everything (when the screen closes).
export function buildClosedDoor({ heroChars, cardChars }) {
  const hero = storyScene(heroChars, { door: [989, 402], girl: [689, 440], boy: [265, 473] });
  const cards = [
    balanceScene(cardChars[0]),
    storyScene(cardChars[1], {
      door: [253, 135, 0.861, 0.863], girl: [-5, 168, 0.858, 0.862], boy: [-331, 197, 0.862, 0.863],
    }),
    doorScene(cardChars[2]),
  ];
  return {
    hero,
    cards,
    destroy() {
      hero.stop();
      cards.forEach((c) => c.stop());
    },
  };
}

// The little thought bubbles above Elena float up and down (they appear only while she speaks: CSS .elena-speaks).
export function floatBubbles(bubbles) {
  const tweens = [...bubbles].map((b, i) => gsap.to(b, {
    y: -6 - i * 2, duration: 1.6 + i * 0.4, yoyo: true, repeat: -1, ease: 'sine.inOut', delay: i * 0.3,
  }));
  return () => tweens.forEach((t) => t.kill());
}
