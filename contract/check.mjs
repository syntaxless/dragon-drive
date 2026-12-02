// Checks Dragon Drive against the ecosystem contract in this folder: the per-car dyno fields in app.html (DYNO_FIELDS)
// must have the keys and ranges in fields.json, and the sample files must be well formed.
//   node contract/check.mjs
// The Dyno Logger (tools/check_contract.py) and the Virtual Dyno (tools/contract.py) run their own check against the
// same files, so a field changed here without them fails there.
import { readFileSync } from "node:fs";
const here = new URL(".", import.meta.url);
const read = f => readFileSync(new URL(f, here), "utf8");
const fields = JSON.parse(read("fields.json")).fields;
const errors = [];

const app = read("../app.html");
const m = /const DYNO_FIELDS=(\[[\s\S]*?\]);/.exec(app);
if (!m) errors.push("app.html has no DYNO_FIELDS");
else {
  const dd = Function(`return ${m[1].replace(/\/\/[^\n]*/g, "")}`)();
  const want = fields.map(f => f.key), have = dd.map(f => f.k);
  if (JSON.stringify(want) !== JSON.stringify(have)) errors.push(`DYNO_FIELDS keys ${have} differ from fields.json ${want}`);
  for (const f of fields) {
    const d = dd.find(x => x.k === f.key);
    if (d && (d.min !== f.min || d.max !== f.max)) errors.push(`${f.key}: app.html range ${d.min}..${d.max}, fields.json ${f.min}..${f.max}`);
  }
}

const g = JSON.parse(read("garage.sample.json"));
if (!Array.isArray(g.vehicles) || !g.vehicles.every(n => g.garage[n])) errors.push("garage.sample.json: every vehicle needs a garage entry");
for (const [n, c] of Object.entries(g.garage)) {
  if (!c.key) errors.push(`garage.sample.json: ${n} has no key`);
  for (const [k, v] of Object.entries(c.dyno || {})) {
    const f = fields.find(x => x.key === k);
    if (!f) errors.push(`garage.sample.json: ${n} has unknown dyno field ${k}`);
    else if (!(v >= f.min && v <= f.max)) errors.push(`garage.sample.json: ${n}.${k}=${v} is outside ${f.min}..${f.max}`);
  }
}

const run = JSON.parse(read("dyno-run.sample.json")).post;
for (const k of ["hp", "hpAt", "whp", "axis", "curve"]) if (run[k] == null) errors.push(`dyno-run.sample.json: post needs ${k}`);
if (!run.curve.every(r => Array.isArray(r) && r.length >= 4 && r.length <= 6)) errors.push("dyno-run.sample.json: rows are [x, hp, tq, whp, boost, s]");

// Drive stats: the Dyno Logger works out distance, speeds, g and the timed runs with TurboloserKit's DriveStats, a Swift
// copy of analyze() below, and sends them with a run it adds to Dragon Drive. Both are checked against this one sample.
{
  const a = app.indexOf("const R=6371000"), b = app.indexOf("/* ================= formatting");
  const lib = a < 0 || b < a ? null : Function(app.slice(a, b) + ";return{analyze,thin}")();
  const s = JSON.parse(read("drive-stats.sample.json"));
  if (!lib) errors.push("app.html: analyze() not found between its geo and formatting sections");
  else {
    const got = lib.analyze(s.pts), close = (x, y) => x === y || (typeof x === "number" && typeof y === "number" && Math.abs(x - y) <= 1e-6 * Math.max(1, Math.abs(y)));
    const walk = (x, y, at) => {
      if (y && typeof y === "object") { for (const k of new Set([...Object.keys(x || {}), ...Object.keys(y)])) walk(x && x[k], y[k], at + "." + k) }
      else if (!close(x, y)) errors.push(`drive-stats.sample.json: analyze()${at} is ${x}, the sample says ${y}`);
    };
    walk(got, s.stats, "");
    const kept = lib.thin(s.pts).map(p => p[2]);
    if (JSON.stringify(kept) !== JSON.stringify(s.thinT)) errors.push(`drive-stats.sample.json: thin() keeps ${kept.length} points, the sample ${s.thinT.length}`);
  }
}

for (const e of errors) console.log("::error::" + e);
if (!errors.length) console.log(`Contract OK: ${fields.length} dyno fields match app.html; samples are well formed; analyze() and thin() match drive-stats.sample.json.`);
process.exit(errors.length ? 1 : 0);
