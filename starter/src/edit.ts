// 這支影片的剪輯表。每支新片只改這個檔。
//
// video：口播素材檔名，放在 public/ 裡（例如 'talk.mp4'）。沒有口播素材就留 null。
// music：背景音樂（可不寫）。檔案放 public/，volume 建議 0.08–0.15，不要蓋過人聲。
// segments：成片由上到下依序播放。每一段是下面兩種之一：
//
//   口播段（用素材的原聲）
//     from / to：這段在原始素材裡的起訖秒數（從逐字稿的字級時間抄過來）
//
//   配音段（用 ElevenLabs 配音）
//     vo：配音的 id。先跑 node scripts/tts.mjs 產生音檔，長度會自動讀 src/vo.json，不用自己填
//     bg：這段的畫面，放 public/ 的影片或圖片檔名（可不寫，不寫是色塊底）
//     bgFrom：bg 是影片時，從第幾秒開始播（可不寫）
//
//   兩種都可以加：
//     role：這一鏡在片子裡的任務（鉤子／留人／重點／行動），只顯示在分鏡板上
//     caption：字幕。用 / 斷句，用 {大括號} 標黃色強調詞。配音段的字幕文字要跟配音唸的字一樣，時間才對得準
//     card：這段要跳出的字卡
//     zoom：慢慢推近的起訖倍率

export type Card = {
	text: string;
	// 在這段開始後第幾秒跳出、停留幾秒
	at?: number;
	hold?: number;
	// top：上方大字卡；low：下方標籤
	pos?: 'top' | 'low';
	color?: 'primary' | 'accent' | 'danger';
};

export type Segment = {
	role?: string;
	from?: number;
	to?: number;
	vo?: string;
	bg?: string;
	bgFrom?: number;
	caption?: string;
	card?: Card;
	zoom?: [number, number];
};

export type Edit = {
	video: string | null;
	music?: {file: string; volume?: number};
	segments: Segment[];
};

export const EDIT: Edit = {
	video: null,
	segments: [
		{
			role: '鉤子',
			from: 0,
			to: 3,
			caption: '這是{示範}字幕/裝好就能直接算圖',
			card: {text: '開場鉤子放這裡', pos: 'top', color: 'accent'},
			zoom: [1, 1.08],
		},
		{
			role: '重點',
			from: 3,
			to: 6,
			caption: '把素材放進 {public} 資料夾/改 edit.ts 就能剪',
			card: {text: '重點標籤', pos: 'low', color: 'primary', at: 0.4},
		},
		{
			role: '行動',
			from: 6,
			to: 8.5,
			caption: '最後一段放{行動呼籲}',
			card: {text: '留言「我要」', pos: 'top', color: 'danger'},
			zoom: [1.08, 1],
		},
	],
};
