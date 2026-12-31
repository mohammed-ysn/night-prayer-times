/** Where the skyline and the moon go, so that neither runs into the text above them. */

// The skyline is drawn in a 400×360 box with the waterline at y=200.
export const VB_W = 400;
export const VB_H = 360;
export const BASE = 200;
// Drawn 1.5× wider than the column and cropped, so the mosque stays large on a phone.
const SCENE = 1.5;
const COL_MAX = 480;

export const MOON_R = 34;
/** How far down the sky the moon peaks, when nothing is in its way. */
const MOON_APEX = 0.33;
/** Room to leave between the text and a spire. The moon needs none: digits leave their own. */
const GAP = 6;
/** Past this the scene would be too small to be worth it, as on a phone held sideways. */
const MIN_SHRINK = 0.7;

/** The parts tall enough to reach the text, as [left, right, top] in the drawing's units. */
const SPIRES = [
	[125, 139, 82], // minarets
	[261, 275, 82],
	[197.4, 202.6, 110] // dome finial
] as const;

/** A line of text, in the sky's own pixels. */
export interface Box {
	left: number;
	right: number;
	bottom: number;
}

export interface SkyFit {
	/** Pixels per unit of the drawing. */
	scale: number;
	/** The waterline. */
	yHor: number;
	/** Height of the moon's centre at the middle of the night. */
	apex: number;
}

/** The moon's centre, `f` of the way through the night. */
export function moonAt(width: number, { yHor, apex }: SkyFit, f: number) {
	const colW = Math.min(width, COL_MAX);
	return {
		x: colW * 0.12 + colW * 0.76 * f + (width - colW) / 2,
		y: yHor + 26 - (yHor + 26 - apex) * Math.sin(Math.PI * f)
	};
}

function spiresClear(width: number, height: number, scale: number, text: Box[]) {
	return SPIRES.every(([l, r, top]) => {
		const left = width / 2 + (l - VB_W / 2) * scale;
		const right = width / 2 + (r - VB_W / 2) * scale;
		const tip = height - (VB_H - top) * scale;
		return text.every((b) => right < b.left || left > b.right || tip >= b.bottom + GAP);
	});
}

/** Lowers the moon's arc until it passes under the text. Null if no arc does. */
function lowerArc(width: number, fit: SkyFit, text: Box[]): SkyFit | null {
	const start = fit.yHor + 26;
	let { apex } = fit;
	for (let i = 1; i < 200; i++) {
		const { x } = moonAt(width, fit, i / 200);
		for (const b of text) {
			const dx = x - Math.max(b.left, Math.min(x, b.right));
			if (Math.abs(dx) >= MOON_R) continue;
			const highest = b.bottom + Math.sqrt(MOON_R * MOON_R - dx * dx);
			if (highest >= start) return null;
			apex = Math.max(apex, start - (start - highest) / Math.sin((Math.PI * i) / 200));
		}
	}
	// A lowered moon still has to clear the water.
	if (apex > fit.apex && apex > fit.yHor - MOON_R) return null;
	return { ...fit, apex };
}

/**
 * The largest scene, and highest moon, that stay clear of the text. Where there's already room,
 * or no reasonable size would do, that's the full-size scene.
 */
export function fitSky(width: number, height: number, text: Box[]): SkyFit {
	const full = (Math.min(width, COL_MAX) * SCENE) / VB_W;
	const at = (scale: number): SkyFit => ({
		scale,
		yHor: height - (VB_H - BASE) * scale,
		apex: height * MOON_APEX
	});

	for (let percent = 100; percent >= MIN_SHRINK * 100; percent--) {
		const scale = (full * percent) / 100;
		if (!spiresClear(width, height, scale, text)) continue;
		const fit = lowerArc(width, at(scale), text);
		if (fit) return fit;
	}
	return at(full);
}
