// 這支影片的剪輯表。每支新片只改這個檔。
//
// video：口播素材檔名，放在 public/ 裡（例如 'talk.mp4'）。沒有口播素材就留 null。
// music：背景音樂（可不寫）。檔案放 public/，volume 建議 0.08–0.15，不要蓋過人聲。
// segments：成片由上到下依序播放。每一段是下面三種之一：
//
//   口播段（用素材的原聲）
//     from / to：這段在原始素材裡的起訖秒數（從逐字稿的字級時間抄過來）
//
//   配音段（用 ElevenLabs 配音）
//     vo：配音的 id。先跑 node scripts/tts.mjs 產生音檔，長度會自動讀 src/vo.json，不用自己填
//     bg：這段的畫面，放 public/ 的影片或圖片檔名（可不寫，不寫是色塊底）
//     bgFrom：bg 是影片時，從第幾秒開始播（可不寫）
//
//   照片段（沒有口播、也可以沒有配音）
//     photos：這段依序出現的照片，放 public/ 的檔名。一段可以放好幾張
//       有配音：長度跟著配音。照片張數跟字幕句數一樣時，照片跟著句子換；不一樣就平均分配
//       沒配音：寫 dur 指定整段秒數；不寫就是每張 2.5 秒（適合配音樂的照片輪播）
//     每張照片可以只寫檔名，也可以寫成 {file, move, fit, focus} 個別指定
//     口播段也可以加 photos 或 bg：畫面換成照片，聲音照樣是口播原聲
//
//   照片的畫面設定（寫在段落上是整段共用，寫在單張照片上只管那一張）
//     move：照片的慢動態。in 推近、out 拉遠、left／right／up／down 平移、none 不動
//           不寫會自動輪流用推近、左移、拉遠、右移
//     fit：cover 填滿畫面（會裁邊，直式照片用這個）；blur 整張完整顯示、上下墊模糊底（橫式照片用這個）
//     focus：填滿畫面時要保住照片的哪裡，例如 'center top'（臉在上面）、'left center'
//
//   每一段都可以加：
//     transition：這段怎麼進場。cut 硬切、fade 淡入、slide 從右推入、zoom 放大淡入、flash 閃白
//                 不寫就用最下面 EDIT.transition 的設定；一段裡的多張照片之間也用同一種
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

export type Move = 'in' | 'out' | 'left' | 'right' | 'up' | 'down' | 'none';
export type Fit = 'cover' | 'blur';
export type Transition = 'cut' | 'fade' | 'slide' | 'zoom' | 'flash';
export type Photo = {file: string; move?: Move; fit?: Fit; focus?: string};

export type Segment = {
	role?: string;
	from?: number;
	to?: number;
	vo?: string;
	dur?: number;
	bg?: string;
	bgFrom?: number;
	photos?: (string | Photo)[];
	move?: Move;
	fit?: Fit;
	transition?: Transition;
	caption?: string;
	card?: Card;
	zoom?: [number, number];
};

export type Edit = {
	video: string | null;
	music?: {file: string; volume?: number};
	// 整支片預設的轉場、轉場秒數（預設 0.4）、照片填滿方式。個別段落可以另外指定
	transition?: Transition;
	transitionSeconds?: number;
	fit?: Fit;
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
