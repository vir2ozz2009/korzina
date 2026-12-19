// Asset integrity, camera bounds, both threshold calculations and synchronised touches.
const fs = require("node:fs"),
	assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { init, stage, draw, main, introText } = require("./render.cjs");
for (const line of fs
	.readFileSync("assets.sha256", "utf8")
	.trim()
	.split("\n")) {
	const [hash, name] = line.split("  ");
	assert.equal(
		createHash("sha256").update(fs.readFileSync(name)).digest("hex"),
		hash,
		name,
	);
}
const states = Array.from({ length: 810 }, (_, n) => stage(n));
assert(
	fs.readFileSync("music.py", "utf8").includes("TAPS, LOGO = (320, 620), 810"),
);
for (const [n, s] of states.entries()) {
	assert(s.sc >= 1500 / 870 - 1e-9 && s.sc <= 2400 / 870 + 1e-9);
	assert(Math.abs(s.left + 195 * s.sc - 540) < 1e-6);
	assert(s.fill >= 0 && s.fill <= 1 && s.board * s.result === 0);
	assert.equal(
		s.screen,
		n < 323
			? "delivery"
			: n < 504
				? "delivery-done"
				: n < 623
					? "discount"
					: "discount-done",
	);
	if (s.board === 1 && s.dt >= -38 && s.dt < 0)
		assert.equal(s.fill, s.part.base / s.part.goal);
	if (s.result) {
		assert.equal(s.fill, 1);
		assert(s.status);
	}
	if (n > 0 && s.part === states[n - 1].part)
		assert(s.fill >= states[n - 1].fill);
}
for (const [tap, base, cost, goal, amt] of [
	[320, 290, 160, 450, 450],
	[620, 590, 210, 800, 720],
]) {
	const s = states[tap],
		p = s.part;
	assert.deepEqual([p.tap, p.base, p.cost, p.goal], [tap, base, cost, goal]);
	assert.equal(base + cost, goal);
	assert.equal(p.id === "discount" ? goal - (goal * 10) / 100 : goal, amt);
	assert.equal(s.push, 86);
	const x = s.left + 205.6875 * s.px,
		y = s.top + 54 * s.sc + (p.y + s.push) * s.px;
	assert(x > 60 && x < 1020 && y > 60 && y < 1860);
	assert(!states[tap + 2].status && states[tap + 3].status);
	assert.equal(states[tap + 16].fill, 1);
	assert(states.filter((t) => t.part === p && t.result === 1).length >= 58);
	console.log(
		p.item,
		"plus at frame",
		tap,
		x.toFixed(1),
		y.toFixed(1),
		"new row at",
		tap + 3,
	);
}
(async () => {
	await init();
	assert(!/[0-9₽%]/.test(introText.join(" ")));
	assert.equal(
		introText.slice(2).join(" "),
		"Покупатель добавляет ещё один товар, чтобы получить бесплатную доставку или скидку от суммы заказа Условия задаёте вы",
	);
	let held = "";
	for (const n of [
		0, 18, 44, 74, 92, 129, 182, 194, 204, 262, 320, 323, 346, 437, 504, 570,
		620, 623, 650, 730, 793, 810, 816, 825, 834, 860, 899,
	]) {
		draw(n);
		if (n >= 834) {
			const hash = createHash("sha256").update(main.data()).digest("hex");
			if (held) assert.equal(hash, held);
			held = hash;
		}
	}
	console.log("Camera, totals, touch timing, artwork and static end card OK");
})().catch((e) => {
	console.error(e);
	process.exitCode = 1;
});
