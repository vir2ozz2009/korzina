/* Korzina 11 · два примера. Кадры корзины при 414 × 815, DPR 3. */
const { createCanvas, loadImage, GlobalFonts } = require("@napi-rs/canvas");
const { writeFileSync, mkdirSync } = require("node:fs");
const { once } = require("node:events");

const W = 1080,
	H = 1920,
	length = 900,
	end = 810;
for (const [subset, name] of [
	["latin", "IntLatin"],
	["cyrillic", "IntCy"],
	["latin-ext", "IntExt"],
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
	g.font = weight + " " + size + "px IntLatin,IntCy,IntExt";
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
const rose = "#ff335f",
	ink = "#1c1c21",
	pine = "#087442";
const kx = 390 / 414;
const scenarios = [
	{
		id: "delivery",
		start: 204,
		tap: 320,
		stop: 504,
		base: 290,
		goal: 450,
		y: 385,
		bar: 311,
		offer: "Бесплатная доставка от 450 ₽",
		reward: "Бесплатная доставка",
		gain: "Доставка за 0 ₽",
		item: "Круассан",
		cost: 160,
	},
	{
		id: "discount",
		start: 504,
		tap: 620,
		stop: 810,
		base: 590,
		goal: 800,
		y: 394,
		bar: 320,
		offer: "Скидка 10% от 800 ₽",
		reward: "Скидка 80 ₽",
		gain: "Скидка 80 ₽",
		item: "Творог 5%",
		cost: 210,
	},
];
function band(x, a, b, len = 8) {
	return Math.min(ramp(x, a, a + len), 1 - ramp(x, b - len, b));
}
function stage(n) {
	const part = scenarios[+(n >= 504)],
		local = n - part.start,
		dt = n - part.tap;
	const zoom = ease(local, 17, 32) - ease(local, 268, 283);
	const slide =
		local >= 0 && local < 300
			? part === scenarios[0]
				? -1980 * ease(local, 288, 300)
				: 1980 * (1 - ease(local, 0, 12))
			: 0;
	const pan = ease(dt, 53, 73) - ease(local, 268, 283);
	const sc = (1500 / 870) * (1 + 0.54 * zoom),
		px = kx * sc;
	const top = 1050 - 422 * sc - 15 * zoom - 331 * pan + slide;
	const left = 540 - 195 * sc;
	const status = dt >= 3;
	const screen = part.id + (status ? "-done" : "");
	const fill =
		(part.base / part.goal) * ease(local, 45, 61) +
		(1 - part.base / part.goal) * ease(dt, 3, 16);
	return {
		local,
		part,
		screen,
		dt,
		status,
		sc,
		px,
		top,
		left,
		fill,
		slide,
		zoom,
		pan,
		board: band(local, 41, 169, 8),
		push: 86 * ease(local, 36, 46) * (1 - ease(dt, 1, 5)),
		result: band(dt, 78, 152, 8),
	};
}
function device(g, s) {
	body(g);
	g.save();
	rounded(g, 0, 0, 390, 844, 58);
	g.clip();
	g.drawImage(grabs[s.screen], 0, 54, 390, 815 * kx);
	if (!s.status && s.push > 0) {
		const start = s.part.bar + 6,
			h = 815 - start - s.push;
		g.save();
		g.translate(0, 54);
		g.scale(kx, kx);
		g.fillStyle = "#f3f3f3";
		g.fillRect(0, start, 414, 815 - start);
		g.drawImage(
			grabs[s.screen],
			0,
			start * 3,
			1242,
			h * 3,
			0,
			start + s.push,
			414,
			h,
		);
		if (s.push > 2) {
			g.globalAlpha = s.push / 86;
			g.fillRect(0, start - 40, 414, 42);
		}
		g.restore();
	}
	status(g);
	g.restore();
}
function icon(g, kind, x, y, r, bg = rose, fg = "white") {
	g.save();
	g.translate(x, y);
	g.scale(r / 48, r / 48);
	rounded(g, -48, -48, 96, 96, 48, bg);
	g.strokeStyle = fg;
	g.lineWidth = 4.7;
	g.lineJoin = "round";
	g.lineCap = "round";
	const line = (...pts) => {
		g.beginPath();
		for (let i = 0; i < pts.length; i += 2) {
			if (i) g.lineTo(pts[i], pts[i + 1]);
			else g.moveTo(pts[i], pts[i + 1]);
		}
		g.stroke();
	};
	const circ = (x, y, rad) => {
		g.beginPath();
		g.arc(x, y, rad, 0, 2 * Math.PI);
		g.stroke();
	};
	if (kind === "delivery") {
		line(-22, 11, -27, 11, -27, -17, 6, -17, 6, 11, -10, 11);
		line(6, -9, 17, -9, 27, 1, 27, 11, 23, 11);
		line(6, 11, 11, 11);
		circ(-16, 12, 6);
		circ(17, 12, 6);
	} else if (kind === "discount") {
		line(-16, 16, 16, -16);
		circ(-12, -13, 6);
		circ(12, 13, 6);
	}
	g.restore();
}
// The pastry comes from the same product photo as the basket demonstration.
function pastry(g, x, y, scale, angle) {
	g.save();
	g.translate(x, y);
	g.rotate(angle);
	g.scale(scale, scale);
	g.translate(-222, -216);
	g.beginPath();
	g.moveTo(53, 273);
	g.bezierCurveTo(55, 261, 64, 257, 66, 251);
	g.bezierCurveTo(71, 230, 89, 211, 104, 201);
	g.bezierCurveTo(113, 178, 133, 163, 151, 155);
	g.bezierCurveTo(162, 130, 173, 119, 191, 114);
	g.bezierCurveTo(208, 108, 223, 104, 236, 110);
	g.lineTo(252, 124);
	g.bezierCurveTo(273, 128, 281, 133, 285, 139);
	g.bezierCurveTo(308, 136, 324, 141, 332, 150);
	g.bezierCurveTo(353, 157, 357, 163, 361, 171);
	g.bezierCurveTo(381, 177, 393, 202, 395, 222);
	g.quadraticCurveTo(393, 235, 375, 238);
	g.lineTo(343, 243);
	g.quadraticCurveTo(333, 251, 316, 260);
	g.quadraticCurveTo(296, 272, 276, 282);
	g.bezierCurveTo(245, 302, 226, 312, 198, 305);
	g.quadraticCurveTo(173, 302, 158, 308);
	g.lineTo(124, 312);
	g.quadraticCurveTo(81, 337, 64, 315);
	g.quadraticCurveTo(49, 299, 53, 273);
	g.closePath();
	g.clip();
	g.drawImage(grabs.croissant, 0, 0, 440, 440);
	g.restore();
}
function basket(n) {
	const drop = ramp(n, 17, 44),
		impact = n - 44;
	const settle =
		impact > 0 ? Math.exp(-impact / 6) * Math.sin(impact * 0.53) : 0;
	const front = linear(c, -128, -20, 110, 125, [
		[0, "#ff5574"],
		[0.46, "#ff2d58"],
		[1, "#e61347"],
	]);
	const pos = drop * drop;
	c.save();
	c.translate(540, 376 + 12 * settle);
	c.save();
	shadow(c, 27, 0, 15, "#0045293a");
	rounded(c, -142, -32, 284, 55, 27, "#bc1b46");
	c.restore();
	c.save();
	c.strokeStyle = "#92223f";
	c.lineCap = "round";
	c.lineWidth = 15;
	c.beginPath();
	c.moveTo(-98, -7);
	c.lineTo(-56, -72);
	c.quadraticCurveTo(-48, -85, -35, -85);
	c.lineTo(35, -85);
	c.quadraticCurveTo(48, -85, 56, -72);
	c.lineTo(98, -7);
	c.stroke();
	c.restore();
	const enter = ease(n, 8, 22);
	if (enter > 0) {
		c.save();
		c.globalAlpha *= enter;
		pastry(
			c,
			-77 + 77 * drop,
			-205 + 151 * pos - 13 * settle,
			0.61 + 0.12 * (1 - drop),
			-0.14 + 0.31 * drop,
		);
		c.restore();
	}
	c.save();
	shadow(c, 24, 0, 17, "#0a462438");
	c.beginPath();
	c.moveTo(-136, -2);
	c.lineTo(-113, 84);
	c.quadraticCurveTo(-108, 107, -84, 107);
	c.lineTo(82, 107);
	c.quadraticCurveTo(109, 107, 113, 84);
	c.lineTo(136, -2);
	c.closePath();
	c.fillStyle = front;
	c.fill();
	c.restore();
	rounded(
		c,
		-151,
		-24,
		302,
		37,
		18.5,
		linear(c, 0, -24, 0, 13, [
			[0, "#ff7185"],
			[0.21, "#ff556b"],
			[1, "#ec1745"],
		]),
	);
	for (const j of [-2, -1, 0, 1, 2]) {
		c.save();
		c.translate(j * 37, 56);
		c.rotate(0.069 * -j);
		rounded(c, -9, -26, 18, 52, 9, "#b1183b");
		rounded(c, -8, -22, 16, 47, 8, "#ffb1af");
		c.restore();
	}
	const good = ease(n, 44, 53);
	if (good) {
		c.save();
		c.translate(124, 76);
		c.scale(good, good);
		rounded(c, -46, -46, 92, 92, 46, "#fff");
		rounded(c, -39, -39, 78, 78, 39, "#08774f");
		c.strokeStyle = "white";
		c.lineWidth = 8;
		c.lineJoin = "round";
		c.lineCap = "round";
		c.beginPath();
		c.moveTo(-17, 0);
		c.lineTo(-5, 12);
		c.lineTo(18, -11);
		c.stroke();
		c.restore();
	}
	c.restore();
}
const introText = [
	"Допродажи",
	"в корзине",
	"Покупатель добавляет ещё один товар, чтобы получить",
	"бесплатную доставку",
	"или",
	"скидку от суммы заказа",
	"Условия задаёте вы",
];
function title(n) {
	const exit = ease(n, 188, 201);
	const charcoal = "#122e2b";
	c.save();
	c.globalAlpha = 1 - exit;
	c.translate(0, -123 * exit);
	function reveal(from, duration, fn) {
		if (n < from) return;
		const t = ramp(n, from, from + duration);
		c.save();
		c.globalAlpha *= t;
		c.translate(0, 23 * (1 - ease(n, from, from + duration)));
		fn();
		c.restore();
	}
	reveal(0, 8, () => basket(n));
	reveal(0, 8, () => {
		type(c, 108, 800, -2.8);
		label(c, introText[0], 540, 625, charcoal, 962);
		label(c, introText[1], 540, 733, charcoal, 962);
	});
	reveal(17, 10, () => {
		type(c, 52, 600, -0.8);
		label(c, introText[2].split(" ещё ")[0], 540, 842, charcoal, 961);
		label(c, "ещё " + introText[2].split(" ещё ")[1], 540, 909, charcoal, 976);
	});
	const choice = (idx, y) => {
		c.save();
		shadow(c, 24, 0, 10, "#164c3326");
		rounded(c, 84, y - 74, 912, 148, 47, "#ffffff");
		c.restore();
		icon(c, idx === 3 ? "delivery" : "discount", 172, y, 49);
		type(c, 53, 700, -0.9);
		label(c, introText[idx], 597, y + 18, ink, 728);
	};
	reveal(55, 10, () => choice(3, 1058));
	reveal(72, 8, () => {
		type(c, 42, 600, -0.6);
		label(c, introText[4], 540, 1190, "#38523a");
	});
	reveal(76, 10, () => choice(5, 1297));
	reveal(113, 12, () => {
		type(c, 61, 800, -1.6);
		label(c, introText[6], 540, 1532, charcoal, 950);
	});
	c.restore();
}
function card(x, y, w, h, r, color) {
	c.save();
	shadow(c, 32, 0, 14, "rgba(10,20,35,.20)");
	rounded(c, x, y, w, h, r, color);
	c.restore();
}
function spot(s, regions, alpha) {
	if (alpha < 0.001) return;
	c.save();
	c.translate(s.left, s.top);
	c.scale(s.sc, s.sc);
	rounded(c, 0, 0, 390, 844, 58);
	c.clip();
	c.translate(0, 54);
	c.scale(kx, kx);
	c.beginPath();
	c.rect(-20, -100, 454, 1000);
	for (const [x, y, w, h, r] of regions) c.roundRect(x, y, w, h, r);
	c.fillStyle = "rgba(20,23,31," + alpha + ")";
	c.fill("evenodd");
	c.restore();
}
function topup(s) {
	const { dt, local, part: p, px, left, top, sc, fill, board } = s;
	const yy = (y) => top + sc * 54 + y * px;
	if (board > 0) {
		const toRow = ease(dt, 0, 9);
		const y = yy(mix(p.bar + 90, 516, toRow)) - 2;
		c.save();
		c.globalAlpha = board;
		c.translate(540, y);
		c.scale(0.94 + 0.06 * board, 0.94 + 0.06 * board);
		card(-486, -276, 972, 275, 48, "white");
		const settled = ramp(dt, 4, 9);
		type(c, 48, 700, -0.75);
		label(c, p.offer, 0, -205, ink, 896);
		if (settled < 1) {
			c.save();
			c.globalAlpha *= clamp(1 - 2 * settled);
			c.translate(0, -16 * settled);
			type(c, 78, 800, -1.7);
			label(c, "Ещё " + (p.goal - p.base) + " ₽", 0, -105, "#e81748", 886);
			c.restore();
		}
		if (settled > 0) {
			c.save();
			c.globalAlpha *= clamp(2 * settled - 1);
			c.translate(0, 14 * (1 - settled));
			type(c, 68, 800, -1.6);
			label(c, p.goal + " ₽ из " + p.goal + " ₽", 0, -105, pine, 886);
			c.restore();
		}
		rounded(c, -430, -62, 860, 25, 12.5, "#e7e8ec");
		if (fill > 0.002)
			rounded(
				c,
				-430,
				-62,
				860 * fill,
				25,
				12.5,
				fill > 0.999 ? "#0a9b5c" : rose,
			);
		c.restore();
	}
	const on = Math.min(ramp(dt, -42, -33), 1 - ramp(dt, 1, 3));
	const x = left + 205.6875 * px,
		y = yy(p.y + 86);
	if (on > 0) {
		c.save();
		c.globalAlpha = on;
		const k = ease(dt, -37, -25);
		const r = 40 + 6 * k + 3 * Math.sin((dt + 25) * 0.22) - 6 * ramp(dt, 0, 3);
		shadow(c, 18, 0, 6, "#aa0c3f45");
		rounded(c, x - r, y - r, r * 2, r * 2, r, rose);
		c.shadowColor = "transparent";
		c.strokeStyle = "#fff";
		c.lineWidth = 7;
		c.lineCap = "round";
		c.beginPath();
		c.moveTo(x - 18, y);
		c.lineTo(x + 18, y);
		c.moveTo(x, y - 18);
		c.lineTo(x, y + 18);
		c.stroke();
		c.restore();
	}
	if (dt >= 0 && dt <= 6) {
		const r = 60 - 20 * ramp(dt, 0, 4.5);
		c.save();
		c.globalAlpha = 0.84 * (1 - ramp(dt, 2, 4));
		shadow(c, 8, 0, 2, "#3a2026ac");
		rounded(c, x - r, y - r, r * 2, r * 2, r, null, "#fff", 7);
		c.restore();
	}
}
function effect(s) {
	const { left, px, sc, top, dt, part: p, result: t } = s;
	const xx = (x) => left + x * px,
		yy = (y) => top + sc * 54 + y * px;
	const ring = (y, h, alpha, fill, edge, width) => {
		if (!alpha) return;
		c.save();
		c.globalAlpha = alpha;
		rounded(c, xx(19), yy(y), px * 376, h * px, 24, fill, edge, width);
		c.restore();
	};
	if (dt < 3) {
		if (p.id === "delivery") {
			ring(619, 32, band(s.local, 1, 41, 7), "#fa963519", "#ee8c34", 4);
		}
		spot(
			s,
			[
				[10, p.bar + 4 + s.push, 394, 153, 15],
				[12, p.bar - 155, 390, 118, 21],
			],
			0.31 * s.board,
		);
	} else {
		const a = band(dt, 4, 61, 8);
		spot(s, [[14, 290, 386, 112, 18]], 0.27 * a);
		ring(294, 103, a, "#1ad67c09", "#0aa361", 5);
		const b = band(dt, 61, 154, 9);
		spot(
			s,
			[
				[11, 517, 392, p.id === "delivery" ? 130 : 160, 23],
				[11, 164, 392, 243, 23],
			],
			0.23 * b,
		);
		ring(557, 32, b, "#19c96e20", "#0d9c59", 4);
	}
	if (s.board) topup(s);
	if (t > 0) {
		const y = yy(461);
		c.save();
		c.globalAlpha = t;
		c.translate(540, y);
		const k = 0.92 + 0.08 * t;
		c.scale(k, k);
		card(-474, -126, 948, 252, 41, "rgba(26,26,31,.976)");
		c.fillStyle = "#1b1b20";
		c.beginPath();
		c.moveTo(286, 125);
		c.lineTo(310, 148);
		c.lineTo(334, 125);
		c.fill();
		const img = grabs[p.id + "-done"];
		c.save();
		rounded(c, -438, -102, 86, 86, 24);
		c.clip();
		c.drawImage(img, 28 * 3, 304 * 3, 240, 240, -438, -102, 86, 86);
		c.restore();
		type(c, 50, 800, -0.6);
		c.textAlign = "left";
		label(c, "Вам — допродажа", -320, -43, "#ffe27a", 752);
		rounded(c, -432, -1, 858, 2, 1, "#ffffff33");
		icon(c, p.id, -395, 61, 43, "#138358");
		type(c, 48, 700, -0.6);
		c.textAlign = "left";
		label(
			c,
			"Клиенту — " + p.gain[0].toLowerCase() + p.gain.slice(1),
			-320,
			76,
			"#ffffff",
			760,
		);
		c.restore();
	}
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
		type(c, 54, 600, -0.8);
		label(c, "Покупателю — выгода.", 540, 1061);
		type(c, 58, 700, -1);
		label(c, "Вам — допродажа.", 540, 1136, "#ffe27a");
	}
	if (e >= 24) {
		c.save();
		shadow(c, 32, 0, 10, "#9b182640");
		rounded(c, 201, 1230, 678, 144, 72, "white");
		c.restore();
		type(c, 50, 700, -0.4);
		label(c, "Попробовать кабинет", 540, 1319, "#e51548", 600);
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
	if (n < 204) title(n);
	if (n < 192) {
		c.restore();
		return;
	}
	const s = stage(n),
		key = [s.left, s.top, s.sc, s.screen, s.push].join("/");
	if (last !== key) {
		g.clearRect(0, 0, W, H);
		g.save();
		g.imageSmoothingEnabled = true;
		g.imageSmoothingQuality = "high";
		g.translate(s.left, s.top);
		g.scale(s.sc, s.sc);
		device(g, s);
		g.restore();
		last = key;
	}
	const reveal = ease(n, 192, 204);
	c.save();
	c.translate(0, 1720 * (1 - reveal));
	c.save();
	shadow(c, 52, 0, 29, "rgba(41,34,60,.33)");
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

	effect(s);
	c.restore();
}
async function init() {
	grabs.croissant = await loadImage("assets/croissant.jpg");
	for (const id of [
		"logo",
		"delivery",
		"delivery-done",
		"discount",
		"discount-done",
	]) {
		const im = await loadImage("assets/" + id + ".png");
		if (id !== "logo" && (im.width !== 1242 || im.height !== 2445))
			throw Error("Capture dimensions: " + id);
		grabs[id] = im;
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
module.exports = { init, stage, draw, main, introText };
