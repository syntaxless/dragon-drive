// Video Overlay widget module 012fb4d, built from https://github.com/syntaxless/video-overlay (src/lib.ts).
// MIT License, Copyright (c) syntaxless. Do not edit a vendored copy: change video-overlay and rebuild with npm run build:lib.
//#region src/overlay/common.ts
var FONT$1 = "system-ui, -apple-system, \"Segoe UI\", sans-serif";
var PANEL$1 = "rgba(10, 12, 16, 0.55)";
var ACCENT = "#ffb020";
var STANDARD = {
	font: FONT$1,
	size: 1,
	panel: PANEL$1,
	fill: "#3b9cff",
	marker: ACCENT
};
/** Adds a rounded rectangle to the current path. Falls back to arcs where roundRect is missing (Safari before 16). */
function roundedRect(ctx, x, y, w, h, r) {
	if (typeof ctx.roundRect === "function") {
		ctx.roundRect(x, y, w, h, r);
		return;
	}
	ctx.moveTo(x + r, y);
	ctx.arcTo(x + w, y, x + w, y + h, r);
	ctx.arcTo(x + w, y + h, x, y + h, r);
	ctx.arcTo(x, y + h, x, y, r);
	ctx.arcTo(x, y, x + w, y, r);
	ctx.closePath();
}
function panel(ctx, x, y, w, h, r, skin = STANDARD) {
	ctx.fillStyle = skin.panel;
	ctx.beginPath();
	roundedRect(ctx, x, y, w, h, r);
	ctx.fill();
}
/** Finds the last index with samples[i].t <= t. */
function indexAt(times, t) {
	let lo = 0;
	let hi = times.length - 1;
	if (hi < 0 || t < times[0]) return -1;
	while (hi - lo > 1) {
		const mid = lo + hi >> 1;
		if (times[mid] <= t) lo = mid;
		else hi = mid;
	}
	return times[hi] <= t ? hi : lo;
}
/** Keeps at most `max` evenly spaced items, always including the last. */
function decimate(items, max) {
	if (items.length <= max) return items;
	const step = (items.length - 1) / (max - 1);
	return Array.from({ length: max }, (_, i) => items[Math.round(i * step)]);
}
//#endregion
//#region src/overlay/speed.ts
var MPS_TO = {
	mph: 2.2369363,
	kmh: 3.6
};
var SPEED_LABEL = {
	mph: "MPH",
	kmh: "KM/H"
};
var START = Math.PI * .75;
var SWEEP = Math.PI * 1.5;
/** Side of the box the ring, needle and digital looks fill, at 1080p. */
var GAUGE_BOX = 276;
/**
* Draws a speed gauge whose bottom-left corner is at (left, bottom). `u` is the
* scale (1 at 1080p). Returns the width it used.
*/
function drawSpeedGauge(ctx, left, bottom, u, value, opts, skin = STANDARD) {
	const fraction = value === void 0 ? 0 : Math.min(Math.max(value / opts.max, 0), 1);
	const text = value === void 0 ? "--" : Math.round(value).toString();
	ctx.save();
	let width = 276 * u;
	if (opts.look === "dial") drawDial(ctx, u, left, bottom, text, fraction, opts, skin);
	else if (opts.look === "digital") drawDigital(ctx, u, left, bottom, text, fraction, opts, skin);
	else if (opts.look === "bar") width = drawBar(ctx, u, left, bottom, text, fraction, opts, skin);
	else drawArc(ctx, u, left, bottom, text, fraction, opts, skin);
	ctx.restore();
	return width;
}
/** A glowing ring that fills with speed, with the number in the middle. */
function drawArc(ctx, u, left, bottom, text, fraction, opts, skin) {
	const r = 120 * u;
	const cx = left + 18 * u + r;
	const cy = bottom - 18 * u - r;
	const s = skin.size;
	ctx.beginPath();
	ctx.arc(cx, cy, r + 18 * u, 0, Math.PI * 2);
	ctx.fillStyle = skin.panel;
	ctx.fill();
	ctx.lineCap = "round";
	ctx.lineWidth = 14 * u;
	ctx.beginPath();
	ctx.arc(cx, cy, r, START, START + SWEEP);
	ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
	ctx.stroke();
	if (fraction > 0) {
		ctx.beginPath();
		ctx.arc(cx, cy, r, START, START + SWEEP * fraction);
		ctx.strokeStyle = skin.fill;
		ctx.stroke();
	}
	ctx.fillStyle = "#ffffff";
	ctx.textAlign = "center";
	ctx.textBaseline = "alphabetic";
	ctx.font = `700 ${84 * u * s}px ${skin.font}`;
	ctx.fillText(text, cx, cy + 22 * u * s);
	ctx.font = `600 ${24 * u * s}px ${skin.font}`;
	ctx.fillStyle = "rgba(255, 255, 255, 0.75)";
	ctx.fillText(opts.label, cx, cy + 62 * u * s);
}
/** A classic analogue speedometer with numbered ticks and a needle. */
function drawDial(ctx, u, left, bottom, text, fraction, opts, skin) {
	const r = 128 * u;
	const cx = left + 138 * u;
	const cy = bottom - 138 * u;
	const s = skin.size;
	const angle = (f) => START + SWEEP * f;
	ctx.beginPath();
	ctx.arc(cx, cy, r + 10 * u, 0, Math.PI * 2);
	ctx.fillStyle = skin.panel;
	ctx.fill();
	ctx.lineWidth = 3 * u;
	ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
	ctx.stroke();
	const major = opts.max <= 160 ? 20 : 40;
	const minor = major / 2;
	ctx.lineCap = "butt";
	ctx.textAlign = "center";
	ctx.textBaseline = "middle";
	ctx.font = `600 ${20 * u * s}px ${skin.font}`;
	for (let v = 0; v <= opts.max + 1e-6; v += minor) {
		const a = angle(v / opts.max);
		const isMajor = Math.abs(v / major - Math.round(v / major)) < 1e-6;
		const outer = r - 6 * u;
		const inner = outer - (isMajor ? 18 : 9) * u;
		ctx.beginPath();
		ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
		ctx.lineTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer);
		ctx.lineWidth = (isMajor ? 4 : 2) * u;
		ctx.strokeStyle = isMajor ? "#ffffff" : "rgba(255, 255, 255, 0.55)";
		ctx.stroke();
		if (isMajor) {
			const lr = r - 42 * u;
			ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
			ctx.fillText(String(v), cx + Math.cos(a) * lr, cy + Math.sin(a) * lr);
		}
	}
	ctx.textBaseline = "alphabetic";
	ctx.fillStyle = "#ffffff";
	ctx.font = `700 ${40 * u * s}px ${skin.font}`;
	ctx.fillText(text, cx, cy + 82 * u);
	ctx.fillStyle = "rgba(255, 255, 255, 0.7)";
	ctx.font = `600 ${16 * u * s}px ${skin.font}`;
	ctx.fillText(opts.label, cx, cy + 104 * u);
	const a = angle(fraction);
	const tip = r - 14 * u;
	const tail = 18 * u;
	const half = 5 * u;
	const nx = Math.cos(a);
	const ny = Math.sin(a);
	ctx.beginPath();
	ctx.moveTo(cx + nx * tip, cy + ny * tip);
	ctx.lineTo(cx - ny * half - nx * tail, cy + nx * half - ny * tail);
	ctx.lineTo(cx + ny * half - nx * tail, cy - nx * half - ny * tail);
	ctx.closePath();
	ctx.fillStyle = skin.fill;
	ctx.fill();
	ctx.beginPath();
	ctx.arc(cx, cy, 11 * u, 0, Math.PI * 2);
	ctx.fillStyle = "#1b1e24";
	ctx.fill();
	ctx.lineWidth = 3 * u;
	ctx.strokeStyle = skin.fill;
	ctx.stroke();
}
/** A big number on a panel with a segmented bar underneath, like a dash display. */
function drawDigital(ctx, u, left, bottom, text, fraction, opts, skin) {
	const w = 276 * u;
	const h = 156 * u;
	const x = left;
	const y = bottom - h;
	const pad = 22 * u;
	const s = skin.size;
	ctx.fillStyle = skin.panel;
	ctx.beginPath();
	roundedRect(ctx, x, y, w, h, 16 * u);
	ctx.fill();
	ctx.textBaseline = "alphabetic";
	ctx.textAlign = "right";
	ctx.fillStyle = "#ffffff";
	ctx.font = `800 ${96 * u * s}px ${skin.font}`;
	const numRight = x + w - 92 * u;
	ctx.fillText(text, numRight, y + 102 * u);
	ctx.textAlign = "left";
	ctx.fillStyle = skin.fill;
	ctx.font = `700 ${24 * u * s}px ${skin.font}`;
	ctx.fillText(opts.label, numRight + 12 * u, y + 102 * u);
	const segments = 20;
	const gap = 4 * u;
	const barY = y + h - pad - 14 * u;
	const segW = (w - pad * 2 - gap * 19) / segments;
	const lit = Math.round(fraction * segments);
	for (let i = 0; i < segments; i++) {
		const p = i / segments;
		ctx.fillStyle = i < lit ? p < .6 ? "#3ddc84" : p < .85 ? ACCENT : "#ff4d3d" : "rgba(255, 255, 255, 0.14)";
		ctx.fillRect(x + pad + i * (segW + gap), barY, segW, 14 * u);
	}
}
/** A big number with a thin bar under it that fills towards `max` (such as the trip's top speed). Returns its width. */
function drawBar(ctx, u, left, bottom, text, fraction, opts, skin) {
	const s = skin.size;
	const big = `700 ${130 * u * s}px ${skin.font}`;
	const small = `600 ${36 * u * s}px ${skin.font}`;
	ctx.font = big;
	const wide = ctx.measureText("188").width;
	ctx.font = small;
	const w = Math.max(330 * u, wide + ctx.measureText(opts.label).width + 70 * u);
	const h = 200 * u;
	ctx.fillStyle = skin.panel;
	ctx.beginPath();
	roundedRect(ctx, left, bottom - h, w, h, 22 * u);
	ctx.fill();
	ctx.textAlign = "left";
	ctx.textBaseline = "alphabetic";
	ctx.fillStyle = "#ffffff";
	ctx.font = big;
	ctx.fillText(text, left + 26 * u, bottom - 44 * u);
	const tw = ctx.measureText(text).width;
	ctx.fillStyle = "rgba(255, 255, 255, 0.7)";
	ctx.font = small;
	ctx.fillText(opts.label, left + 34 * u + tw, bottom - 44 * u);
	const bw = w - 52 * u;
	ctx.fillStyle = "rgba(255, 255, 255, 0.15)";
	ctx.fillRect(left + 26 * u, bottom - 30 * u, bw, 10 * u);
	ctx.fillStyle = skin.fill;
	ctx.fillRect(left + 26 * u, bottom - 30 * u, bw * fraction, 10 * u);
	return w;
}
//#endregion
//#region src/telemetry/openmeteo.ts
/** Short description of a WMO weather code. */
function describeWeather(code) {
	if (code === 0) return "Clear";
	if (code <= 2) return "Partly cloudy";
	if (code === 3) return "Overcast";
	if (code === 45 || code === 48) return "Fog";
	if (code >= 51 && code <= 57) return "Drizzle";
	if (code >= 61 && code <= 67 || code >= 80 && code <= 82) return "Rain";
	if (code >= 71 && code <= 77 || code === 85 || code === 86) return "Snow";
	if (code >= 95) return "Thunderstorm";
	return "Cloudy";
}
//#endregion
//#region src/overlay/info.ts
var POINTS = [
	"N",
	"NE",
	"E",
	"SE",
	"S",
	"SW",
	"W",
	"NW"
];
function compassPoint(degrees) {
	const d = (degrees % 360 + 360) % 360;
	return POINTS[Math.round(d / 45) % 8];
}
/** Compass badge (an arrow pointing the way of travel, north up, and N/NE/E...) with its top-left at (x, y). Returns its width. */
function drawCompassBadge(ctx, x, y, u, heading, skin = STANDARD) {
	const w = 150 * u;
	const h = 76 * u;
	ctx.save();
	panel(ctx, x, y, w, h, 18 * u, skin);
	const cx = x + 40 * u;
	const cy = y + h / 2;
	ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
	ctx.lineWidth = 3 * u;
	ctx.beginPath();
	ctx.arc(cx, cy, 24 * u, 0, Math.PI * 2);
	ctx.stroke();
	if (heading !== void 0) {
		ctx.save();
		ctx.translate(cx, cy);
		ctx.rotate(heading * Math.PI / 180);
		ctx.beginPath();
		ctx.moveTo(0, -20 * u);
		ctx.lineTo(11 * u, 12 * u);
		ctx.lineTo(0, 6 * u);
		ctx.lineTo(-11 * u, 12 * u);
		ctx.closePath();
		ctx.fillStyle = "#ffffff";
		ctx.fill();
		ctx.restore();
	}
	ctx.fillStyle = "#ffffff";
	ctx.textAlign = "left";
	ctx.textBaseline = "middle";
	ctx.font = `700 ${34 * u * skin.size}px ${skin.font}`;
	ctx.fillText(heading === void 0 ? "--" : compassPoint(heading), x + 76 * u, cy + 2 * u);
	ctx.restore();
	return w;
}
/** Temperature, sky and wind chip with its top-left at (x, y). Temperature in °C and wind in km/h, as Open-Meteo gives them. */
function drawWeatherChip(ctx, x, y, u, weather, units, skin = STANDARD) {
	const h = 76 * u;
	const s = skin.size;
	const temp = units === "imperial" ? weather.temperature * 1.8 + 32 : weather.temperature;
	const wind = units === "imperial" ? weather.windSpeed / 1.609344 : weather.windSpeed;
	const main = `${Math.round(temp)}°${units === "imperial" ? "F" : "C"}`;
	const detail = `${describeWeather(weather.code)} · Wind ${Math.round(wind)} ${units === "imperial" ? "mph" : "km/h"} ${compassPoint(weather.windDirection)}`;
	ctx.save();
	ctx.font = `700 ${34 * u * s}px ${skin.font}`;
	const mainW = ctx.measureText(main).width;
	ctx.font = `500 ${22 * u * s}px ${skin.font}`;
	const detailW = ctx.measureText(detail).width;
	const w = 24 * u + mainW + 16 * u + detailW + 24 * u;
	panel(ctx, x, y, w, h, 18 * u, skin);
	ctx.textAlign = "left";
	ctx.textBaseline = "middle";
	ctx.fillStyle = "#ffffff";
	ctx.font = `700 ${34 * u * s}px ${skin.font}`;
	ctx.fillText(main, x + 24 * u, y + h / 2 + 2 * u);
	ctx.fillStyle = "rgba(255, 255, 255, 0.8)";
	ctx.font = `500 ${22 * u * s}px ${skin.font}`;
	ctx.fillText(detail, x + 24 * u + mainW + 16 * u, y + h / 2 + 2 * u);
	ctx.restore();
	return w;
}
//#endregion
//#region src/overlay/elevation.ts
/** An elevation profile of at most 600 points from samples with a time (s) and altitude (m). */
function profileOf(samples) {
	const s = decimate(samples.filter((x) => x.alt !== void 0 && x.alt !== null), 600);
	if (s.length < 2) return void 0;
	const alts = Float64Array.from(s, (x) => x.alt);
	return {
		times: Float64Array.from(s, (x) => x.t),
		alts,
		min: Math.min(...alts),
		max: Math.max(...alts)
	};
}
var M_TO_FT = 3.28084;
/** Where the profile's graph sits inside an elevation panel; the retro look shares it. */
function profileGeometry(p, x0, y0, w, h, u) {
	const pad = 20 * u;
	const gx = x0 + pad;
	const gw = w - pad * 2;
	const gy = y0 + 68 * u;
	const gh = h - 68 * u - pad;
	const range = Math.max(p.max - p.min, 30);
	const mid = (p.max + p.min) / 2;
	const t0 = p.times[0];
	const t1 = p.times[p.times.length - 1];
	const X = (time) => gx + (time - t0) / Math.max(t1 - t0, 1e-6) * gw;
	const Y = (a) => gy + gh / 2 - (a - mid) / range * gh;
	return {
		pad,
		gx,
		gw,
		gy,
		gh,
		t0,
		t1,
		X,
		Y
	};
}
/** Elevation panel with its top-left at (x0, y0). `alt` is metres now (undefined before the start), `t` the time on the profile's clock. */
function drawElevationPanel(ctx, x0, y0, w, h, u, p, alt, t, units, skin = STANDARD) {
	const s = skin.size;
	ctx.save();
	panel(ctx, x0, y0, w, h, 18 * u, skin);
	const G = profileGeometry(p, x0, y0, w, h, u);
	const value = alt === void 0 ? "--" : Math.round(units === "imperial" ? alt * M_TO_FT : alt).toLocaleString("en-US");
	ctx.fillStyle = "#ffffff";
	ctx.textAlign = "left";
	ctx.font = `700 ${40 * u * s}px ${skin.font}`;
	ctx.fillText(value, x0 + G.pad, y0 + 52 * u);
	const valueW = ctx.measureText(value).width;
	ctx.font = `600 ${20 * u * s}px ${skin.font}`;
	ctx.fillStyle = "rgba(255, 255, 255, 0.75)";
	ctx.fillText(units === "imperial" ? "FT" : "M", x0 + G.pad + valueW + 8 * u, y0 + 52 * u);
	ctx.textAlign = "right";
	ctx.fillText("ELEVATION", x0 + w - G.pad, y0 + 50 * u);
	ctx.beginPath();
	ctx.moveTo(G.X(p.times[0]), G.gy + G.gh);
	for (let i = 0; i < p.alts.length; i++) ctx.lineTo(G.X(p.times[i]), G.Y(p.alts[i]));
	ctx.lineTo(G.X(G.t1), G.gy + G.gh);
	ctx.closePath();
	ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
	ctx.fill();
	if (alt !== void 0 && indexAt(p.times, t) >= 0) {
		const cx = G.X(Math.min(Math.max(t, G.t0), G.t1));
		ctx.strokeStyle = "rgba(255, 255, 255, 0.6)";
		ctx.lineWidth = 2 * u;
		ctx.beginPath();
		ctx.moveTo(cx, G.gy);
		ctx.lineTo(cx, G.gy + G.gh);
		ctx.stroke();
		ctx.beginPath();
		ctx.arc(cx, G.Y(alt), 7 * u, 0, Math.PI * 2);
		ctx.fillStyle = skin.marker;
		ctx.fill();
	}
	ctx.restore();
}
//#endregion
//#region src/overlay/route.ts
/** Projects a track (time in s, lat, lon) onto a flat square; flat-earth is fine at road-trip scale. */
function projectTrack(samples) {
	const s = decimate(samples.filter((x) => x.lat != null && x.lon != null), 2e3);
	if (s.length < 2) return void 0;
	const lat0 = s.reduce((a, x) => a + x.lat, 0) / s.length;
	const k = Math.cos(lat0 * Math.PI / 180);
	const px = s.map((x) => x.lon * k);
	const py = s.map((x) => -x.lat);
	const minX = Math.min(...px), maxX = Math.max(...px);
	const minY = Math.min(...py), maxY = Math.max(...py);
	const span = Math.max(maxX - minX, maxY - minY, 1e-6);
	return {
		times: Float64Array.from(s, (x) => x.t),
		xs: Float64Array.from(px, (x) => (x - minX) / span),
		ys: Float64Array.from(py, (y) => (y - minY) / span),
		w: (maxX - minX) / span,
		h: (maxY - minY) / span
	};
}
/** Panel size that fits the route's shape into at most max x max (and not too thin), padding included. */
function routeBox(p, u, max = 300) {
	const pad = 24 * u;
	return {
		w: Math.max(max * u * p.w, 120 * u) + pad * 2,
		h: Math.max(max * u * p.h, 120 * u) + pad * 2
	};
}
/** Where the route's points land inside a panel, and where the dot is at time t (null before the start). */
function routeGeometry(p, x0, y0, w, h, u, t) {
	const pad = 24 * u;
	const boxW = w - pad * 2;
	const boxH = h - pad * 2;
	const s = Math.min(boxW / Math.max(p.w, 1e-6), boxH / Math.max(p.h, 1e-6));
	const ox = x0 + pad + (boxW - p.w * s) / 2;
	const oy = y0 + pad + (boxH - p.h * s) / 2;
	const X = (i) => ox + p.xs[i] * s;
	const Y = (i) => oy + p.ys[i] * s;
	const now = indexAt(p.times, t);
	let dot = null;
	if (now >= 0) {
		let dx = X(now);
		let dy = Y(now);
		if (now < p.xs.length - 1) {
			const f = (t - p.times[now]) / (p.times[now + 1] - p.times[now]);
			dx += (X(now + 1) - dx) * f;
			dy += (Y(now + 1) - dy) * f;
		}
		dot = [dx, dy];
	}
	return {
		X,
		Y,
		now,
		dot
	};
}
/** Route panel with its top-left at (x0, y0); the route is fitted inside, centred. */
function drawRoutePanel(ctx, x0, y0, w, h, u, p, t, skin = STANDARD) {
	panel(ctx, x0, y0, w, h, 18 * u, skin);
	const { X, Y, now, dot } = routeGeometry(p, x0, y0, w, h, u, t);
	ctx.save();
	ctx.lineJoin = "round";
	ctx.lineCap = "round";
	ctx.lineWidth = 6 * u;
	ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
	ctx.beginPath();
	for (let i = 0; i < p.xs.length; i++) (i ? ctx.lineTo : ctx.moveTo).call(ctx, X(i), Y(i));
	ctx.stroke();
	if (dot) {
		ctx.strokeStyle = skin.marker;
		ctx.beginPath();
		for (let i = 0; i <= now; i++) (i ? ctx.lineTo : ctx.moveTo).call(ctx, X(i), Y(i));
		ctx.lineTo(dot[0], dot[1]);
		ctx.stroke();
		ctx.beginPath();
		ctx.arc(dot[0], dot[1], 11 * u, 0, Math.PI * 2);
		ctx.fillStyle = "#ffffff";
		ctx.fill();
		ctx.lineWidth = 4 * u;
		ctx.strokeStyle = skin.marker;
		ctx.stroke();
	}
	ctx.restore();
}
//#endregion
//#region src/overlay/gforce.ts
/**
* G-force meter: two rings and a dot at the current g (x right, y forward, in g;
* 1.2 g reaches the outer ring), top-left at (x, y), `size` square.
*/
function drawGMeter(ctx, x, y, size, u, gx, gy, skin = STANDARD) {
	const R = 88 * u;
	const cx = x + size / 2;
	const cy = y + size / 2;
	ctx.save();
	panel(ctx, x, y, size, size, 22 * u, skin);
	ctx.strokeStyle = "rgba(255, 255, 255, 0.25)";
	ctx.lineWidth = 2 * u;
	for (const r of [.5, 1]) {
		ctx.beginPath();
		ctx.arc(cx, cy, R * r / 1.2, 0, Math.PI * 2);
		ctx.stroke();
	}
	ctx.beginPath();
	ctx.moveTo(cx - R, cy);
	ctx.lineTo(cx + R, cy);
	ctx.moveTo(cx, cy - R);
	ctx.lineTo(cx, cy + R);
	ctx.stroke();
	const gm = Math.hypot(gx, gy);
	const cl = Math.min(1, 1.2 / Math.max(gm, 1e-6));
	ctx.fillStyle = "#ff7a45";
	ctx.beginPath();
	ctx.arc(cx + gx * cl * R / 1.2, cy - gy * cl * R / 1.2, 13 * u, 0, Math.PI * 2);
	ctx.fill();
	ctx.fillStyle = "#ffffff";
	ctx.font = `700 ${30 * u * skin.size}px ${skin.font}`;
	ctx.textAlign = "center";
	ctx.textBaseline = "alphabetic";
	ctx.fillText(gm.toFixed(2) + " g", cx, cy + R + 8 * u);
	ctx.restore();
}
//#endregion
//#region src/overlay/pedals.ts
var FONT = "system-ui, -apple-system, \"Segoe UI\", sans-serif";
/**
* Draws RPM and throttle/brake bars to the right of the speedometer.
* Uses the same 1080p-relative sizing as the speedometer.
*/
function drawPedals(ctx, height, sample, opts) {
	const bars = [];
	if (opts.throttle) bars.push({
		label: "THR",
		value: sample?.throttle,
		color: "#3ddc84"
	});
	if (opts.brake) bars.push({
		label: "BRK",
		value: sample?.brake,
		color: "#ff4d4d",
		note: opts.brakeEstimated ? "est." : void 0
	});
	if (bars.length === 0 && !opts.rpm) return;
	const u = height / 1080;
	const barW = 34 * u;
	const gap = 22 * u;
	const pad = 22 * u;
	const barH = 190 * u;
	const rpmH = opts.rpm ? 56 * u : 0;
	const width = Math.max(bars.length * barW + (bars.length - 1) * gap + pad * 2, opts.rpm ? 150 * u : 0);
	const panelH = barH + rpmH + 70 * u;
	const x = 340 * u;
	const y = height - 42 * u - panelH;
	ctx.save();
	ctx.fillStyle = "rgba(10, 12, 16, 0.55)";
	roundRect(ctx, x, y, width, panelH, 18 * u);
	ctx.fill();
	ctx.textAlign = "center";
	if (opts.rpm) {
		ctx.fillStyle = "#ffffff";
		ctx.font = `700 ${38 * u}px ${FONT}`;
		ctx.fillText(sample?.rpm !== void 0 ? Math.round(sample.rpm).toLocaleString("en-US") : "--", x + width / 2, y + 48 * u);
		ctx.font = `600 ${18 * u}px ${FONT}`;
		ctx.fillStyle = "rgba(255, 255, 255, 0.75)";
		ctx.fillText("RPM", x + width / 2, y + 70 * u);
	}
	let bx = x + (width - (bars.length * barW + (bars.length - 1) * gap)) / 2;
	const by = y + rpmH + 22 * u;
	for (const bar of bars) {
		const f = bar.value === void 0 ? 0 : Math.min(Math.max(bar.value / 100, 0), 1);
		ctx.fillStyle = "rgba(255, 255, 255, 0.18)";
		roundRect(ctx, bx, by, barW, barH, 8 * u);
		ctx.fill();
		if (f > 0) {
			ctx.fillStyle = bar.color;
			ctx.save();
			roundRect(ctx, bx, by, barW, barH, 8 * u);
			ctx.clip();
			ctx.fillRect(bx, by + barH * (1 - f), barW, barH * f);
			ctx.restore();
		}
		ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
		ctx.font = `600 ${18 * u}px ${FONT}`;
		ctx.fillText(bar.label, bx + barW / 2, by + barH + 26 * u);
		if (bar.note) {
			ctx.font = `500 ${14 * u}px ${FONT}`;
			ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
			ctx.fillText(bar.note, bx + barW / 2, by + barH + 44 * u);
		}
		bx += barW + gap;
	}
	ctx.restore();
}
function roundRect(ctx, x, y, w, h, r) {
	ctx.beginPath();
	roundedRect(ctx, x, y, w, h, r);
}
//#endregion
//#region src/overlay/retro.ts
/** The retro look's typefaces and colours, for apps that draw their own panels in the same style. */
var RETRO = {
	display: "Orbitron, \"Share Tech Mono\", ui-monospace, monospace",
	mono: "\"Share Tech Mono\", ui-monospace, Menlo, Consolas, monospace",
	cyan: "#2ef2ff",
	magenta: "#ff3df2",
	amber: "#ffc53d",
	green: "#3dff9a",
	red: "#ff3d5a",
	dim: "rgba(46, 242, 255, 0.16)",
	panel: "rgba(8, 4, 24, 0.62)"
};
var DISPLAY = "Orbitron, \"Share Tech Mono\", ui-monospace, monospace";
var MONO = "\"Share Tech Mono\", ui-monospace, Menlo, Consolas, monospace";
var CYAN = "#2ef2ff";
var MAGENTA = "#ff3df2";
var AMBER = "#ffc53d";
var GREEN = "#3dff9a";
var RED = "#ff3d5a";
var DIM = "rgba(46, 242, 255, 0.16)";
var PANEL = "rgba(8, 4, 24, 0.62)";
/** Fonts the theme draws with. Canvas only uses a web font once it has loaded. */
function loadRetroFonts() {
	if (typeof document === "undefined" || !document.fonts) return Promise.resolve();
	return Promise.all([
		"700 16px Orbitron",
		"900 16px Orbitron",
		"400 16px \"Share Tech Mono\""
	].map((f) => document.fonts.load(f)));
}
function glow(ctx, color, blur) {
	ctx.shadowColor = color;
	ctx.shadowBlur = blur;
}
function noGlow(ctx) {
	ctx.shadowBlur = 0;
	ctx.shadowColor = "transparent";
}
/** A box with its top-left and bottom-right corners cut off. */
function chamfer(ctx, x, y, w, h, c) {
	ctx.beginPath();
	ctx.moveTo(x + c, y);
	ctx.lineTo(x + w, y);
	ctx.lineTo(x + w, y + h - c);
	ctx.lineTo(x + w - c, y + h);
	ctx.lineTo(x, y + h);
	ctx.lineTo(x, y + c);
	ctx.closePath();
}
/**
* Dark glass panel with scanlines, a neon edge and a label tab hanging off
* its top edge.
*/
function hudPanel(ctx, u, x, y, w, h, label) {
	const c = 16 * u;
	ctx.save();
	chamfer(ctx, x, y, w, h, c);
	ctx.fillStyle = PANEL;
	ctx.fill();
	ctx.save();
	ctx.clip();
	ctx.fillStyle = "rgba(46, 242, 255, 0.06)";
	for (let yy = y; yy < y + h; yy += 4 * u) ctx.fillRect(x, yy, w, 1.5 * u);
	ctx.restore();
	glow(ctx, CYAN, 10 * u);
	ctx.strokeStyle = "rgba(46, 242, 255, 0.75)";
	ctx.lineWidth = 2 * u;
	chamfer(ctx, x, y, w, h, c);
	ctx.stroke();
	const k = 14 * u;
	ctx.strokeStyle = CYAN;
	ctx.lineWidth = 4 * u;
	ctx.beginPath();
	ctx.moveTo(x + w - k, y);
	ctx.lineTo(x + w, y);
	ctx.lineTo(x + w, y + k);
	ctx.moveTo(x, y + h - k);
	ctx.lineTo(x, y + h);
	ctx.lineTo(x + k, y + h);
	ctx.stroke();
	noGlow(ctx);
	if (label) {
		ctx.font = `400 ${14 * u}px ${MONO}`;
		const tw = ctx.measureText(label).width;
		const th = 18 * u;
		const tx = x + c;
		const ty = y - th;
		ctx.beginPath();
		ctx.moveTo(tx, ty + th);
		ctx.lineTo(tx + th * .6, ty);
		ctx.lineTo(tx + tw + 24 * u, ty);
		ctx.lineTo(tx + tw + 24 * u + th * .6, ty + th);
		ctx.closePath();
		ctx.fillStyle = CYAN;
		ctx.fill();
		ctx.fillStyle = "#08041a";
		ctx.textAlign = "left";
		ctx.textBaseline = "middle";
		ctx.fillText(label, tx + 12 * u + th * .3, ty + th / 2 + u);
	}
	ctx.restore();
}
/** Mixes two #rrggbb colours. */
function mix(a, b, f) {
	const p = (s, i) => parseInt(s.slice(i, i + 2), 16);
	const ch = (i) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * f);
	return `rgb(${ch(1)}, ${ch(3)}, ${ch(5)})`;
}
/** Side of the square speed panel at 1080p. The pedal panel matches its height. */
var SPEED_BOX = 276;
/** The retro speed panel (276 x 276 at 1080p) with its bottom-left at (left, bottom). Value, max and label in the caller's unit. */
function drawRetroSpeedGauge(ctx, left, bottom, u, value, max, label) {
	const size = SPEED_BOX * u;
	const x = left;
	const y = bottom - size;
	const fraction = value === void 0 ? 0 : Math.min(Math.max(value / max, 0), 1);
	const text = value === void 0 ? "--" : Math.round(value).toString();
	ctx.save();
	hudPanel(ctx, u, x, y, size, size, "VELOCITY");
	const cx = x + size / 2;
	const cy = y + size / 2 + 4 * u;
	const start = Math.PI * .75;
	const sweep = Math.PI * 1.5;
	const ro = 116 * u;
	ctx.lineCap = "butt";
	for (let v = 0; v <= max + 1e-6; v += 10) {
		const a = start + sweep * (v / max);
		const major = v % 20 === 0;
		const r0 = ro - (major ? 8 : 4) * u;
		ctx.beginPath();
		ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
		ctx.lineTo(cx + Math.cos(a) * ro, cy + Math.sin(a) * ro);
		ctx.strokeStyle = major ? "rgba(46, 242, 255, 0.8)" : "rgba(46, 242, 255, 0.4)";
		ctx.lineWidth = (major ? 2.5 : 1.5) * u;
		ctx.stroke();
	}
	const segments = 28;
	const r1 = 102 * u;
	const r2 = 80 * u;
	const gap = .02;
	const lit = Math.round(fraction * segments);
	for (let i = 0; i < segments; i++) {
		const a0 = start + sweep * i / segments + gap;
		const a1 = start + sweep * (i + 1) / segments - gap;
		ctx.beginPath();
		ctx.arc(cx, cy, r1, a0, a1);
		ctx.arc(cx, cy, r2, a1, a0, true);
		ctx.closePath();
		const p = i / 27;
		if (i < lit) {
			const color = p < .85 ? mix(CYAN, MAGENTA, p / .85) : RED;
			ctx.fillStyle = color;
			glow(ctx, color, 12 * u);
			ctx.fill();
			noGlow(ctx);
		} else {
			ctx.fillStyle = DIM;
			ctx.fill();
		}
	}
	ctx.textAlign = "center";
	ctx.textBaseline = "alphabetic";
	ctx.font = `900 ${70 * u}px ${DISPLAY}`;
	const grad = ctx.createLinearGradient(0, cy - 40 * u, 0, cy + 24 * u);
	grad.addColorStop(0, "#fff6c2");
	grad.addColorStop(.45, AMBER);
	grad.addColorStop(1, MAGENTA);
	glow(ctx, MAGENTA, 18 * u);
	ctx.fillStyle = grad;
	ctx.fillText(text, cx, cy + 24 * u);
	noGlow(ctx);
	ctx.font = `400 ${22 * u}px ${MONO}`;
	ctx.fillStyle = CYAN;
	glow(ctx, CYAN, 8 * u);
	ctx.fillText(label, cx, cy + 100 * u);
	noGlow(ctx);
	ctx.restore();
}
/** RPM readout and throttle/brake as stacked LED ladders, next to the speed widget. */
function drawRetroPedals(ctx, height, sample, opts) {
	const bars = [];
	if (opts.throttle) bars.push({
		label: "THR",
		value: sample?.throttle,
		color: GREEN
	});
	if (opts.brake) bars.push({
		label: "BRK",
		value: sample?.brake,
		color: RED,
		note: opts.brakeEstimated ? "EST" : void 0
	});
	if (bars.length === 0 && !opts.rpm) return;
	const u = height / 1080;
	const barW = 34 * u;
	const gap = 22 * u;
	const pad = 22 * u;
	const rpmH = opts.rpm ? 56 * u : 0;
	const panelH = SPEED_BOX * u;
	const barH = panelH - rpmH - 70 * u;
	const width = Math.max(bars.length * barW + (bars.length - 1) * gap + pad * 2, opts.rpm ? 160 * u : 0);
	const x = 340 * u;
	const y = height - 42 * u - panelH;
	ctx.save();
	hudPanel(ctx, u, x, y, width, panelH, "DRIVE");
	ctx.textAlign = "center";
	ctx.textBaseline = "alphabetic";
	if (opts.rpm) {
		ctx.font = `700 ${32 * u}px ${DISPLAY}`;
		ctx.fillStyle = "#ffffff";
		glow(ctx, CYAN, 12 * u);
		ctx.fillText(sample?.rpm !== void 0 ? Math.round(sample.rpm).toString() : "----", x + width / 2, y + 48 * u);
		noGlow(ctx);
		ctx.font = `400 ${16 * u}px ${MONO}`;
		ctx.fillStyle = CYAN;
		ctx.fillText("RPM", x + width / 2, y + 68 * u);
	}
	const segments = 12;
	const segGap = 4 * u;
	const segH = (barH - segGap * 11) / segments;
	let bx = x + (width - (bars.length * barW + (bars.length - 1) * gap)) / 2;
	const by = y + rpmH + 22 * u;
	for (const bar of bars) {
		const f = bar.value === void 0 ? 0 : Math.min(Math.max(bar.value / 100, 0), 1);
		const lit = Math.round(f * segments);
		for (let i = 0; i < segments; i++) {
			const sy = by + barH - (i + 1) * segH - i * segGap;
			if (i < lit) {
				ctx.fillStyle = bar.color;
				glow(ctx, bar.color, 10 * u);
				ctx.fillRect(bx, sy, barW, segH);
				noGlow(ctx);
			} else {
				ctx.fillStyle = DIM;
				ctx.fillRect(bx, sy, barW, segH);
			}
		}
		ctx.fillStyle = bar.color;
		ctx.font = `400 ${18 * u}px ${MONO}`;
		ctx.fillText(bar.label, bx + barW / 2, by + barH + 26 * u);
		if (bar.note) {
			ctx.font = `400 ${13 * u}px ${MONO}`;
			ctx.fillStyle = "rgba(46, 242, 255, 0.6)";
			ctx.fillText(bar.note, bx + barW / 2, by + barH + 43 * u);
		}
		bx += barW + gap;
	}
	ctx.restore();
}
/** Heading tape (50 degrees either side) with its top-left at (x, y); 340 x 84 at 1080p in the app. */
function drawRetroHeading(ctx, x, y, w, h, u, heading) {
	ctx.save();
	{
		hudPanel(ctx, u, x, y, w, h, "HEADING");
		const cx = x + w / 2;
		if (heading !== void 0) {
			const span = 50;
			const pxPerDeg = (w / 2 - 22 * u) / span;
			ctx.save();
			chamfer(ctx, x, y, w, h, 16 * u);
			ctx.clip();
			ctx.textAlign = "center";
			ctx.textBaseline = "alphabetic";
			ctx.font = `400 ${16 * u}px ${MONO}`;
			const first = Math.ceil((heading - span) / 5) * 5;
			for (let d = first; d <= heading + span; d += 5) {
				const off = d - heading;
				const tx = cx + off * pxPerDeg;
				ctx.globalAlpha = Math.max(0, 1 - (Math.abs(off) / span) ** 2);
				const major = d % 30 === 0;
				const mid = !major && d % 15 === 0;
				ctx.strokeStyle = CYAN;
				ctx.lineWidth = (major ? 2.5 : 1.5) * u;
				ctx.beginPath();
				ctx.moveTo(tx, y + 12 * u);
				ctx.lineTo(tx, y + 12 * u + (major ? 14 : mid ? 9 : 5) * u);
				ctx.stroke();
				if (major) {
					const n = (d % 360 + 360) % 360;
					const cardinal = [
						"N",
						"E",
						"S",
						"W"
					][n / 90];
					ctx.fillStyle = cardinal ? AMBER : CYAN;
					ctx.fillText(n % 90 === 0 ? cardinal : String(n).padStart(3, "0"), tx, y + 46 * u);
				}
			}
			ctx.restore();
		}
		ctx.fillStyle = MAGENTA;
		glow(ctx, MAGENTA, 8 * u);
		ctx.beginPath();
		ctx.moveTo(cx - 7 * u, y + 4 * u);
		ctx.lineTo(cx + 7 * u, y + 4 * u);
		ctx.lineTo(cx, y + 14 * u);
		ctx.closePath();
		ctx.fill();
		const value = heading === void 0 ? "---" : `${String(Math.round((heading % 360 + 360) % 360) % 360).padStart(3, "0")} ${compassPoint(heading)}`;
		ctx.font = `700 ${20 * u}px ${DISPLAY}`;
		const bw = ctx.measureText(value).width + 24 * u;
		const bh = 28 * u;
		const bxl = cx - bw / 2;
		const byt = y + h - bh - 6 * u;
		ctx.fillStyle = "rgba(8, 4, 24, 0.9)";
		ctx.fillRect(bxl, byt, bw, bh);
		ctx.strokeStyle = MAGENTA;
		ctx.lineWidth = 2 * u;
		ctx.strokeRect(bxl, byt, bw, bh);
		ctx.fillStyle = "#ffffff";
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		ctx.fillText(value, cx, byt + bh / 2 + u);
		noGlow(ctx);
	}
	ctx.restore();
}
/** Temperature, sky and wind readout with its top-left at (x, y). Returns its width. */
function drawRetroWeather(ctx, x, y, h, u, weather, units) {
	ctx.save();
	{
		const temp = units === "imperial" ? weather.temperature * 1.8 + 32 : weather.temperature;
		const wind = units === "imperial" ? weather.windSpeed / 1.609344 : weather.windSpeed;
		const main = `${Math.round(temp)}°${units === "imperial" ? "F" : "C"}`;
		const line1 = describeWeather(weather.code).toUpperCase();
		const line2 = `WIND ${Math.round(wind)} ${units === "imperial" ? "MPH" : "KM/H"} ${compassPoint(weather.windDirection)}`;
		ctx.font = `700 ${34 * u}px ${DISPLAY}`;
		const mainW = ctx.measureText(main).width;
		ctx.font = `400 ${20 * u}px ${MONO}`;
		const detailW = Math.max(ctx.measureText(line1).width, ctx.measureText(line2).width);
		const w = 24 * u + mainW + 22 * u + detailW + 26 * u;
		hudPanel(ctx, u, x, y, w, h, "ATMOS");
		ctx.textAlign = "left";
		ctx.textBaseline = "middle";
		ctx.font = `700 ${34 * u}px ${DISPLAY}`;
		ctx.fillStyle = "#ffffff";
		glow(ctx, CYAN, 12 * u);
		ctx.fillText(main, x + 24 * u, y + h / 2 + 2 * u);
		noGlow(ctx);
		const dx = x + 24 * u + mainW + 22 * u;
		ctx.strokeStyle = "rgba(46, 242, 255, 0.5)";
		ctx.lineWidth = 1.5 * u;
		ctx.beginPath();
		ctx.moveTo(dx - 11 * u, y + 18 * u);
		ctx.lineTo(dx - 11 * u, y + h - 18 * u);
		ctx.stroke();
		ctx.font = `400 ${20 * u}px ${MONO}`;
		ctx.fillStyle = CYAN;
		ctx.fillText(line1, dx, y + h / 2 - 12 * u);
		ctx.fillStyle = "rgba(46, 242, 255, 0.7)";
		ctx.fillText(line2, dx, y + h / 2 + 14 * u);
		ctx.restore();
		return w;
	}
}
/** Retro route panel with its top-left at (x0, y0); the route is fitted inside, centred. */
function drawRetroRoutePanel(ctx, x0, y0, pw, ph, u, p, t) {
	ctx.save();
	hudPanel(ctx, u, x0, y0, pw, ph, "NAV");
	ctx.save();
	chamfer(ctx, x0, y0, pw, ph, 16 * u);
	ctx.clip();
	ctx.strokeStyle = "rgba(46, 242, 255, 0.12)";
	ctx.lineWidth = u;
	const cell = 30 * u;
	ctx.beginPath();
	for (let gx = x0 + cell; gx < x0 + pw; gx += cell) {
		ctx.moveTo(gx, y0);
		ctx.lineTo(gx, y0 + ph);
	}
	for (let gy = y0 + cell; gy < y0 + ph; gy += cell) {
		ctx.moveTo(x0, gy);
		ctx.lineTo(x0 + pw, gy);
	}
	ctx.stroke();
	ctx.restore();
	const { X, Y, now, dot } = routeGeometry(p, x0, y0, pw, ph, u, t);
	ctx.lineJoin = "round";
	ctx.lineCap = "round";
	ctx.lineWidth = 3 * u;
	ctx.strokeStyle = "rgba(46, 242, 255, 0.45)";
	ctx.beginPath();
	for (let i = 0; i < p.xs.length; i++) (i ? ctx.lineTo : ctx.moveTo).call(ctx, X(i), Y(i));
	ctx.stroke();
	if (dot) {
		const [dx, dy] = dot;
		ctx.strokeStyle = MAGENTA;
		ctx.lineWidth = 4 * u;
		glow(ctx, MAGENTA, 12 * u);
		ctx.beginPath();
		for (let i = 0; i <= now; i++) (i ? ctx.lineTo : ctx.moveTo).call(ctx, X(i), Y(i));
		ctx.lineTo(dx, dy);
		ctx.stroke();
		const r = (12 + 3 * Math.sin(t * Math.PI * 2)) * u;
		ctx.strokeStyle = AMBER;
		glow(ctx, AMBER, 10 * u);
		ctx.lineWidth = 2.5 * u;
		ctx.beginPath();
		ctx.arc(dx, dy, r, 0, Math.PI * 2);
		for (const [ax, ay] of [
			[1, 0],
			[-1, 0],
			[0, 1],
			[0, -1]
		]) {
			ctx.moveTo(dx + ax * (r + 3 * u), dy + ay * (r + 3 * u));
			ctx.lineTo(dx + ax * (r + 11 * u), dy + ay * (r + 11 * u));
		}
		ctx.stroke();
		ctx.fillStyle = "#ffffff";
		ctx.beginPath();
		ctx.arc(dx, dy, 3.5 * u, 0, Math.PI * 2);
		ctx.fill();
		noGlow(ctx);
	}
	ctx.restore();
}
/** Retro elevation panel with its top-left at (x0, y0). `alt` in metres (undefined before the start). */
function drawRetroElevationPanel(ctx, x0, y0, w, h, u, p, alt, t, units) {
	ctx.save();
	hudPanel(ctx, u, x0, y0, w, h, "ALTITUDE");
	const pad = 20 * u;
	const value = alt === void 0 ? "----" : Math.round(units === "imperial" ? alt * M_TO_FT : alt).toString();
	ctx.textAlign = "left";
	ctx.textBaseline = "alphabetic";
	ctx.font = `700 ${36 * u}px ${DISPLAY}`;
	ctx.fillStyle = "#ffffff";
	glow(ctx, CYAN, 12 * u);
	ctx.fillText(value, x0 + pad, y0 + 52 * u);
	noGlow(ctx);
	const valueW = ctx.measureText(value).width;
	ctx.font = `400 ${20 * u}px ${MONO}`;
	ctx.fillStyle = CYAN;
	ctx.fillText(units === "imperial" ? "FT" : "M", x0 + pad + valueW + 10 * u, y0 + 52 * u);
	const { gx, gw, gy, gh, t0, t1, X, Y } = profileGeometry(p, x0, y0, w, h, u);
	const nowX = X(Math.min(Math.max(t, t0), t1));
	const started = alt !== void 0 && indexAt(p.times, t) >= 0;
	const area = () => {
		ctx.beginPath();
		ctx.moveTo(gx, gy + gh);
		for (let i = 0; i < p.alts.length; i++) ctx.lineTo(X(p.times[i]), Y(p.alts[i]));
		ctx.lineTo(gx + gw, gy + gh);
		ctx.closePath();
	};
	ctx.save();
	area();
	ctx.clip();
	ctx.lineWidth = 1.5 * u;
	for (let hx = gx; hx <= gx + gw; hx += 6 * u) {
		ctx.strokeStyle = started && hx <= nowX ? "rgba(255, 61, 242, 0.55)" : "rgba(46, 242, 255, 0.35)";
		ctx.beginPath();
		ctx.moveTo(hx, gy);
		ctx.lineTo(hx, gy + gh);
		ctx.stroke();
	}
	ctx.restore();
	ctx.strokeStyle = CYAN;
	ctx.lineWidth = 2 * u;
	ctx.lineJoin = "round";
	glow(ctx, CYAN, 8 * u);
	ctx.beginPath();
	for (let i = 0; i < p.alts.length; i++) (i ? ctx.lineTo : ctx.moveTo).call(ctx, X(p.times[i]), Y(p.alts[i]));
	ctx.stroke();
	noGlow(ctx);
	ctx.strokeStyle = "rgba(46, 242, 255, 0.5)";
	ctx.beginPath();
	ctx.moveTo(gx, gy + gh);
	ctx.lineTo(gx + gw, gy + gh);
	ctx.stroke();
	if (started) {
		const my = Y(alt);
		ctx.strokeStyle = AMBER;
		ctx.lineWidth = 2 * u;
		ctx.setLineDash([4 * u, 4 * u]);
		ctx.beginPath();
		ctx.moveTo(nowX, gy);
		ctx.lineTo(nowX, gy + gh);
		ctx.stroke();
		ctx.setLineDash([]);
		const d = 7 * u;
		ctx.fillStyle = AMBER;
		glow(ctx, AMBER, 10 * u);
		ctx.beginPath();
		ctx.moveTo(nowX, my - d);
		ctx.lineTo(nowX + d, my);
		ctx.lineTo(nowX, my + d);
		ctx.lineTo(nowX - d, my);
		ctx.closePath();
		ctx.fill();
		noGlow(ctx);
	}
	ctx.restore();
}
/**
* Retro g-force meter: a target with a reticle at the current g (x right,
* y forward, in g; 1.2 g reaches the outer ring), top-left at (x, y).
*/
function drawRetroGMeter(ctx, x, y, size, u, gx, gy) {
	ctx.save();
	hudPanel(ctx, u, x, y, size, size, "G-FORCE");
	const cx = x + size / 2;
	const cy = y + size / 2 - 8 * u;
	const R = 78 * u;
	ctx.strokeStyle = "rgba(46, 242, 255, 0.35)";
	ctx.lineWidth = 1.5 * u;
	for (const r of [.5, 1]) {
		ctx.beginPath();
		ctx.arc(cx, cy, R * r, 0, Math.PI * 2);
		ctx.stroke();
	}
	ctx.beginPath();
	ctx.moveTo(cx - R, cy);
	ctx.lineTo(cx + R, cy);
	ctx.moveTo(cx, cy - R);
	ctx.lineTo(cx, cy + R);
	ctx.stroke();
	const gm = Math.hypot(gx, gy);
	const cl = Math.min(1, 1.2 / Math.max(gm, 1e-6));
	const px = cx + gx * cl * R / 1.2;
	const py = cy - gy * cl * R / 1.2;
	ctx.strokeStyle = AMBER;
	glow(ctx, AMBER, 10 * u);
	ctx.lineWidth = 2.5 * u;
	ctx.beginPath();
	ctx.arc(px, py, 10 * u, 0, Math.PI * 2);
	ctx.stroke();
	ctx.fillStyle = "#ffffff";
	ctx.beginPath();
	ctx.arc(px, py, 3.5 * u, 0, Math.PI * 2);
	ctx.fill();
	noGlow(ctx);
	ctx.textAlign = "center";
	ctx.textBaseline = "alphabetic";
	ctx.font = `700 ${24 * u}px ${DISPLAY}`;
	ctx.fillStyle = "#ffffff";
	glow(ctx, CYAN, 10 * u);
	ctx.fillText(gm.toFixed(2) + " G", cx, y + size - 14 * u);
	noGlow(ctx);
	ctx.restore();
}
//#endregion
//#region src/telemetry/gpmf.ts
var TYPE_SIZES = {
	b: 1,
	B: 1,
	c: 1,
	s: 2,
	S: 2,
	l: 4,
	L: 4,
	f: 4,
	d: 8,
	j: 8,
	J: 8,
	q: 4,
	Q: 8,
	F: 4,
	G: 16,
	U: 16
};
function readKlvs(view, start, end) {
	const out = [];
	let pos = start;
	while (pos + 8 <= end) {
		const key = String.fromCharCode(view.getUint8(pos), view.getUint8(pos + 1), view.getUint8(pos + 2), view.getUint8(pos + 3));
		const type = String.fromCharCode(view.getUint8(pos + 4));
		const structSize = view.getUint8(pos + 5);
		const repeat = view.getUint16(pos + 6);
		const dataLength = structSize * repeat;
		if (key === "\0\0\0\0") break;
		out.push({
			key,
			type,
			structSize,
			repeat,
			dataStart: pos + 8,
			dataLength
		});
		pos += 8 + Math.ceil(dataLength / 4) * 4;
	}
	return out;
}
function readNumber(view, type, at) {
	switch (type) {
		case "b": return view.getInt8(at);
		case "B": return view.getUint8(at);
		case "s": return view.getInt16(at);
		case "S": return view.getUint16(at);
		case "l": return view.getInt32(at);
		case "L": return view.getUint32(at);
		case "f": return view.getFloat32(at);
		case "d": return view.getFloat64(at);
		case "j": return Number(view.getBigInt64(at));
		case "J": return Number(view.getBigUint64(at));
		default: throw new Error(`Unsupported GPMF number type '${type}'`);
	}
}
function readString(view, k) {
	let s = "";
	for (let i = 0; i < k.dataLength; i++) s += String.fromCharCode(view.getUint8(k.dataStart + i));
	return s.replace(/\0+$/, "");
}
/** Reads a list of numbers (SCAL can be one value or one per element). */
function readNumbers(view, k) {
	const size = TYPE_SIZES[k.type];
	const n = k.dataLength / size;
	const out = [];
	for (let i = 0; i < n; i++) out.push(readNumber(view, k.type, k.dataStart + i * size));
	return out;
}
/**
* Reads the rows of a sensor stream as scaled numbers. Handles plain numeric
* types and the complex '?' type described by a TYPE entry (used by GPS9).
*/
function readRows(view, k, scal, typeDef) {
	const types = k.type === "?" ? (typeDef ?? "").split("") : null;
	const rows = [];
	for (let r = 0; r < k.repeat; r++) {
		const rowStart = k.dataStart + r * k.structSize;
		const row = [];
		if (types) {
			let at = rowStart;
			for (const t of types) {
				row.push(readNumber(view, t, at));
				at += TYPE_SIZES[t];
			}
		} else {
			const size = TYPE_SIZES[k.type];
			for (let i = 0; i < k.structSize / size; i++) row.push(readNumber(view, k.type, rowStart + i * size));
		}
		rows.push(row.map((v, i) => v / (scal.length > 1 ? scal[i] ?? 1 : scal[0] ?? 1)));
	}
	return rows;
}
var GPS9_EPOCH = Date.UTC(2e3, 0, 1) / 1e3;
/** Parses GPSU, a UTC timestamp written as "yymmddhhmmss.sss". */
function parseGpsu(text) {
	const m = text.match(/^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2}(?:\.\d+)?)/);
	if (!m) return void 0;
	const [, yy, mo, dd, hh, mi, ss] = m;
	return Date.UTC(2e3 + Number(yy), Number(mo) - 1, Number(dd), Number(hh), Number(mi)) / 1e3 + Number(ss);
}
/** Parses one gpmd sample (usually one second of telemetry). */
function parseGpmf(view) {
	const result = {
		gps: [],
		accel: []
	};
	for (const devc of readKlvs(view, 0, view.byteLength)) {
		if (devc.key !== "DEVC") continue;
		for (const strm of readKlvs(view, devc.dataStart, devc.dataStart + devc.dataLength)) {
			if (strm.key === "DVNM" || strm.key === "MINF") result.model ??= readString(view, strm);
			if (strm.key !== "STRM") continue;
			let scal = [1];
			let typeDef;
			let gpsFix = 3;
			let gpsDop;
			for (const k of readKlvs(view, strm.dataStart, strm.dataStart + strm.dataLength)) if (k.key === "SCAL") scal = readNumbers(view, k);
			else if (k.key === "TYPE") typeDef = readString(view, k);
			else if (k.key === "GPSF") gpsFix = readNumber(view, k.type, k.dataStart);
			else if (k.key === "GPSP") gpsDop = readNumber(view, k.type, k.dataStart) / 100;
			else if (k.key === "GPSU") result.gpsTime ??= parseGpsu(readString(view, k));
			else if (k.key === "GPS5") {
				if (gpsFix < 2) continue;
				for (const [lat, lon, alt, speed] of readRows(view, k, scal, typeDef)) result.gps.push(gpsDop === void 0 ? {
					lat,
					lon,
					alt,
					speed
				} : {
					lat,
					lon,
					alt,
					speed,
					dop: gpsDop
				});
			} else if (k.key === "GPS9") for (const row of readRows(view, k, scal, typeDef)) {
				if ((row[8] ?? 3) < 2) continue;
				result.gpsTime ??= GPS9_EPOCH + row[5] * 86400 + row[6];
				result.gps.push({
					lat: row[0],
					lon: row[1],
					alt: row[2],
					speed: row[3],
					dop: row[7]
				});
			}
			else if (k.key === "ACCL") for (const [a, b, c] of readRows(view, k, scal, typeDef)) result.accel.push([
				a,
				b,
				c
			]);
		}
	}
	return result;
}
//#endregion
//#region src/telemetry/mp4.ts
async function readBytes(file, start, length) {
	const buf = await file.slice(start, start + length).arrayBuffer();
	return new DataView(buf);
}
function fourcc(view, at) {
	return String.fromCharCode(view.getUint8(at), view.getUint8(at + 1), view.getUint8(at + 2), view.getUint8(at + 3));
}
/** Lists the top-level boxes of the file without reading their payloads. */
async function listTopLevel(file) {
	const boxes = [];
	let pos = 0;
	while (pos + 8 <= file.size) {
		const head = await readBytes(file, pos, 16);
		let size = head.getUint32(0);
		const type = fourcc(head, 4);
		let headerSize = 8;
		if (size === 1) {
			size = Number(head.getBigUint64(8));
			headerSize = 16;
		} else if (size === 0) size = file.size - pos;
		if (size < headerSize) break;
		boxes.push({
			type,
			start: pos,
			headerSize,
			size
		});
		pos += size;
	}
	return boxes;
}
/** Lists child boxes inside an in-memory buffer between start and end. */
function listChildren(view, start, end) {
	const boxes = [];
	let pos = start;
	while (pos + 8 <= end) {
		let size = view.getUint32(pos);
		const type = fourcc(view, pos + 4);
		let headerSize = 8;
		if (size === 1) {
			size = Number(view.getBigUint64(pos + 8));
			headerSize = 16;
		} else if (size === 0) size = end - pos;
		if (size < headerSize || pos + size > end) break;
		boxes.push({
			type,
			start: pos,
			headerSize,
			size
		});
		pos += size;
	}
	return boxes;
}
function findPath(view, parent, path) {
	let current = parent;
	for (const type of path) {
		if (!current) return void 0;
		current = listChildren(view, current.start + current.headerSize, current.start + current.size).find((b) => b.type === type);
	}
	return current;
}
function payload(box) {
	return box.start + box.headerSize;
}
function isGpmdTrack(view, trak) {
	const stsd = findPath(view, trak, [
		"mdia",
		"minf",
		"stbl",
		"stsd"
	]);
	if (!stsd) return false;
	return fourcc(view, payload(stsd) + 12) === "gpmd";
}
function readTimescale(view, trak) {
	const p = payload(findPath(view, trak, ["mdia", "mdhd"]));
	return view.getUint8(p) === 1 ? view.getUint32(p + 20) : view.getUint32(p + 12);
}
function readSampleTable(view, trak, timescale) {
	const stbl = findPath(view, trak, [
		"mdia",
		"minf",
		"stbl"
	]);
	const kids = listChildren(view, payload(stbl), stbl.start + stbl.size);
	const get = (t) => kids.find((b) => b.type === t);
	let p = payload(get("stsz"));
	const fixedSize = view.getUint32(p + 4);
	const count = view.getUint32(p + 8);
	const sizes = [];
	for (let i = 0; i < count; i++) sizes.push(fixedSize || view.getUint32(p + 12 + i * 4));
	const chunkOffsets = [];
	const stco = get("stco");
	const co64 = get("co64");
	if (stco) {
		p = payload(stco);
		const n = view.getUint32(p + 4);
		for (let i = 0; i < n; i++) chunkOffsets.push(view.getUint32(p + 8 + i * 4));
	} else if (co64) {
		p = payload(co64);
		const n = view.getUint32(p + 4);
		for (let i = 0; i < n; i++) chunkOffsets.push(Number(view.getBigUint64(p + 8 + i * 8)));
	}
	p = payload(get("stsc"));
	const stscEntries = [];
	const nStsc = view.getUint32(p + 4);
	for (let i = 0; i < nStsc; i++) stscEntries.push({
		firstChunk: view.getUint32(p + 8 + i * 12),
		perChunk: view.getUint32(p + 12 + i * 12)
	});
	p = payload(get("stts"));
	const durations = [];
	const nStts = view.getUint32(p + 4);
	for (let i = 0; i < nStts; i++) {
		const n = view.getUint32(p + 8 + i * 8);
		const delta = view.getUint32(p + 12 + i * 8);
		for (let j = 0; j < n; j++) durations.push(delta);
	}
	const samples = [];
	let sampleIndex = 0;
	let time = 0;
	for (let chunk = 0; chunk < chunkOffsets.length && sampleIndex < count; chunk++) {
		let entry = stscEntries[0];
		for (const e of stscEntries) if (e.firstChunk <= chunk + 1) entry = e;
		let offset = chunkOffsets[chunk];
		for (let s = 0; s < entry.perChunk && sampleIndex < count; s++) {
			const size = sizes[sampleIndex];
			const duration = (durations[sampleIndex] ?? durations[durations.length - 1] ?? 0) / timescale;
			samples.push({
				time,
				duration,
				offset,
				size
			});
			time += duration;
			offset += size;
			sampleIndex++;
		}
	}
	return samples;
}
/** Returns the GoPro metadata samples of the file, or an empty list if it has none. */
async function findGpmdSamples(file) {
	const moov = (await listTopLevel(file)).find((b) => b.type === "moov");
	if (!moov) throw new Error("Not an MP4/MOV file (no moov box found).");
	const view = await readBytes(file, moov.start, moov.size);
	const root = {
		type: "moov",
		start: 0,
		headerSize: moov.headerSize,
		size: moov.size
	};
	const trak = listChildren(view, root.headerSize, root.size).find((b) => b.type === "trak" && isGpmdTrack(view, b));
	if (!trak) return [];
	return readSampleTable(view, trak, readTimescale(view, trak));
}
async function readSample(file, sample) {
	return readBytes(file, sample.offset, sample.size);
}
//#endregion
//#region src/telemetry/gopro.ts
/**
* Reads the GPS embedded in a GoPro video. Readings inside each metadata sample
* are spread evenly across that sample's duration. Returns undefined when the
* file has no GoPro metadata track; throws when it is not an MP4 at all.
*/
async function readGoProGps(file, opts = {}) {
	const meta = await findGpmdSamples(file);
	if (meta.length === 0) return void 0;
	const samples = [];
	let startTime;
	let model;
	for (const m of meta) {
		const payload = parseGpmf(await readSample(file, m));
		model ??= payload.model;
		const { gps, gpsTime } = payload;
		if (startTime === void 0 && gpsTime !== void 0 && gps.length > 0) startTime = gpsTime - m.time;
		gps.forEach((fix, i) => {
			if (opts.maxDop !== void 0 && fix.dop !== void 0 && fix.dop > opts.maxDop) return;
			samples.push({
				t: m.time + m.duration * i / gps.length,
				lat: fix.lat,
				lon: fix.lon,
				alt: fix.alt,
				speed: fix.speed
			});
		});
	}
	return {
		model,
		startTime,
		samples
	};
}
/**
* Reads GPS telemetry embedded in a GoPro video.
* Returns undefined when the file has no GoPro metadata track or no GPS lock.
*/
async function readGoProTelemetry(file, opts = {}) {
	const got = await readGoProGps(file, opts);
	if (!got || got.samples.length === 0) return void 0;
	return {
		source: "GoPro GPS",
		samples: got.samples,
		startTime: got.startTime
	};
}
//#endregion
//#region src/lib.ts
/** The video-overlay commit this file was built from. */
var VERSION = "012fb4d";
//#endregion
export { GAUGE_BOX, MPS_TO, M_TO_FT, RETRO, SPEED_LABEL, STANDARD, VERSION, chamfer, compassPoint, describeWeather, drawCompassBadge, drawElevationPanel, drawGMeter, drawPedals, drawRetroElevationPanel, drawRetroGMeter, drawRetroHeading, drawRetroPedals, drawRetroRoutePanel, drawRetroSpeedGauge, drawRetroWeather, drawRoutePanel, drawSpeedGauge, drawWeatherChip, findGpmdSamples, glow, hudPanel, loadRetroFonts, mix, noGlow, panel, parseGpmf, profileGeometry, profileOf, projectTrack, readGoProGps, readGoProTelemetry, readSample, roundedRect, routeBox, routeGeometry };
