import {interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import {BRAND} from '../brand';

// 字幕：用 / 斷句；{大括號} 內是黃色強調詞。
// 口播段：每句停留時間按字數比例分配。
// 配音段：傳入 timing（配音每個字的時間），每句在它第一個字被唸出來時出現。

type Timing = {chars: string[]; starts: number[]};

// 只留會被唸出來的字，標點、空白、大括號都不算
const spoken = (s: string) => [...s].filter((c) => /[\p{L}\p{N}]/u.test(c));

// 每句開始的格數。配音的字數跟字幕對不上時回傳 null，改用比例分配
const lineStartsFromTiming = (lines: string[], timing: Timing, fps: number): number[] | null => {
	const idx: number[] = [];
	timing.chars.forEach((c, i) => {
		if (/[\p{L}\p{N}]/u.test(c)) idx.push(i);
	});
	const total = lines.reduce((n, l) => n + spoken(l).length, 0);
	if (total === 0 || total !== idx.length) return null;
	const starts: number[] = [];
	let cursor = 0;
	for (const line of lines) {
		starts.push(Math.round((timing.starts[idx[cursor]] ?? 0) * fps));
		cursor += spoken(line).length;
	}
	starts[0] = 0;
	return starts;
};

const lineStartsByLength = (lines: string[], frames: number): number[] => {
	const total = lines.reduce((n, l) => n + spoken(l).length, 0) || 1;
	const starts: number[] = [];
	let acc = 0;
	for (const line of lines) {
		starts.push(Math.round(acc));
		acc += (spoken(line).length / total) * frames;
	}
	return starts;
};

const splitLines = (text: string) =>
	text
		.split('/')
		.map((l) => l.trim())
		.filter(Boolean);

// 每句字幕從第幾格開始。Short.tsx 也用它讓照片跟著句子換。
export const captionLineStarts = (text: string, frames: number, fps: number, timing?: Timing): number[] => {
	const lines = splitLines(text);
	if (lines.length === 0) return [];
	return (timing && lineStartsFromTiming(lines, timing, fps)) || lineStartsByLength(lines, frames);
};

export const Caption: React.FC<{text: string; frames: number; timing?: Timing}> = ({text, frames, timing}) => {
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	const lines = splitLines(text);
	if (lines.length === 0) {
		return null;
	}

	const starts = captionLineStarts(text, frames, fps, timing);
	let current = 0;
	for (let i = 0; i < starts.length; i++) {
		if (frame >= starts[i]) current = i;
	}

	const pop = interpolate(frame - starts[current], [0, 4], [0.9, 1], {
		extrapolateLeft: 'clamp',
		extrapolateRight: 'clamp',
	});
	const parts = lines[current].split(/(\{[^}]*\})/).filter(Boolean);

	return (
		<div
			style={{
				position: 'absolute',
				left: 60,
				right: 60,
				top: 1330,
				textAlign: 'center',
				fontSize: 76,
				fontWeight: 900,
				lineHeight: 1.25,
				color: BRAND.white,
				WebkitTextStroke: `10px ${BRAND.ink}`,
				paintOrder: 'stroke fill',
				transform: `scale(${pop})`,
			}}
		>
			{parts.map((p, i) =>
				p.startsWith('{') ? (
					<span key={i} style={{color: BRAND.accent}}>
						{p.slice(1, -1)}
					</span>
				) : (
					<span key={i}>{p}</span>
				),
			)}
		</div>
	);
};
