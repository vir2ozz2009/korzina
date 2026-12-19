/* Korzina #11. The four untouched 390×844 demo grabs are the single source of UI.
   Camera and overlays live in 1080×1920 coordinates. Local, offline Canvas 2D. */
const { createCanvas, loadImage, GlobalFonts } = require("@napi-rs/canvas");
const { readFileSync, writeFileSync, mkdirSync } = require("node:fs");
const { once } = require("node:events");
const sharp = require("sharp");
const W = 1080,
	H = 1920,
	length = 540,
	end = 450;
for (const [subset, name] of [
	["latin", "IntLatin"],
	["cyrillic", "IntCy"],
	["vietnamese", "IntViet"],
]) {
	if (
		!GlobalFonts.registerFromPath(
			require.resolve(
				"@fontsource-variable/inter/files/inter-" +
					subset +
					"-wght-normal.woff2",
			),
			name,
		)
	)
		throw Error("Inter " + subset);
}
const main = createCanvas(W, H),
	c = main.getContext("2d");
const clamp = (x) => Math.min(1, Math.max(0, x));
const ramp = (n, a, b) => clamp((n - a) / (b - a));
function ease(n, a, b) {
	const x = ramp(n, a, b);
	if (x === 0 || x === 1) return x;
	let l = 0,
		h = 1,
		m;
	for (let i = 0; i < 18; i++) {
		m = (l + h) / 2;
		if (3 * m * (1 - m) * (0.65 * (1 - m) + 0.35 * m) + m ** 3 < x) l = m;
		else h = m;
	}
	return m * m * (3 - 2 * m);
}
const mix = (a, b, t) => a + (b - a) * t;
function linear(g, x, y, xx, yy, stops) {
	const grd = g.createLinearGradient(x, y, xx, yy);
	for (const [k, v] of stops) grd.addColorStop(k, v);
	return grd;
}
function rounded(g, x, y, w, h, r, fill, stroke, line = 1) {
	g.beginPath();
	g.roundRect(x, y, w, h, r);
	if (fill) {
		g.fillStyle = fill;
		g.fill();
	}
	if (stroke) {
		g.strokeStyle = stroke;
		g.lineWidth = line;
		g.stroke();
	}
}
function shadow(g, blur, x, y, color) {
	g.shadowBlur = blur;
	g.shadowOffsetX = x;
	g.shadowOffsetY = y;
	g.shadowColor = color;
}
function type(g, size, weight, tracking = 0) {
	g.font = weight + " " + size + "px IntLatin,IntCy,IntViet";
	g.letterSpacing = tracking + "px";
	g.textAlign = "center";
	g.textBaseline = "alphabetic";
}
function label(g, str, x, y, fill = "#fff", max = 1020) {
	const width = g.measureText(str).width;
	if (width > max) throw Error(str + " wider than " + max + ": " + width);
	g.fillStyle = fill;
	g.fillText(str, x, y);
}
const grabs = {};
function status(g) {
	type(g, 16, 700, -0.3);
	label(g, "9:41", 69, 31, "#111115");
	rounded(g, 139, 10, 112, 32, 16, "#030304");
	const lens = g.createRadialGradient(232, 24, 1, 233, 26, 6);
	lens.addColorStop(0, "#252c45");
	lens.addColorStop(1, "#060708");
	rounded(g, 228, 21, 10, 10, 5, lens);
	for (let k = 0; k < 4; k++)
		rounded(g, 275 + k * 4.5, 32 - (5 + k * 3), 3.2, 5 + k * 3, 0.8, "#111115");
	for (const [r, w] of [
		[11, 2.3],
		[7.1, 2.3],
		[3.1, 3.2],
	]) {
		g.beginPath();
		g.arc(308, 31, r, -Math.PI * 0.75, -Math.PI * 0.25);
		g.lineWidth = w;
		g.strokeStyle = "#111115";
		g.stroke();
	}
	rounded(g, 324, 19, 25, 12, 3, null, "#78787c", 1);
	rounded(g, 326, 21, 21, 8, 1.8, "#111115");
	rounded(g, 350.3, 23, 1.6, 4, 1, "#78787c");
	rounded(g, 130, 833, 130, 5, 2.5, "#161618");
}
function body(g) {
	const metal = linear(g, -28, 90, 468, 735, [
		[0, "#6a6661"],
		[0.056, "#fffcf6"],
		[0.21, "#a7a39e"],
		[0.31, "#66605e"],
		[0.47, "#e5d7c7"],
		[0.62, "#88817b"],
		[0.9, "#fcf7ef"],
		[1, "#665a57"],
	]);
	for (const [x, y, h] of [
		[-15, 224, 52],
		[-15, 294, 52],
		[401.5, 269, 81],
	]) {
		rounded(g, x, y, 3.5, h, 1.7, metal, "#6d6765", 0.55);
	}
	rounded(g, -13, -13, 416, 870, 70, metal, "#635c56", 1);
	rounded(g, -11.6, -11.6, 413.2, 867.2, 69, null, "#ffffffb3", 1.1);
	rounded(g, -9, -9, 408, 862, 67, "#080808", "#423d38", 1.4);
	rounded(g, -8.5, -8.5, 407, 861, 66.6, null, "#44403a", 0.6);
	rounded(g, 0, 0, 390, 844, 58, "#f3f3f3", "#000", 2);
}
function drawRegion(g, id, y, height, dest) {
	g.drawImage(grabs[id], 0, y * 3, 1170, height * 3, 0, dest, 390, height);
}
// Inset for the status bar and home indicator. Preserve native scale, fixed header and footer.
function device(g, n, state) {
	body(g);
	g.save();
	rounded(g, 0, 0, 390, 844, 58);
	g.clip();
	g.translate(0, 54);
	const id = state.screen;
	drawRegion(g, id, 0, 72, 0);
	g.save();
	g.beginPath();
	g.rect(0, 72, 390, 620);
	g.clip();
	drawRegion(g, id, 72, 690, 72 - state.scroll);
	if (id === "offer" && state.rail < 77) {
		// Real adjacent scroll positions on the same page, 77 CSS pixels apart.
		const t = state.rail;
		g.save();
		g.beginPath();
		g.rect(12, 319 - state.scroll, 366, 150);
		g.clip();
		g.drawImage(
			grabs.rail,
			36,
			319 * 3,
			366 * 3,
			150 * 3,
			12 + t,
			319 - state.scroll,
			366,
			150,
		);
		if (t > 0)
			g.drawImage(
				grabs.offer,
				36,
				319 * 3,
				154 * 3,
				150 * 3,
				12 + t - 77,
				319 - state.scroll,
				154,
				150,
			);
		g.restore();
	}
	g.restore();
	g.fillStyle = linear(g, 0, 673, 0, 692, [
		[0, "rgba(243,243,243,0)"],
		[1, "#f3f3f3"],
	]);
	g.fillRect(0, 673, 390, 19);
	g.fillStyle = "#f3f3f3";
	g.fillRect(0, 690, 390, 79);
	g.save();
	rounded(g, 12, 696, 366, 60, 30);
	g.clip();
	drawRegion(g, id, 772, 60, 696);
	g.restore();
	g.translate(0, -54);
	status(g);
	g.restore();
}
function stage(n) {
	const in1 = ease(n, 74, 89),
		out1 = ease(n, 273, 288);
	const in2 = ease(n, 317, 332),
		out2 = ease(n, 420, 435);
	const sc = (1500 / 870) * (1 + 0.6 * (in1 - out1 + in2 - out2));
	const y =
		1050 -
		51 * (in1 - out1) -
		130 * (ease(n, 175, 193) - ease(n, 257, 272)) -
		348 * (in2 - out2);
	const scroll = 78 * (1 - ease(n, 68, 89)) + 84 * ease(n, 310, 332);
	const rail = 77 * ease(n, 90, 112);
	const screen = n < 175 ? "offer" : n < 257 ? "choose" : "free";
	return { sc, screen, scroll, rail, top: y - 422 * sc, left: 540 - 195 * sc };
}
function focus(n, s) {
	for (const [tap, x, y] of [
		[172, 115, 385],
		[254, 254, 444],
	]) {
		if (n < tap || n > tap + 6) continue;
		const t = ramp(n, tap, tap + 4.5),
			d = 120 - 40 * t;
		c.save();
		c.globalAlpha = 0.6 * (1 - ramp(n, tap + 2.5, tap + 6));
		shadow(c, 6, 0, 1, "rgba(40,13,5,.7)");
		rounded(
			c,
			s.left + x * s.sc - d / 2,
			s.top + (54 + y - s.scroll) * s.sc - d / 2,
			d,
			d,
			d / 2,
			null,
			"white",
			6.5,
		);
		c.restore();
	}
}
function hint(n, s, a, b, x, y, str, above = false) {
	if (n < a || n >= b) return;
	const t = ramp(n, a, a + 7.5),
		k = 0.92 + 0.08 * t;
	const tx = s.left + s.sc * x,
		ty = s.top + s.sc * (54 + y - s.scroll);
	c.save();
	type(c, 50, 700, -0.4);
	const width = Math.ceil(c.measureText(str).width) + 160,
		h = 124;
	const l = Math.max(54, Math.min(W - width - 54, tx - width / 2));
	const tip = Math.min(width - 64, Math.max(64, tx - l));
	const oy = above ? ty - 30 : ty + 30;
	const ox = l + tip;
	c.translate(ox, oy);
	c.scale(k, k);
	c.translate(-tip, above ? -h : 0);
	c.globalAlpha = Math.min(t, 1 - ramp(n, b - 6, b));
	c.save();
	shadow(c, 23, 0, 11, "#36112a46");
	const p = "rgba(28,28,30,.92)";
	rounded(c, 0, 0, width, h, 36, p);
	c.restore();
	c.beginPath();
	c.fillStyle = p;
	const side = above ? h : 0;
	c.moveTo(tip - 23, side);
	c.lineTo(tip, side + (above ? 22 : -22));
	c.lineTo(tip + 23, side);
	c.fill();
	rounded(c, 24, 22, 80, 80, 40, "#ff335f");
	c.beginPath();
	c.strokeStyle = "white";
	c.lineWidth = 7.8;
	c.lineCap = "round";
	c.lineJoin = "round";
	c.moveTo(46, 62);
	c.lineTo(59, 75);
	c.lineTo(83, 49);
	c.stroke();
	label(c, str, 125 + (width - 160) / 2, 80);
	c.restore();
}
function title(n) {
	const t = ramp(n, 27, 33);
	c.save();
	c.globalAlpha = ramp(n, 3.6, 12.6) * (1 - t);
	c.translate(0, -60 * t);
	type(c, 112, 700, -2.9);
	shadow(c, 24, 0, 6, "#201733d9");
	label(c, "Как продать", 540, 937, "#fff", 990);
	label(c, "ещё один товар?", 540, 1062, "#ffe27a", 1010);
	c.restore();
}
function closing(n) {
	const e = n - end;
	const d = 260 * (0.8 + 0.2 * ease(e, 0, 6));
	c.save();
	shadow(c, 46, 0, 17, "#8e113738");
	rounded(c, 540 - d / 2, 663 - d / 2, d, d, d / 2, "#ff2a40");
	c.restore();
	c.save();
	rounded(c, 540 - d / 2, 663 - d / 2, d, d, d / 2);
	c.clip();
	c.drawImage(grabs.logo, 540 - d * 0.55, 663 - d * 0.55, d * 1.1, d * 1.1);
	c.restore();
	if (e >= 6) {
		type(c, 137, 700, -3.0);
		label(c, "Korzina", 540, 970);
	}
	if (e >= 15) {
		type(c, 48, 600, 0);
		label(c, "Порог бесплатной доставки задаёте вы", 540, 1077, "white", 1000);
	}
	if (e >= 24) {
		c.save();
		shadow(c, 32, 0, 10, "#9b182640");
		rounded(c, 201, 1182, 678, 144, 72, "white");
		c.restore();
		type(c, 50, 700, -0.4);
		label(c, "Попробовать кабинет", 540, 1271, "#e51548", 600);
	}
}
const handset = createCanvas(W, H),
	g = handset.getContext("2d");
let last = "";
function draw(n) {
	c.save();
	c.imageSmoothingEnabled = true;
	c.imageSmoothingQuality = "high";
	const phase = 0.5 + 0.048 * Math.sin((n * Math.PI) / 180);
	c.fillStyle = linear(
		c,
		0,
		0,
		0,
		H,
		n >= end
			? [
					[0, "#ff004d"],
					[1, "#ff7a1a"],
				]
			: [
					[0, "#7fd6c2"],
					[phase, "#b9dc9e"],
					[1, "#f3e27a"],
				],
	);
	c.fillRect(0, 0, W, H);
	if (n >= end) {
		closing(n);
		c.restore();
		return;
	}
	const s = stage(n),
		k = JSON.stringify(s);
	if (last !== k) {
		g.clearRect(0, 0, W, H);
		g.save();
		g.imageSmoothingEnabled = true;
		g.imageSmoothingQuality = "high";
		g.translate(s.left, s.top);
		g.scale(s.sc, s.sc);
		device(g, n, s);
		g.restore();
		last = k;
	}
	const blur = 1 - ramp(n, 28.5, 36);
	c.save();
	if (blur > 0)
		c.filter =
			"blur(" + blur * 16 + "px) brightness(" + (1 - 0.45 * blur) + ")";
	c.save();
	shadow(c, 52, 0, 29, "rgba(41,34,60,0.33)");
	rounded(
		c,
		s.left - 12 * s.sc,
		s.top - 12 * s.sc,
		414 * s.sc,
		868 * s.sc,
		69 * s.sc,
		"#111113",
	);
	c.restore();
	c.drawImage(handset, 0, 0);
	c.restore();
	if (n < 34) title(n);
	focus(n, s);
	hint(n, s, 113, 166, 91, 474, "Без поиска в каталоге");
	hint(n, s, 339, 414, 321, 585, "Экономия 25 000 ₫", true);
	c.restore();
}
async function init() {
	grabs.logo = await loadImage("assets/logo.png");
	for (const id of ["offer", "choose", "rail", "free"]) {
		const bytes = readFileSync("assets/" + id + ".jpg");
		const meta = await sharp(bytes).metadata();
		if (meta.width !== 390 || meta.height !== 844)
			throw Error("Unexpected size " + id);
		const img = await sharp(bytes)
			.resize(1170, 2532, { kernel: "lanczos3" })
			.sharpen({ sigma: 1.28, m1: 0.45, m2: 1.4 })
			.png()
			.toBuffer();
		grabs[id] = await loadImage(img);
	}
}
async function render() {
	await init();
	const proof = process.argv.slice(2).map(Number);
	const selected = proof.length ? proof : Array.from({ length }, (_, i) => i);
	mkdirSync("frames", { recursive: true });
	for (let n of selected) {
		draw(n);
		if (proof.length) {
			writeFileSync("frames/p" + n + ".png", main.toBuffer("image/png"));
			continue;
		}
		if (n % 30 === 0) console.error("Frame", n);
		const rgba = main.data(),
			rgb = Buffer.allocUnsafe(W * H * 3);
		for (let i = 0, j = 0; i < rgba.length; i += 4) {
			rgb[j++] = rgba[i];
			rgb[j++] = rgba[i + 1];
			rgb[j++] = rgba[i + 2];
		}
		if (!process.stdout.write(rgb)) await once(process.stdout, "drain");
	}
}
if (require.main === module)
	render().catch((e) => {
		console.error(e);
		process.exitCode = 1;
	});
module.exports = { init, stage, draw, main };
