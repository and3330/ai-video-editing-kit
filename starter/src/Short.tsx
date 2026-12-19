import {AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, interpolate, staticFile, useCurrentFrame} from 'remotion';
import {BRAND, FPS} from './brand';
import {Caption} from './components/Caption';
import {TitleCard} from './components/TitleCard';
import {EDIT, Segment} from './edit';
import voManifest from './vo.json';

type Vo = {file: string; duration: number; chars: string[]; starts: number[]};
const VO = voManifest as Record<string, Vo>;

// 配音段結尾留一點氣口，接下一段才不會太趕
const VO_TAIL = 0.15;

const getVo = (seg: Segment): Vo | null => {
	if (!seg.vo) return null;
	const vo = VO[seg.vo];
	if (!vo) {
		throw new Error(`edit.ts 用了配音「${seg.vo}」，但 src/vo.json 裡沒有。先跑 node scripts/tts.mjs 產生它。`);
	}
	return vo;
};

const segSeconds = (seg: Segment) => {
	const vo = getVo(seg);
	if (vo) return vo.duration + VO_TAIL;
	if (seg.from === undefined || seg.to === undefined) {
		throw new Error('edit.ts 的每一段要嘛有 from 和 to（口播段），要嘛有 vo（配音段）。');
	}
	return seg.to - seg.from;
};

const segFrames = (seg: Segment) => Math.max(1, Math.round(segSeconds(seg) * FPS));

export const totalFrames = () => EDIT.segments.reduce((n, s) => n + segFrames(s), 0);

const DEMO_COLORS = ['#2B1A6B', '#123A5E', '#5E1A3A'];
const isImage = (file: string) => /\.(png|jpe?g|webp|gif)$/i.test(file);
const cover = {width: '100%', height: '100%', objectFit: 'cover'} as const;

const Background: React.FC<{seg: Segment; index: number}> = ({seg, index}) => {
	const vo = getVo(seg);
	if (vo && seg.bg) {
		return isImage(seg.bg) ? (
			<Img src={staticFile(seg.bg)} style={cover} />
		) : (
			<OffthreadVideo src={staticFile(seg.bg)} startFrom={Math.round((seg.bgFrom ?? 0) * FPS)} muted style={cover} />
		);
	}
	if (!vo && EDIT.video) {
		return <OffthreadVideo src={staticFile(EDIT.video)} startFrom={Math.round((seg.from ?? 0) * FPS)} style={cover} />;
	}
	return (
		<AbsoluteFill
			style={{background: `linear-gradient(160deg, ${DEMO_COLORS[index % DEMO_COLORS.length]}, ${BRAND.ink})`}}
		/>
	);
};

const SegmentView: React.FC<{seg: Segment; index: number}> = ({seg, index}) => {
	const frame = useCurrentFrame();
	const frames = segFrames(seg);
	const vo = getVo(seg);
	const [z0, z1] = seg.zoom ?? [1, 1];
	const zoom = interpolate(frame, [0, frames], [z0, z1]);
	// 每個剪點開頭 6 格的輕微彈入，第一段不做
	const punch = index === 0 ? 1 : interpolate(frame, [0, 6], [1.06, 1], {extrapolateRight: 'clamp'});

	return (
		<AbsoluteFill style={{backgroundColor: BRAND.ink}}>
			<AbsoluteFill style={{transform: `scale(${zoom * punch})`}}>
				<Background seg={seg} index={index} />
			</AbsoluteFill>
			{vo ? <Audio src={staticFile(vo.file)} /> : null}
			{seg.card ? <TitleCard card={seg.card} /> : null}
			{seg.caption ? <Caption text={seg.caption} frames={frames} timing={vo ?? undefined} /> : null}
		</AbsoluteFill>
	);
};

export const Short: React.FC = () => {
	let cursor = 0;
	return (
		<AbsoluteFill style={{backgroundColor: BRAND.ink, fontFamily: BRAND.font}}>
			{EDIT.segments.map((seg, i) => {
				const from = cursor;
				const frames = segFrames(seg);
				cursor += frames;
				return (
					<Sequence key={i} from={from} durationInFrames={frames}>
						<SegmentView seg={seg} index={i} />
					</Sequence>
				);
			})}
			{EDIT.music ? <Audio src={staticFile(EDIT.music.file)} volume={EDIT.music.volume ?? 0.1} loop /> : null}
			{BRAND.logo ? (
				<Img src={staticFile(BRAND.logo)} style={{position: 'absolute', left: 48, top: 64, height: 96}} />
			) : null}
		</AbsoluteFill>
	);
};
