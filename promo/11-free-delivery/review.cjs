const fs = require("node:fs"),
	assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { stage } = require("./render.cjs");
for (const line of fs
	.readFileSync("assets.sha256", "utf8")
	.trim()
	.split("\n")) {
	const [expected, name] = line.split("  ");
	assert.equal(
		createHash("sha256").update(fs.readFileSync(name)).digest("hex"),
		expected,
		name,
	);
}
const states = Array.from({ length: 450 }, (_, n) => stage(n));
for (const [n, s] of states.entries()) {
	assert(s.sc >= 1500 / 870 - 1e-9 && s.sc <= 2400 / 870 + 1e-9);
	assert(s.scroll >= 0 && s.scroll <= 84 && s.rail >= 0 && s.rail <= 77);
	assert(Math.abs(s.left + 195 * s.sc - 540) < 1e-6);
	assert.equal(s.screen, n < 175 ? "offer" : n < 257 ? "choose" : "free");
}
for (const [n, x, y] of [
	[172, 115, 385],
	[254, 254, 444],
]) {
	const { left, top, sc, scroll, screen, rail } = states[n];
	assert(scroll === 0 && rail === 77);
	assert(states[n + 2].screen === screen && states[n + 3].screen !== screen);
	assert.deepEqual(states[n + 2], states[n]);
	const px = left + sc * x,
		py = top + sc * (y + 54);
	assert(px > 60 && px < 1020 && py > 60 && py < 1860);
	console.log("Tap", n, "at", px.toFixed(1), py.toFixed(1), "reaction", n + 3);
}
assert.equal(states[0].sc * 870, 1500);
assert.equal(states[449].sc * 870, 1500);
assert.equal(540 - 450, 3 * 30);
console.log("Sources and camera OK");
