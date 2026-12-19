import {Composition} from 'remotion';
import {FPS, H, W} from './brand';
import {Short, totalFrames} from './Short';

export const Root: React.FC = () => {
	return (
		<Composition
			id="Short"
			component={Short}
			durationInFrames={totalFrames()}
			fps={FPS}
			width={W}
			height={H}
		/>
	);
};
