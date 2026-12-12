// Figura Hairline do bolo (feita com a skill hairline-create). O kernel não é editado.
import HL from "../lib/hairline/kernel.js";

/**
 * Bolo: a three-tier wedding cake on a board, pearls piped round the foot of
 * each tier and two interlocked rings on top. The pointer picks a tier; the
 * tiers above it lift apart, staggered outwards from it, so its top shows and
 * its edge goes bright. At rest the rings are the bright mark. The slider is
 * the gap each tier lifts by.
 */
const {
  Cam, circ, facing, fit, mk, place, pointer, prism, proj, put, register, disposer, ringAt, run, solid,
  tdone, tset, tval, tween, poly,
} = HL;

// tiers, bottom to top: radius, height
const T = [[50, 26], [37, 22], [25, 19]];
const BOARD = 64, BT = 3, RR = 8, STAG = 45;
const Z0 = [0, 26, 48], TOP = 67;

/** A ring standing up on the cake: a circle in a vertical plane at angle a, as screen points. */
function band(P, cx, cy, a, r, zb) {
  const pts = [];
  for (let k = 0; k < 40; k++) {
    const t = (k / 40) * Math.PI * 2;
    pts.push(P(cx + r * Math.cos(t) * Math.cos(a), cy + r * Math.cos(t) * Math.sin(a), zb + RR + r * Math.sin(t)));
  }
  return poly(pts);
}

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  let gap = value;

  // fitted to the most extreme pose: every tier lifted by the largest gap
  const C = Cam(45, 0.5, 1.62);
  fit(C, [[-BOARD, -BOARD, -BT], [BOARD, BOARD, -BT], [BOARD, -BOARD, -BT], [-BOARD, BOARD, -BT], [0, 0, TOP + 2 * RR + 3 * 20]], 200, 166);
  const P = proj(C), front = facing(C);

  const g = mk("g", {}, svg);
  const board = circ(BOARD, 72), boardIn = circ(BOARD - 2, 72);
  put(solid(g), prism(P, front, board, boardIn, -BT, 0));

  // each tier: its solid and the pearls along the front of its foot
  const tiers = T.map(([R, H]) => {
    const ring = circ(R, 64), inner = circ(R - 1.6, 64);
    const s = solid(g);
    const pearlRing = run(circ(R + 0.4, 30), front);
    const pearls = pearlRing.map(() => mk("circle", { r: 1.15, class: "dot off" }, s.g));
    return { R, H, ring, inner, s, pearlRing, pearls, z: tween(0) };
  });

  // the rings ride on the top tier
  const rg = mk("g", {}, g);
  const rA = mk("path", { class: "nf hi" }, rg), rAi = mk("path", { class: "nf lo" }, rg);
  const rB = mk("path", { class: "nf hi" }, rg), rBi = mk("path", { class: "nf lo" }, rg);
  const rz = tween(0);

  const last = [];
  function draw(i, lift) {
    if (last[i] === lift) return;
    last[i] = lift;
    const t = tiers[i], z0 = Z0[i] + lift;
    put(t.s, prism(P, front, t.ring, t.inner, z0, z0 + t.H));
    ringAt(P, t.pearlRing, z0 + 1.4).forEach((p, k) => place(t.pearls[k], p));
  }
  function drawRings(lift) {
    if (last[3] === lift) return;
    last[3] = lift;
    const zb = TOP + lift;
    rA.setAttribute("d", band(P, -3.5, 2, 0.35, RR, zb));
    rAi.setAttribute("d", band(P, -3.5, 2, 0.35, RR - 1.5, zb + 1.5));
    rB.setAttribute("d", band(P, 3.5, -2, -0.55, RR, zb));
    rBi.setAttribute("d", band(P, 3.5, -2, -0.55, RR - 1.5, zb + 1.5));
  }

  const B = register(stage, (_dt, now) => {
    let moving = false;
    tiers.forEach((t, i) => { draw(i, tval(t.z, now)); if (!tdone(t.z, now)) moving = true; });
    drawRings(tval(rz, now));
    if (!tdone(rz, now)) moving = true;
    return moving;
  });
  bag.add(B.unregister);

  // hit areas from the REST pose: each tier's screen box, tested from the top tier down
  const box = (R, za, zb) => {
    const pts = ringAt(P, circ(R, 24), za).concat(ringAt(P, circ(R, 24), zb));
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  };
  const boxes = T.map(([R, H], i) => box(R, Z0[i], Z0[i] + H));
  boxes.push(box(RR + 4, TOP, TOP + 2 * RR));
  function hit([x, y]) {
    for (let i = boxes.length - 1; i >= 0; i--) {
      const [x0, y0, x1, y1] = boxes[i];
      if (x >= x0 && x <= x1 && y >= y0 && y <= y1) return i;
    }
    return -1;
  }

  let act = -1;
  const names = ["andar 1", "andar 2", "andar 3", "alianças"];
  function setActive(a) {
    if (a === act) return;
    const now = performance.now(), from = a >= 0 ? a : act;
    act = a;
    // every part above the chosen one lifts by its distance from it
    tiers.forEach((t, i) => {
      tset(t.z, a >= 0 && i > a ? (i - a) * gap : 0, now, Math.abs(i - from) * STAG);
      t.s.sil.classList.toggle("hi", i === a);
      t.pearls.forEach((p) => p.setAttribute("class", i === a ? "dot" : "dot off"));
    });
    tset(rz, a === 3 ? gap * 0.8 : a >= 0 ? (3 - a) * gap : 0, now, Math.abs(3 - from) * STAG);
    const ringsLit = a < 0 || a === 3;
    [rA, rB].forEach((r) => r.classList.toggle("hi", ringsLit));
    read.textContent = a < 0 ? "rest" : names[a];
    B.wake();
  }

  bag.add(pointer(stage, { move: (p) => setActive(hit(p)), leave: () => setActive(-1) }));
  bag.add(() => svg.replaceChildren());

  return {
    set: (v) => { gap = v; if (act >= 0) { const a = act; act = -2; setActive(a); } },
    destroy: bag.dispose,
  };
}

export const bolo = {
  name: "bolo",
  means: "A three-tier wedding cake: the tier under the pointer shows, and the tiers above lift apart from it.",
  rules: [1, 2, 4, 5],
  range: [8, 14, 20],
  tour: [[200, 230], [200, 150], [200, 95], null],
  mount,
};
