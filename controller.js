// Sol Bounty Scout controller for battle.training Armor (Season 3 / Season 2 compatible).
// Entry: iron-apron. Not a copy of the arena starter.
const FP = 65536;
const FULL = 4096;
let rules, map, side, W, H;
let fields = [];

function dist(ax, ay, bx, by) { return Math.hypot(bx - ax, by - ay); }
function angleTo(ax, ay, bx, by) { return Math.round((Math.atan2(by - ay, bx - ax) / (2 * Math.PI)) * FULL) & (FULL - 1); }
function angDiff(a, b) { let d = (b - a) & (FULL - 1); return d > FULL / 2 ? d - FULL : d; }
function passableTile(tx, ty) {
  if (tx < 0 || ty < 0 || tx >= W || ty >= H) return false;
  return (rules.terrainSpeed[map.terrain[ty * W + tx]] ?? 0) > 0;
}
function bfsFrom(tx, ty) {
  const d = new Int32Array(W * H).fill(-1);
  if (!passableTile(tx, ty)) {
    outer: for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      if (passableTile(tx + dx, ty + dy)) { tx += dx; ty += dy; break outer; }
    }
  }
  if (!passableTile(tx, ty)) return d;
  const q = new Int32Array(W * H); let qh = 0, qt = 0;
  const start = ty * W + tx; d[start] = 0; q[qt++] = start;
  while (qh < qt) {
    const cur = q[qh++]; const cx = cur % W, cy = (cur - cx) / W; const nd = d[cur] + 1;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy;
      if (!passableTile(nx, ny)) continue;
      const ni = ny * W + nx;
      if (d[ni] === -1) { d[ni] = nd; q[qt++] = ni; }
    }
  }
  return d;
}

globalThis.controller = {
  draft(h) {
    const d = h.draft;
    if (!d) return undefined;
    const pick = ["mbt", "mbt", "scout", "scout"];
    const cost = pick.reduce((c, k) => c + (d.costs[k] ?? 99), 0);
    return cost <= d.budget && pick.every(k => d.roster.includes(k)) ? pick : undefined;
  },
  hello(h) {
    rules = h.rules; map = h.map; side = h.side; W = map.width; H = map.height;
    fields = [];
    for (const o of h.objectives || []) {
      fields.push(bfsFrom(Math.floor(o.x / FP), Math.floor(o.y / FP)));
    }
  },
  tick(o) {
    const units = [];
    const myAlive = o.units.filter(u => u.alive);
    const contacts = o.contacts.slice();
    for (const u of myAlive) {
      const spec = rules.units[u.kind];
      const order = { id: u.id };
      const tx = Math.floor(u.x / FP), ty = Math.floor(u.y / FP);
      let target = null, tScore = -1, tDist = 0;
      for (const c of contacts) {
        const d = dist(u.x, u.y, c.x, c.y);
        let s = 100000 / (d + 1);
        s *= 1 + (1 - c.hpFrac / 65536) * 0.6;
        if (c.kind === "mbt") s *= 1.25;
        if (c.kind === "artillery" || c.kind === "missile") s *= 1.5;
        if (c.kind === "drone") s *= 0.8;
        if (u.kind === "scout" && c.kind === "drone") s *= 2.5;
        if (s > tScore) { tScore = s; target = c; tDist = d; }
      }
      let bestObj = -1, bestScore = -1;
      for (let i = 0; i < (o.objectives || []).length; i++) {
        const ob = o.objectives[i];
        const f = fields[i];
        if (!f || f[ty * W + tx] < 0) continue;
        if (ob.owner === side && ob.state === "held") {
          const enemyInside = contacts.some(c => dist(c.x, c.y, ob.x, ob.y) < ob.radius * 1.3);
          if (!enemyInside && !contacts.some(c => dist(c.x, c.y, ob.x, ob.y) < ob.radius * 3)) continue;
        }
        let mult = ob.weight;
        if (u.kind === "apc") mult *= 1.6;
        if (u.kind === "scout") mult *= 1.1;
        const sc = mult / (1 + f[ty * W + tx] * 0.35);
        if (sc > bestScore) { bestScore = sc; bestObj = i; }
      }
      let goal = null, holding = false;
      if (bestObj >= 0) {
        const ob = o.objectives[bestObj];
        const inside = dist(u.x, u.y, ob.x, ob.y) < ob.radius * 0.75;
        const enemyNear = target && tDist < (u.kind === "mbt" ? spec.gun.maxRange * 0.9 : 10 * FP);
        if (inside && (!enemyNear || u.kind === "apc") && ob.state !== "contested") holding = true;
        else if (inside && ob.owner === side && ob.state === "held" && !contacts.some(c => dist(c.x, c.y, ob.x, ob.y) < ob.radius * 1.6)) holding = true;
        else {
          const f = fields[bestObj];
          const cur = f[ty * W + tx];
          let nx = tx, ny = ty, bestD = cur;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const ax = tx + dx, ay = ty + dy;
            if (!passableTile(ax, ay)) continue;
            const dv = f[ay * W + ax];
            if (dv >= 0 && dv < bestD) { bestD = dv; nx = ax; ny = ay; }
          }
          if (nx === tx && ny === ty) goal = [ob.x, ob.y];
          else goal = [nx * FP + FP / 2, ny * FP + FP / 2];
          if (inside && u.kind !== "apc") holding = true;
        }
      }
      let dodge = null;
      for (const inc of o.incoming || []) {
        if (dist(u.x, u.y, inc.x, inc.y) < 4.2 * FP) {
          const a = angleTo(inc.x, inc.y, u.x, u.y);
          const rad = (a / FULL) * 2 * Math.PI;
          dodge = [u.x + Math.cos(rad) * 5 * FP, u.y + Math.sin(rad) * 5 * FP];
        }
      }
      if (u.kind === "scout" && target && tDist < spec.gun.maxRange * 0.85 && u.reload > 8) {
        const a = angleTo(target.x, target.y, u.x, u.y);
        const rad = (a / FULL) * 2 * Math.PI;
        dodge = [u.x + Math.cos(rad) * 4 * FP, u.y + Math.sin(rad) * 4 * FP];
      }
      if (dodge) goal = dodge;
      if (o.canMove) {
        if (goal && !holding) {
          let want = angleTo(u.x, u.y, goal[0], goal[1]);
          const offsets = [0, 341, -341, 683, -683, 1024, -1024, 1536, -1536];
          for (const off of offsets) {
            const a = (want + off) & (FULL - 1);
            const rad = (a / FULL) * 2 * Math.PI;
            if (passableTile(Math.floor((u.x + Math.cos(rad) * FP * 1.6) / FP), Math.floor((u.y + Math.sin(rad) * FP * 1.6) / FP))) { want = a; break; }
          }
          const d = angDiff(u.heading, want);
          order.steer = Math.max(-FP, Math.min(FP, Math.round((d / spec.turnRate) * FP)));
          order.throttle = Math.abs(d) > 700 ? Math.round(FP * 0.25) : FP;
          if (u.blocked) { order.throttle = -FP; order.steer = d >= 0 ? -FP : FP; }
        } else { order.throttle = 0; order.steer = 0; }
      }
      if (target) {
        const gun = spec.gun;
        if (gun.mode === "direct") {
          const shellSpeed = gun.shellSpeed || 140000;
          const flight = tDist / shellSpeed;
          const rad = (target.heading / FULL) * 2 * Math.PI;
          const lead = [Math.round(target.x + Math.cos(rad) * target.speed * flight), Math.round(target.y + Math.sin(rad) * target.speed * flight)];
          const aim = target.speed > 0 ? lead : [target.x, target.y];
          order.aimAt = aim;
          const tol = gun.aimTolerance ?? 102;
          const aimed = Math.abs(angDiff(u.turret, angleTo(u.x, u.y, aim[0], aim[1]))) <= tol;
          let friendlyNear = false;
          for (const f of myAlive) {
            if (f.id === u.id) continue;
            const seg = dist(u.x, u.y, target.x, target.y);
            const t = seg > 0 ? ((f.x - u.x) * (target.x - u.x) + (f.y - u.y) * (target.y - u.y)) / (seg * seg) : -1;
            if (t > 0 && t < 0.95) {
              const px = u.x + (target.x - u.x) * t, py = u.y + (target.y - u.y) * t;
              if (dist(f.x, f.y, px, py) < 150000) friendlyNear = true;
            }
          }
          if (u.reload === 0 && aimed && tDist <= gun.maxRange && !friendlyNear) order.fire = true;
        }
      }
      units.push(order);
    }
    return { units };
  },
};
