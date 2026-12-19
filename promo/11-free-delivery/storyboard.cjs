/* Read one losslessly decoded frame per second, selected from the completed video. */
const { createCanvas, loadImage, GlobalFonts } = require("@napi-rs/canvas");
const { readFileSync, writeFileSync } = require("node:fs");
const ticks = [19,49,83,105,133,171,199,235,255,274,321,352,383,409,433,478,501,532,568,582,606,639,670,709];
if (ticks.some((t, i) => Math.floor(t / 30) !== i))
	throw Error("Expected one picture per second");
if (process.argv.includes("--filter")) {
	process.stdout.write(
		"select='" + ticks.map((n) => "eq(n," + n + ")").join("+") + "'",
	);
} else {
	GlobalFonts.registerFromPath(
		require.resolve(
			"@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
		),
		"Inter",
	);
	(async () => {
		const sheet = createCanvas(6 * 452 + 20, 4 * 844 + 18),
			c = sheet.getContext("2d");
		c.fillStyle = "#17161b";
		c.fillRect(0, 0, sheet.width, sheet.height);
		c.fillStyle = "#fff";
		c.font = "600 26px Inter";
		c.imageSmoothingQuality = "high";
		for (const [i, t] of ticks.entries()) {
			const a = await loadImage(
				readFileSync("frames/s" + String(i + 1).padStart(2, "0") + ".png"),
			);
			const x = 20 + (i % 6) * 452,
				y = 10 + Math.floor(i / 6) * 844;
			c.fillText("00:" + (t / 30).toFixed(2).padStart(5, "0"), x + 3, y + 37);
			c.drawImage(a, x, y + 54, 432, 768);
		}
		writeFileSync("out/Korzina-11-v2-Storyboard.png", sheet.toBuffer("image/png"));
	})().catch((e) => {
		console.error(e);
		process.exitCode = 1;
	});
}
