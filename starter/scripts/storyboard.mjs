#!/usr/bin/env node
// 網頁分鏡板。照 src/edit.ts 把每一鏡算成一小段預覽，做成一頁可以逐鏡審的網頁。
//
//   node scripts/storyboard.mjs                  每一鏡出一段預覽影片（540×960）
//   node scripts/storyboard.mjs --stills         每一鏡只出一張圖，比較快
//   node scripts/storyboard.mjs --title "片名"   指定頁面標題
//
// 產出：out/storyboard/index.html（用瀏覽器打開）。
// 審的人在每一鏡按「通過」或「要修改」並寫意見，最後按「匯出回饋」，把文字貼回給 AI。

import {execFileSync} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import ts from 'typescript';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'out', 'storyboard');
const TMP = join(OUT, '.tmp');
const BUNDLE = join(OUT, '.bundle');
const VO_TAIL = 0.15; // 要跟 src/Short.tsx 的 VO_TAIL 一樣
const PHOTO_SECONDS = 2.5; // 要跟 src/Short.tsx 的 PHOTO_SECONDS 一樣
const TRANSITION_NAMES = {fade: '淡入', slide: '推入', zoom: '放大淡入', flash: '閃白'};

const die = (msg) => {
	console.error(`✗ ${msg}`);
	process.exit(1);
};

const stills = process.argv.includes('--stills');
const titleIdx = process.argv.indexOf('--title');
const title = titleIdx > -1 ? process.argv[titleIdx + 1] : '分鏡板';

// 讀 .ts 設定檔：轉成 JS 再載入（edit.ts、brand.ts 都沒有 import 別的檔）
const loadTs = async (rel) => {
	const src = readFileSync(join(ROOT, rel), 'utf8');
	const js = ts.transpileModule(src, {
		compilerOptions: {module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020},
	}).outputText;
	mkdirSync(TMP, {recursive: true});
	const file = join(TMP, rel.replace(/[\\/]/g, '_').replace(/\.ts$/, '.mjs'));
	writeFileSync(file, js);
	return import(`${pathToFileURL(file).href}?t=${Date.now()}`);
};

const npx = (args) => {
	const win = process.platform === 'win32';
	execFileSync(win ? 'npx.cmd' : 'npx', args, {cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'], shell: win});
};

const fmt = (sec) => {
	const m = Math.floor(sec / 60);
	const s = sec - m * 60;
	return `${String(m).padStart(2, '0')}:${s.toFixed(1).padStart(4, '0')}`;
};

const main = async () => {
	if (!existsSync(join(ROOT, 'node_modules', 'remotion'))) die('還沒安裝套件，先在專案資料夾跑 npm install');

	const {EDIT} = await loadTs('src/edit.ts');
	const {FPS} = await loadTs('src/brand.ts');
	const vo = JSON.parse(readFileSync(join(ROOT, 'src', 'vo.json'), 'utf8'));
	if (!EDIT?.segments?.length) die('src/edit.ts 裡沒有任何段落');

	let cursor = 0;
	const shots = EDIT.segments.map((seg, i) => {
		let seconds;
		let source;
		const pics = (seg.photos ?? (seg.bg ? [seg.bg] : [])).map((p) => (typeof p === 'string' ? p : p.file));
		if (seg.vo) {
			if (!vo[seg.vo]) die(`第 ${i + 1} 鏡用了配音「${seg.vo}」，但還沒配音。先跑 node scripts/tts.mjs`);
			seconds = vo[seg.vo].duration + VO_TAIL;
			source = `配音 ${seg.vo}${pics.length === 1 ? `，畫面 ${pics[0]}` : pics.length ? '' : '，色塊底'}`;
		} else if (seg.from !== undefined && seg.to !== undefined) {
			seconds = seg.to - seg.from;
			source = EDIT.video ? `${EDIT.video} ${fmt(seg.from)}–${fmt(seg.to)}` : '示範色塊底';
		} else if (seg.dur !== undefined) {
			seconds = seg.dur;
			source = `固定 ${seg.dur} 秒`;
		} else if (pics.length) {
			seconds = pics.length * PHOTO_SECONDS;
			source = `每張 ${PHOTO_SECONDS} 秒`;
		} else {
			die(`第 ${i + 1} 鏡沒有 from／to、vo、dur，也沒有 photos`);
		}
		if (pics.length && !(seg.vo && pics.length === 1)) source += `；畫面 ${pics.join('、')}`;
		const tr = i === 0 ? 'cut' : seg.transition ?? EDIT.transition ?? 'cut';
		if (tr !== 'cut') source += `；轉場 ${TRANSITION_NAMES[tr] || tr}`;
		const frames = Math.max(1, Math.round(seconds * FPS));
		const shot = {
			n: i + 1,
			role: seg.role || '',
			start: cursor / FPS,
			end: (cursor + frames) / FPS,
			firstFrame: cursor,
			lastFrame: cursor + frames - 1,
			source,
			voText: seg.vo ? vo[seg.vo].text || '' : '',
			caption: (seg.caption || '').replace(/[{}]/g, '').split('/').map((s) => s.trim()).filter(Boolean),
			card: seg.card?.text || '',
			media: '',
		};
		cursor += frames;
		return shot;
	});
	const total = cursor / FPS;

	rmSync(join(OUT, 'shots'), {recursive: true, force: true});
	mkdirSync(join(OUT, 'shots'), {recursive: true});

	console.log(`共 ${shots.length} 鏡、${total.toFixed(1)} 秒。打包中…`);
	npx(['remotion', 'bundle', 'src/index.ts', '--out-dir', BUNDLE, '--quiet']);

	for (const s of shots) {
		const name = String(s.n).padStart(2, '0');
		if (stills) {
			const mid = Math.round((s.firstFrame + s.lastFrame) / 2);
			s.media = `shots/${name}.jpg`;
			npx(['remotion', 'still', BUNDLE, 'Short', join(OUT, s.media), `--frame=${mid}`, '--scale=0.5', '--image-format=jpeg', '--log=error']);
		} else {
			s.media = `shots/${name}.mp4`;
			npx(['remotion', 'render', BUNDLE, 'Short', join(OUT, s.media), `--frames=${s.firstFrame}-${s.lastFrame}`, '--scale=0.5', '--log=error']);
		}
		console.log(`✓ 第 ${s.n} 鏡 ${fmt(s.start)}–${fmt(s.end)}`);
	}

	rmSync(BUNDLE, {recursive: true, force: true});
	rmSync(TMP, {recursive: true, force: true});

	const data = {title, total, stills, made: new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16).replace('T', ' '), shots};
	const html = PAGE.replace('__DATA__', JSON.stringify(data).replace(/</g, '\\u003c')).replace('__TITLE__', title.replace(/[<>&"]/g, ''));
	writeFileSync(join(OUT, 'index.html'), html);
	console.log(`\n分鏡板：${join(OUT, 'index.html')}`);
	console.log(process.platform === 'win32' ? '打開：start out\\storyboard\\index.html' : '打開：open out/storyboard/index.html');
};

const PAGE = `<!doctype html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>__TITLE__</title>
<style>
:root {
	--bg: #f4f3f8; --panel: #ffffff; --ink: #17151f; --muted: #6b6878; --line: #dddbe6;
	--brand: #6c3be8; --ok: #17854b; --ok-bg: #e2f5ea; --fix: #b3261e; --fix-bg: #fdeceb;
}
@media (prefers-color-scheme: dark) {
	:root {
		--bg: #121019; --panel: #1c1a26; --ink: #f1eff7; --muted: #a09db0; --line: #322f40;
		--brand: #a78bfa; --ok: #5fd39a; --ok-bg: #143324; --fix: #ff8a80; --fix-bg: #3b1a18;
	}
}
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--ink); font: 16px/1.6 -apple-system, "PingFang TC", "Microsoft JhengHei", "Noto Sans TC", sans-serif; }
header { position: sticky; top: 0; z-index: 5; background: var(--panel); border-bottom: 1px solid var(--line); padding: 14px 24px; display: flex; flex-wrap: wrap; gap: 12px 24px; align-items: center; }
h1 { font-size: 20px; margin: 0; }
.meta { color: var(--muted); font-size: 14px; }
.count { margin-left: auto; font-size: 14px; display: flex; gap: 14px; align-items: center; }
.count b { font-variant-numeric: tabular-nums; }
button { font: inherit; cursor: pointer; border-radius: 10px; border: 1px solid var(--line); background: var(--panel); color: var(--ink); padding: 8px 16px; }
button:focus-visible, textarea:focus-visible { outline: 3px solid var(--brand); outline-offset: 2px; }
.primary { background: var(--brand); border-color: var(--brand); color: #fff; font-weight: 700; }
@media (prefers-color-scheme: dark) { .primary { color: #17151f; } }
main { max-width: 1280px; margin: 0 auto; padding: 24px; display: grid; gap: 20px; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); }
.shot { background: var(--panel); border: 2px solid var(--line); border-radius: 16px; overflow: hidden; display: flex; flex-direction: column; }
.shot[data-state="ok"] { border-color: var(--ok); }
.shot[data-state="fix"] { border-color: var(--fix); }
.media { background: #000; aspect-ratio: 9 / 16; max-height: 62vh; display: flex; justify-content: center; }
.media video, .media img { height: 100%; width: 100%; object-fit: contain; display: block; }
.body { padding: 14px 16px 16px; display: flex; flex-direction: column; gap: 10px; flex: 1; }
.head { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; }
.num { font-weight: 800; font-size: 18px; }
.role { background: var(--brand); color: #fff; border-radius: 999px; padding: 1px 10px; font-size: 13px; font-weight: 700; }
@media (prefers-color-scheme: dark) { .role { color: #17151f; } }
.time { color: var(--muted); font-size: 14px; font-variant-numeric: tabular-nums; margin-left: auto; }
dl { margin: 0; display: grid; grid-template-columns: 3.2em 1fr; gap: 4px 10px; font-size: 14px; }
dt { color: var(--muted); }
dd { margin: 0; overflow-wrap: anywhere; }
.actions { display: flex; gap: 8px; margin-top: auto; }
.actions button { flex: 1; }
.actions button[aria-pressed="true"].ok { background: var(--ok-bg); border-color: var(--ok); color: var(--ok); font-weight: 700; }
.actions button[aria-pressed="true"].fix { background: var(--fix-bg); border-color: var(--fix); color: var(--fix); font-weight: 700; }
textarea { width: 100%; min-height: 64px; font: inherit; font-size: 14px; border-radius: 10px; border: 1px solid var(--line); background: var(--bg); color: var(--ink); padding: 8px 10px; resize: vertical; }
.overall { max-width: 1280px; margin: 0 auto; padding: 0 24px 24px; }
.overall label { display: block; font-weight: 700; margin-bottom: 6px; }
dialog { border: 1px solid var(--line); border-radius: 16px; background: var(--panel); color: var(--ink); padding: 20px; width: min(640px, 92vw); }
dialog::backdrop { background: rgba(0, 0, 0, .5); }
dialog textarea { min-height: 260px; font-family: ui-monospace, Menlo, Consolas, monospace; }
dialog .row { display: flex; gap: 8px; justify-content: flex-end; margin-top: 12px; flex-wrap: wrap; }
.hint { color: var(--muted); font-size: 14px; margin: 0 0 10px; }
</style>
</head>
<body>
<header>
	<h1 id="title"></h1>
	<span class="meta" id="meta"></span>
	<span class="count">
		<span>通過 <b id="c-ok">0</b></span>
		<span>要修改 <b id="c-fix">0</b></span>
		<span>未審 <b id="c-none">0</b></span>
		<button class="primary" id="export" type="button">匯出回饋</button>
	</span>
</header>
<main id="grid"></main>
<section class="overall">
	<label for="overall">整體意見（節奏、長度、音樂、想加什麼）</label>
	<textarea id="overall" placeholder="可不填"></textarea>
</section>
<dialog id="dlg" aria-labelledby="dlg-title">
	<h2 id="dlg-title" style="margin:0 0 6px;font-size:18px">回饋</h2>
	<p class="hint">把下面的文字整段複製，貼回給 AI，它會照你的意見修改。</p>
	<textarea id="out" readonly></textarea>
	<div class="row">
		<span class="hint" id="copied" role="status" style="margin:0 auto 0 0;align-self:center"></span>
		<button id="download" type="button">下載 .txt</button>
		<button id="copy" class="primary" type="button">複製</button>
		<button id="close" type="button">關閉</button>
	</div>
</dialog>
<script>
const DATA = __DATA__;
const KEY = 'storyboard:' + DATA.title + ':' + DATA.made;
let state = {};
try { state = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { state = {}; }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} };
const $ = (id) => document.getElementById(id);
const el = (tag, props, kids) => {
	const n = document.createElement(tag);
	Object.assign(n, props || {});
	(kids || []).forEach((k) => n.append(k));
	return n;
};
const fmt = (s) => { const m = Math.floor(s / 60); return String(m).padStart(2, '0') + ':' + (s - m * 60).toFixed(1).padStart(4, '0'); };

$('title').textContent = DATA.title;
$('meta').textContent = DATA.shots.length + ' 鏡・全長 ' + DATA.total.toFixed(1) + ' 秒・' + DATA.made + (DATA.stills ? '・靜態圖' : '');

const refresh = () => {
	let ok = 0, fix = 0;
	DATA.shots.forEach((s) => { const v = (state[s.n] || {}).verdict; if (v === 'ok') ok++; if (v === 'fix') fix++; });
	$('c-ok').textContent = ok; $('c-fix').textContent = fix; $('c-none').textContent = DATA.shots.length - ok - fix;
};

DATA.shots.forEach((s) => {
	const st = state[s.n] || (state[s.n] = {verdict: '', note: ''});
	const media = DATA.stills
		? el('img', {src: s.media, alt: '第 ' + s.n + ' 鏡畫面', loading: 'lazy'})
		: el('video', {src: s.media, controls: true, loop: true, playsInline: true, preload: 'metadata'});
	const row = (k, v) => v ? [el('dt', {textContent: k}), el('dd', {textContent: v})] : [];
	const dl = el('dl', {}, [
		...row('來源', s.source),
		...row('配音', s.voText),
		...row('字幕', s.caption.join(' ／ ')),
		...row('字卡', s.card),
	]);
	const okBtn = el('button', {type: 'button', className: 'ok', textContent: '通過'});
	const fixBtn = el('button', {type: 'button', className: 'fix', textContent: '要修改'});
	const note = el('textarea', {placeholder: '要改什麼？（例：字卡太長、這句不要、換畫面）', value: st.note});
	note.setAttribute('aria-label', '第 ' + s.n + ' 鏡的修改意見');
	const card = el('article', {className: 'shot'}, [
		el('div', {className: 'media'}, [media]),
		el('div', {className: 'body'}, [
			el('div', {className: 'head'}, [
				el('span', {className: 'num', textContent: '第 ' + s.n + ' 鏡'}),
				...(s.role ? [el('span', {className: 'role', textContent: s.role})] : []),
				el('span', {className: 'time', textContent: fmt(s.start) + '–' + fmt(s.end)}),
			]),
			dl,
			note,
			el('div', {className: 'actions'}, [okBtn, fixBtn]),
		]),
	]);
	const paint = () => {
		card.dataset.state = st.verdict;
		okBtn.setAttribute('aria-pressed', st.verdict === 'ok');
		fixBtn.setAttribute('aria-pressed', st.verdict === 'fix');
		refresh();
	};
	const set = (v) => { st.verdict = st.verdict === v ? '' : v; save(); paint(); };
	okBtn.onclick = () => set('ok');
	fixBtn.onclick = () => { set('fix'); if (st.verdict === 'fix') note.focus(); };
	note.oninput = () => { st.note = note.value; if (note.value && !st.verdict) { st.verdict = 'fix'; paint(); } save(); };
	paint();
	$('grid').append(card);
});

$('overall').value = state.overall || '';
$('overall').oninput = (e) => { state.overall = e.target.value; save(); };

const report = () => {
	const lines = ['【分鏡回饋】' + DATA.title + '（' + DATA.made + '）', ''];
	DATA.shots.forEach((s) => {
		const st = state[s.n] || {};
		const v = st.verdict === 'ok' ? '通過' : st.verdict === 'fix' ? '要修改' : '未審';
		lines.push('第 ' + s.n + ' 鏡' + (s.role ? '［' + s.role + '］' : '') + ' ' + fmt(s.start) + '–' + fmt(s.end) + '：' + v + (st.note ? '——' + st.note.trim() : ''));
	});
	if (state.overall && state.overall.trim()) lines.push('', '整體意見：' + state.overall.trim());
	return lines.join('\\n');
};

$('export').onclick = () => { $('out').value = report(); $('copied').textContent = ''; $('dlg').showModal(); $('out').select(); };
$('close').onclick = () => $('dlg').close();
$('copy').onclick = async () => {
	const t = $('out').value;
	let done = false;
	try { await navigator.clipboard.writeText(t); done = true; } catch (e) {
		$('out').select();
		try { done = document.execCommand('copy'); } catch (e2) { done = false; }
	}
	$('copied').textContent = done ? '已複製' : '複製失敗，請手動全選複製';
};
$('download').onclick = () => {
	const a = el('a', {href: URL.createObjectURL(new Blob([$('out').value], {type: 'text/plain'})), download: 'storyboard-feedback.txt'});
	document.body.append(a); a.click(); a.remove();
};
</script>
</body>
</html>
`;

main().catch((e) => die(e?.message || String(e)));
