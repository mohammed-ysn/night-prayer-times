import type { CSSProperties, ReactNode } from 'react';
import { WindowsPopover } from '@/components/windows-popover';
import { MarkPopover } from '@/components/mark-popover';
import { MARK_HELP } from '@/lib/help';
import { moonPhase } from '@/lib/moon';
import type { Night } from '@/lib/night';
import { formatCountdown } from '@/lib/time';
import { SkyCanvas } from './sky-canvas';
import './skyline.css';

interface SkylineProps {
	/** Tonight, or null while there are no times to show. */
	night: Night | null;
	now: Date;
	/** London's times are on their way: show the shape of what's coming. */
	loading?: boolean;
	/** Shown in place of the countdown when there is no night yet. */
	status?: string;
	/** Rendered at the top of the sky (date, source switch). */
	header?: ReactNode;
}

/** A placeholder for a line of text, keeping that line's height. */
function Bone({ width }: { width: string }) {
	return <span className="sk-bone" style={{ width }} />;
}

/** The timeline before its times are known. Isha's start is left out: it moves from night to night. */
function TimelineSkeleton() {
	return (
		<div className="sk-track" aria-hidden="true">
			<div className="sk-band">
				<span className="sk-permissible" style={{ left: 0, right: 0 }} />
			</div>
			<ol className="sk-lamps sk-waiting">
				{[0, 1 / 2, 2 / 3, 1].map((pos, i, all) => (
					<li
						key={pos}
						data-edge={i === 0 ? 'start' : i === all.length - 1 ? 'end' : undefined}
						style={{ left: `${pos * 100}%` }}
					>
						<span className="sk-hit">
							<span className="sk-lamp" />
							<Bone width="42px" />
							<Bone width="34px" />
						</span>
					</li>
				))}
			</ol>
		</div>
	);
}

/**
 * The hero: a moonlit shoreline. The sky takes its colour from the phase of the night, the moon
 * crosses it as the night passes and sets behind the mosque, and each mark is a lamp that lights
 * once its time has passed.
 */
export function Skyline({ night, now, loading, status, header }: SkylineProps) {
	const phase = night?.phase ?? 'between';
	const moonOn = night?.inNight ?? false;
	const eyebrow = night?.eyebrow ?? 'Tonight';
	const caption = night?.caption ?? status ?? '';
	const countdown = night ? formatCountdown(night.target.getTime() - now.getTime()) : null;
	const split = countdown ? countdown.lastIndexOf(':') : 0;
	const flipped = new Set<string>();
	const [hm, ss] = countdown ? [countdown.slice(0, split), countdown.slice(split)] : ['', ''];
	const ishaStart = night?.windows.start;
	const lineStart = ishaStart ?? 0;

	return (
		<div className="sky sk" data-phase={phase} data-idle={night || loading ? undefined : ''}>
			<div className="sky-bg" />
			<SkyCanvas
				phase={phase}
				moonPhase={moonPhase(now)}
				f={night ? night.f : 0.5}
				moonOn={moonOn}
				text={`${eyebrow}|${caption}|${countdown?.length}`}
			/>

			<div className="sk-col">
				{header}

				<section
					className="relative z-3 flex flex-col gap-2 px-6 pt-8.5"
					aria-label="Countdown"
					data-ready={night ? '' : undefined}
				>
					{loading && <span className="sr-only">Fetching today's times…</span>}
					<p
						data-sky-clear
						className="flex items-center gap-2 text-[15px] font-medium tracking-[-0.005em] text-white/80"
					>
						{loading ? <Bone width="9.5rem" /> : eyebrow}
						{night && <WindowsPopover />}
					</p>
					{(night || loading) && (
						<p
							data-sky-clear
							className="text-[clamp(54px,17vw,78px)] leading-[0.95] font-semibold tracking-[-0.045em] text-white tabular-nums [text-shadow:0_2px_30px_rgba(0,0,0,0.25)]"
							role={night ? 'timer' : undefined}
							aria-label={night ? eyebrow : undefined}
						>
							{loading ? (
								<Bone width="3.3em" />
							) : (
								<>
									{hm}
									<span className="opacity-40">{ss}</span>
								</>
							)}
						</p>
					)}
					<p data-sky-clear className="text-sm text-white/55 tabular-nums">
						{loading ? <Bone width="5rem" /> : caption}
					</p>
				</section>

				{loading && <TimelineSkeleton />}

				{night && (
					<div className="sk-track">
						<div
							className="sk-band"
							data-open-start={ishaStart === undefined ? '' : undefined}
							aria-hidden="true"
						>
							<span className="sk-permissible" style={{ left: `${lineStart * 100}%`, right: 0 }} />
							<span
								className="sk-choice"
								style={{
									left: `${lineStart * 100}%`,
									width: `${(night.windows.half - lineStart) * 100}%`
								}}
							/>
						</div>
						<ol className="sk-lamps" aria-label="Schedule">
							{night.marks.map((m, i, all) => {
								// Marks closer than a label's width put their text above the lamp instead.
								const prev = all
									.slice(0, i)
									.filter((p) => !p.secondary)
									.reverse()
									.find((p) => !flipped.has(p.key));
								const flip =
									!m.secondary &&
									prev !== undefined &&
									m.pos - prev.pos < 0.2 &&
									i !== all.length - 1;
								if (flip) flipped.add(m.key);
								return (
									<li
										key={m.key}
										aria-current={m.next ? 'true' : undefined}
										data-secondary={m.secondary ? '' : undefined}
										data-passed={m.passed ? '' : undefined}
										data-edge={i === 0 ? 'start' : i === all.length - 1 ? 'end' : undefined}
										data-flip={flip ? '' : undefined}
										style={{ left: `${m.pos * 100}%`, '--i': i } as CSSProperties}
									>
										<MarkPopover help={MARK_HELP[m.key]} meta={m.clock} className="sk-hit">
											<span className="sk-lamp" />
											<span className="sk-name">{m.label}</span>
											<time dateTime={m.time.toISOString()}>{m.clock}</time>
										</MarkPopover>
									</li>
								);
							})}
						</ol>
					</div>
				)}
			</div>
		</div>
	);
}
