import {interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {BRAND} from '../brand';
import type {Card} from '../edit';

// 綜藝字卡：彈跳跳出，停留後淡出。
export const TitleCard: React.FC<{card: Card}> = ({card}) => {
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	const at = Math.round((card.at ?? 0.15) * fps);
	const hold = Math.round((card.hold ?? 2.2) * fps);
	const local = frame - at;
	if (local < 0 || local > hold) {
		return null;
	}

	const scale = spring({frame: local, fps, config: {damping: 9, stiffness: 180, mass: 0.6}});
	const opacity = interpolate(local, [hold - 6, hold], [1, 0], {
		extrapolateLeft: 'clamp',
		extrapolateRight: 'clamp',
	});
	const bg = BRAND[card.color ?? 'accent'];
	const dark = (card.color ?? 'accent') === 'accent';
	const top = (card.pos ?? 'top') === 'top' ? 250 : 1120;

	return (
		<div
			style={{
				position: 'absolute',
				left: 0,
				right: 0,
				top,
				display: 'flex',
				justifyContent: 'center',
				opacity,
			}}
		>
			<div
				style={{
					transform: `scale(${scale}) rotate(-2deg)`,
					backgroundColor: bg,
					color: dark ? BRAND.ink : BRAND.white,
					fontSize: (card.pos ?? 'top') === 'top' ? 92 : 64,
					fontWeight: 900,
					padding: '18px 44px',
					borderRadius: 24,
					border: `8px solid ${BRAND.ink}`,
					boxShadow: `10px 12px 0 ${BRAND.ink}`,
					maxWidth: 940,
					textAlign: 'center',
					lineHeight: 1.2,
				}}
			>
				{card.text}
			</div>
		</div>
	);
};
