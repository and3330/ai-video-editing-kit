import {AbsoluteFill, Audio, Easing, Img, OffthreadVideo, Sequence, interpolate, staticFile, useCurrentFrame} from 'remotion';
import {BRAND, FPS} from './brand';
import {Caption, captionLineStarts} from './components/Caption';
import {TitleCard} from './components/TitleCard';
import {EDIT, Fit, Move, Photo, Segment, Transition} from './edit';
import voManifest from './vo.json';

type Vo = {file: string; duration: number; chars: string[]; starts: number[]};
const VO = voManifest as Record<string, Vo>;

// 配音段結尾留一點氣口，接下一段才不會太趕
const VO_TAIL = 0.15;
// 照片段沒寫秒數、也沒配音時，每張照片停留幾秒
const PHOTO_SECONDS = 2.5;
// 一張照片最少要停留幾格，低於這個數就不跟著字幕換、改成平均分配
const MIN_PHOTO_FRAMES = 12;
// 沒指定 move 的照片，依序輪流用這幾種動態
const AUTO_MOVES: Move[] = ['in', 'left', 'out', 'right'];

const getVo = (seg: Segment): Vo | null => {
	if (!seg.vo) return null;
	const vo = VO[seg.vo];
	if (!vo) {
		throw new Error(`edit.ts 用了配音「${seg.vo}」，但 src/vo.json 裡沒有。先跑 node scripts/tts.mjs 產生它。`);
	}
	return vo;
};

const photosOf = (seg: Segment): Photo[] => {
	const list = seg.photos ?? (seg.bg ? [seg.bg] : []);
	return list.map((p) => (typeof p === 'string' ? {file: p} : p));
};

const segSeconds = (seg: Segment) => {
	const vo = getVo(seg);
	if (vo) return vo.duration + VO_TAIL;
	if (seg.from !== undefined && seg.to !== undefined) return seg.to - seg.from;
	if (seg.dur !== undefined) return seg.dur;
	const n = photosOf(seg).length;
	if (n > 0) return n * PHOTO_SECONDS;
	throw new Error('edit.ts 的每一段要有 from 和 to（口播段）、vo（配音段）、dur（固定秒數）或 photos（照片段）其中一種。');
};

const segFrames = (seg: Segment) => Math.max(1, Math.round(segSeconds(seg) * FPS));

export const totalFrames = () => EDIT.segments.reduce((n, s) => n + segFrames(s), 0);

const DEMO_COLORS = ['#2B1A6B', '#123A5E', '#5E1A3A'];
const isImage = (file: string) => /\.(png|jpe?g|webp|gif)$/i.test(file);
const cover = {width: '100%', height: '100%', objectFit: 'cover'} as const;

// 一個「畫面」：一張照片、一段影片，或一塊色塊。一段可以有好幾個畫面（多張照片）。
type Media =
	| {kind: 'image'; file: string; fit: Fit; focus?: string}
	| {kind: 'video'; file: string; startFrom: number; sound: boolean}
	| {kind: 'color'; index: number};

type Clip = {
	start: number;
	frames: number;
	// 下一個畫面有轉場時，這個畫面要多留幾格墊在下面
	tail: number;
	media: Media;
	move: Move;
	zoom?: {range: [number, number]; offset: number; span: number};
	enter: Transition;
	enterFrames: number;
	exit: Transition;
	first: boolean;
};

// 一段裡每張照片從第幾格開始。照片張數跟字幕句數一樣時，照片跟著句子換；否則平均分配。
const photoStarts = (seg: Segment, count: number, frames: number): number[] => {
	const even = Array.from({length: count}, (_, i) => Math.round((i * frames) / count));
	if (count < 2 || !seg.caption) return even;
	const starts = captionLineStarts(seg.caption, frames, FPS, getVo(seg) ?? undefined);
	if (starts.length !== count) return even;
	const ends = [...starts.slice(1), frames];
	return starts.every((s, i) => ends[i] - s >= MIN_PHOTO_FRAMES) ? starts : even;
};

const buildClips = (): Clip[] => {
	const clips: Clip[] = [];
	const wanted = Math.round((EDIT.transitionSeconds ?? 0.4) * FPS);
	let cursor = 0;
	let imageCount = 0;

	EDIT.segments.forEach((seg, index) => {
		const frames = segFrames(seg);
		const photos = photosOf(seg);
		const medias: {media: Media; move?: Move}[] = [];

		if (photos.length > 0) {
			for (const p of photos) {
				medias.push(
					isImage(p.file)
						? {media: {kind: 'image', file: p.file, fit: p.fit ?? seg.fit ?? EDIT.fit ?? 'cover', focus: p.focus}, move: p.move}
						: {media: {kind: 'video', file: p.file, startFrom: Math.round((seg.bgFrom ?? 0) * FPS), sound: false}},
				);
			}
		} else if (seg.from !== undefined && EDIT.video) {
			medias.push({media: {kind: 'video', file: EDIT.video, startFrom: Math.round(seg.from * FPS), sound: true}});
		} else {
			medias.push({media: {kind: 'color', index}});
		}

		const starts = photoStarts(seg, medias.length, frames);
		medias.forEach((m, i) => {
			const start = cursor + starts[i];
			const end = cursor + (starts[i + 1] ?? frames);
			const clipFrames = Math.max(1, end - start);
			const first = clips.length === 0;
			const enter: Transition = first ? 'cut' : seg.transition ?? EDIT.transition ?? 'cut';
			const enterFrames = enter === 'cut' ? 0 : Math.max(1, Math.min(wanted, Math.floor(clipFrames / 2)));
			const prev = clips[clips.length - 1];
			if (prev && (enter === 'fade' || enter === 'slide' || enter === 'zoom')) {
				prev.tail = enterFrames;
				prev.exit = enter;
			}

			let move: Move = 'none';
			if (m.media.kind === 'image' && !seg.zoom) {
				move = m.move ?? seg.move ?? AUTO_MOVES[imageCount % AUTO_MOVES.length];
			}
			if (m.media.kind === 'image') imageCount++;

			clips.push({
				start,
				frames: clipFrames,
				tail: 0,
				media: m.media,
				move,
				zoom: seg.zoom ? {range: seg.zoom, offset: starts[i], span: frames} : undefined,
				enter,
				enterFrames,
				exit: 'cut',
				first,
			});
		});
		cursor += frames;
	});
	return clips;
};

const MediaView: React.FC<{clip: Clip}> = ({clip}) => {
	const m = clip.media;
	if (m.kind === 'image') {
		const src = staticFile(m.file);
		if (m.fit === 'blur') {
			// 橫式或方形照片：整張照片完整顯示，上下用同一張照片的模糊放大版墊底
			return (
				<AbsoluteFill>
					<Img src={src} style={{...cover, filter: 'blur(36px) brightness(0.55)', transform: 'scale(1.25)'}} />
					<Img src={src} style={{position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain'}} />
				</AbsoluteFill>
			);
		}
		return <Img src={src} style={{...cover, objectPosition: m.focus ?? 'center'}} />;
	}
	if (m.kind === 'video') {
		return (
			<OffthreadVideo
				src={staticFile(m.file)}
				startFrom={m.startFrom}
				muted={!m.sound}
				// 墊在轉場下面的那幾格不出聲
				volume={(f) => (f < clip.frames ? 1 : 0)}
				style={cover}
			/>
		);
	}
	return (
		<AbsoluteFill
			style={{background: `linear-gradient(160deg, ${DEMO_COLORS[m.index % DEMO_COLORS.length]}, ${BRAND.ink})`}}
		/>
	);
};

const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
const ease = Easing.inOut(Easing.cubic);

const ClipView: React.FC<{clip: Clip}> = ({clip}) => {
	const frame = useCurrentFrame();
	const total = clip.frames + clip.tail;

	// 進場轉場
	const p = clip.enterFrames > 0 ? interpolate(frame, [0, clip.enterFrames], [0, 1], {...clamp, easing: ease}) : 1;
	let opacity = 1;
	let shiftX = 0;
	let scale = 1;
	if (clip.enter === 'fade') opacity = p;
	if (clip.enter === 'zoom') {
		opacity = p;
		scale = interpolate(p, [0, 1], [1.2, 1]);
	}
	if (clip.enter === 'slide') shiftX = (1 - p) * 100;
	// 硬切時開頭 6 格的輕微彈入，第一個畫面不做
	if (clip.enter === 'cut' && !clip.first) scale = interpolate(frame, [0, 6], [1.06, 1], clamp);

	// 退場：下一個畫面用 slide 推進來時，這個畫面一起往左退
	if (clip.exit === 'slide' && frame >= clip.frames) {
		shiftX = -interpolate(frame, [clip.frames, total], [0, 1], {...clamp, easing: ease}) * 100;
	}

	// 照片的慢動態（推近、拉遠、平移）
	const t = interpolate(frame, [0, total], [0, 1], clamp);
	let moveScale = 1;
	let moveX = 0;
	let moveY = 0;
	if (clip.move === 'in') moveScale = 1 + 0.12 * t;
	if (clip.move === 'out') moveScale = 1.12 - 0.12 * t;
	if (clip.move === 'left' || clip.move === 'right') {
		moveScale = 1.12;
		moveX = (clip.move === 'left' ? 1 : -1) * (0.5 - t) * 8;
	}
	if (clip.move === 'up' || clip.move === 'down') {
		moveScale = 1.12;
		moveY = (clip.move === 'up' ? 1 : -1) * (0.5 - t) * 8;
	}
	if (clip.zoom) {
		const [z0, z1] = clip.zoom.range;
		moveScale = interpolate(frame + clip.zoom.offset, [0, clip.zoom.span], [z0, z1], clamp);
	}

	return (
		<AbsoluteFill style={{opacity, transform: `translateX(${shiftX}%) scale(${scale})`, backgroundColor: BRAND.ink, overflow: 'hidden'}}>
			<AbsoluteFill style={{transform: `translate(${moveX}%, ${moveY}%) scale(${moveScale})`}}>
				<MediaView clip={clip} />
			</AbsoluteFill>
			{clip.enter === 'flash' ? (
				<AbsoluteFill style={{backgroundColor: BRAND.white, opacity: interpolate(frame, [0, clip.enterFrames], [0.9, 0], clamp)}} />
			) : null}
		</AbsoluteFill>
	);
};

// 每段的聲音、字卡、字幕。畫面另外排（見 ClipView），轉場時才不會跟著淡入淡出。
const SegmentOverlay: React.FC<{seg: Segment}> = ({seg}) => {
	const frames = segFrames(seg);
	const vo = getVo(seg);
	// 口播段蓋上照片或 B-roll 時，畫面換掉，聲音照樣用口播的原聲
	const talkUnderPhotos = !vo && seg.from !== undefined && EDIT.video && photosOf(seg).length > 0;
	return (
		<AbsoluteFill>
			{vo ? <Audio src={staticFile(vo.file)} /> : null}
			{talkUnderPhotos ? <Audio src={staticFile(EDIT.video as string)} startFrom={Math.round((seg.from ?? 0) * FPS)} /> : null}
			{seg.card ? <TitleCard card={seg.card} /> : null}
			{seg.caption ? <Caption text={seg.caption} frames={frames} timing={vo ?? undefined} /> : null}
		</AbsoluteFill>
	);
};

export const Short: React.FC = () => {
	const clips = buildClips();
	let cursor = 0;
	return (
		<AbsoluteFill style={{backgroundColor: BRAND.ink, fontFamily: BRAND.font}}>
			{clips.map((clip, i) => (
				<Sequence key={`clip-${i}`} from={clip.start} durationInFrames={clip.frames + clip.tail}>
					<ClipView clip={clip} />
				</Sequence>
			))}
			{EDIT.segments.map((seg, i) => {
				const from = cursor;
				const frames = segFrames(seg);
				cursor += frames;
				return (
					<Sequence key={`seg-${i}`} from={from} durationInFrames={frames}>
						<SegmentOverlay seg={seg} />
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
