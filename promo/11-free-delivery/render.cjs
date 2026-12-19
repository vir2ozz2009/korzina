/* Korzina #11. The four untouched 390×844 demo grabs are the single source of UI.
   Camera and overlays live in 1080×1920 coordinates. Local, offline Canvas 2D. */
const { createCanvas, loadImage, GlobalFonts } = require("@napi-rs/canvas");
const { readFileSync, writeFileSync, mkdirSync } = require("node:fs");
const { once } = require("node:events");
const sharp = require("sharp");
const W = 1080,
	H = 1920,
	length = 720,
	end = 630;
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
	const in1 = ease(n, 188, 205),
		out1 = ease(n, 521, 536);
	const in2 = ease(n, 547, 564),
		out2 = ease(n, 610, 625);
	const sc = (1500 / 870) * (1 + 0.6 * (in1 - out1 + in2 - out2));
	const y =
		1050 -
		51 * (in1 - out1) -
		130 * (ease(n, 356, 374) - ease(n, 437, 452)) -
		348 * (in2 - out2);
	const scroll = 78 * (1 - ease(n, 180, 205)) + 84 * ease(n, 538, 564);
	const rail = 77 * ease(n, 285, 304);
	const screen = n < 356 ? "offer" : n < 437 ? "choose" : "free";
	return { sc, screen, scroll, rail, top: y - 422 * sc, left: 540 - 195 * sc };
}
function focus(n, s) {
	for (const [tap, x, y] of [
		[353, 115, 385],
		[434, 254, 444],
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
const ink="#19262a",red="#f53156",mint="#29dcb1";
function line(color,w,...pts){
 c.strokeStyle=color;
	c.lineWidth=w;
	c.lineCap="round";
	c.lineJoin="round";
	c.beginPath();
	c.moveTo(...pts[0]);
	for(const p of pts.slice(1))c.lineTo(...p);
	c.stroke();
}
function disk(x,y,r,fill,edge,thickness=2){rounded(c,x-r,y-r,2*r,2*r,r,fill,edge,thickness)}
function cartMark(n){
 c.save();
 const k=0.86+0.14*ease(n,-1,12);
 c.translate(530,427);
	c.scale(k,k);
	c.rotate(-.10+0.046*ease(n,0,32));
 c.save();
 shadow(c,46,0,22,"#3e41453b");
 rounded(c,-126,-126,252,252,70,linear(c,-90,-120,114,125,[[0,"#ff634f"],[1,"#fb165d"]]));
 c.restore();
 line("#fff",14,[-79,-23],[79,-23]);
 line("#fff",14,[-67,-20],[-50,53],[48,53],[67,-20]);
 for(const dir of [-1,1]){
 line("#fff",14,[dir*49,-24],[dir*20,-67]);
 line("#fff",12,[dir*17,1],[dir*15,28]);
 }
 c.save();
	shadow(c,18,0,7,"#6a182f4a");
	disk(100,-97,54,"white");
	c.restore();
 line(red,13,[76,-97],[124,-97]);
	line(red,13,[100,-121],[100,-73]);
 c.restore();
}
function perk(n,start,delivery,y,text){
 if(n<start)return;
 const t=1-(1-ramp(n,start,start+12))**3;
 c.save();
	c.translate(540,y+65*(1-t));
	c.globalAlpha*=t;
 const z=.94+.06*t;
	c.scale(z,z);
 c.save();
	shadow(c,36,0,14,"#254b4730");
	rounded(c,-446,-82,892,164,53,"#ffffff");
	c.restore();
 c.save();
	c.translate(-355,0);
 const accent=delivery?"#ef2b52":"#00866b";
 disk(0,0,56,delivery?"#ffeaed":"#daf8ef");
 if(delivery){
 rounded(c,-33,-21,40,35,5,null,accent,5.4);
 line(accent,5.4,[8,-13],[20,-13],[32,0],[32,14],[8,14]);
 for(const x of [-19,20])disk(x,16,7,"#ffeaed",accent,5);
 } else {
 line(accent,6.4,[-19,21],[19,-21]);
 for(const dir of [-1,1])disk(dir*16,dir*15,8,null,accent,5.4);
 }
 c.restore();
 type(c,55,700,-1.65);
 c.textAlign="left";
	label(c,text,-264,19,ink,685);
 c.restore();
}
function title(n){
 const t=ease(n,137,154);
 c.save();
	c.globalAlpha=1-t;
	c.translate(0,-174*t);
 cartMark(n);
 c.save();
 c.translate(0,25*(1-ease(n,0,10)));
 type(c,122,800,-5.1);
 label(c,"Допродажи",540,727,ink,988);
 label(c,"в корзине",540,849,ink,988);
 c.restore();
 c.save();
	const a=ramp(n,19,28);
	c.globalAlpha*=a;
 type(c,56,600,-1.5);
	label(c,"Предложите покупателю",540,1000+20*(1-a),ink,950);
	c.restore();
 perk(n,30,true,1148,"Бесплатную доставку");
 c.save();
	c.globalAlpha*=ramp(n,54,61);
 type(c,46,600,-1);
	label(c,"или",540,1301,ink);
	c.restore();
 perk(n,60,false,1426,"Скидку от суммы заказа");
 c.restore();
}
// A standalone editorial close-up of the real goal and meter, never part of the UI.
function meter(n,s,done){
 const t=done?ease(n,447,458)-ease(n,511,523):ease(n,202,213)-ease(n,277,290);
 if(t<=0)return;
 const f=done?ease(n,455,475):0;
 const portion=done?0.55+0.45*f:0.55*ease(n,209,230);
 const success=done&&n>=474;
 const amount=55000+Math.round(45*f)*1000;
 const fmt=v=>Math.floor(v/1000)+" 000 ₫";
 const accent=success?mint:"#ff5574";
 const center=s.top+(54+(done?528:313)-s.scroll)*s.sc;
 c.save();
 c.globalAlpha=t;
 c.fillStyle="rgba(11,22,32,0.25)";
	c.fillRect(0,0,W,done?H:center-92);
 if(!done){
    c.fillRect(0,center+20,W,H-center-20);
    const h=23+6*Math.sin((n-208)*Math.PI/24);
    disk(s.left+s.sc*213,center,h,"#ff395333",red,5)
 }
 c.translate(540,center+(done?0:296)*(.46+.54*t));
 c.scale(.96+.04*t,.46+.54*t);
 c.save();
	shadow(c,46,0,18,"#0a102240");
	rounded(c,-478,-226,956,452,58,"#1c1c20");
	c.restore();
 if(!done){
    c.fillStyle="#1c1c20";
    c.beginPath();
    const x=s.left+s.sc*213-540;
    c.moveTo(x-30,-225);
	c.lineTo(x,-257);
	c.lineTo(x+30,-225);
	c.fill();
 }
 type(c,84,700,-2.9);
 label(c,done?fmt(amount):"Ещё 45 000 ₫",0,-103,"#fff",875);
 type(c,52,600,-1.25);
 label(c,done?(success?"Доставка бесплатна":"в корзине"):"до бесплатной доставки",0,-26,success?mint:"#ffffff",880);
 const l=-392,w=784,p=portion*w;
 rounded(c,l,32,w,28,14,"#ffffff34");
 if(p>0) rounded(c,l,32,p,28,14,accent);
 disk(l+p,46,34,success?"#29dcb13c":"#ff557438");
 disk(l+p,46,21,accent,"white",6);
 type(c,47,600,-1.2);
 label(c,done?"Томаты на 45 000 ₫":"55 000 ₫ из 100 000 ₫",0,158,"#e7e7ea",880);
 c.restore();
}
function markPlus(n,s,a,tap,x,y){
 if(n<a||n>tap+2)return;
 const amp=ramp(n,a,a+6)*(1-ramp(n,tap-1,tap+2));
 const r=58+6*Math.sin((n-a)*Math.PI/15);
 c.save();
	c.globalAlpha=amp;
 c.translate(s.left+x*s.sc,s.top+(54+y-s.scroll)*s.sc);
 disk(0,0,r,null,"#ffffffd9",13);
	disk(0,0,r,null,red,8);
 c.restore();
}
function row(n,s){
 const a=ramp(n,559,567)*(1-ramp(n,607,613));
 if(!a)return;
 c.save();
	c.globalAlpha=a;
	c.translate(540,s.top+(54+645-s.scroll)*s.sc);
 rounded(c,-493,-43,986,86,25,"#00b78118","#00996f",5.5);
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
		label(c, "Порог акции задаёте вы", 540, 1077, "white", 1000);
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
	if(n<154) title(n);
	if(n<=144){c.restore();return;}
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
	const arrival=ease(n,144,161);
	c.save();
	c.translate(0,(1-arrival)*340);
	c.globalAlpha=arrival;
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
	meter(n,s,false);
	meter(n,s,true);
	markPlus(n,s,305,353,115,385);
	markPlus(n,s,385,434,254,444);
	row(n,s);
	focus(n,s);
	hint(n,s,298,353,111,472,"Добавить прямо здесь");
	hint(n,s,556,612,321,585,"Экономия 25 000 ₫",true);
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
