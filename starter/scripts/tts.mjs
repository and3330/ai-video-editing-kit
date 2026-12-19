#!/usr/bin/env node
// ElevenLabs 配音。產生 public/vo/<id>.mp3，並把長度與每個字的時間寫進 src/vo.json。
//
//   node scripts/tts.mjs voices                      列出帳號裡可用的聲音
//   node scripts/tts.mjs usage                       看這個月還剩多少字元額度
//   node scripts/tts.mjs say --id s1 --text "要唸的字" [--voice <voiceId>] [--model <modelId>] [--force]
//   node scripts/tts.mjs batch script.json           一次配多段；script.json 是 [{"id":"s1","text":"…"}, …]
//
// 金鑰只從環境變數 ELEVENLABS_API_KEY 讀（Mac 也會讀鑰匙圈裡名為 ELEVENLABS_API_KEY 的項目）。
// 這支程式不會把金鑰印出來，也不會寫進任何檔案。
// 聲音與模型的預設值放在 vo.config.json（不是機密）：{"voiceId": "...", "model": "eleven_multilingual_v2"}

import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.ELEVENLABS_BASE_URL || 'https://api.elevenlabs.io';
const MANIFEST = join(ROOT, 'src', 'vo.json');
const CONFIG = join(ROOT, 'vo.config.json');
const OUT_DIR = join(ROOT, 'public', 'vo');
const DEFAULT_MODEL = 'eleven_multilingual_v2';

const die = (msg) => {
	console.error(`✗ ${msg}`);
	process.exit(1);
};

const readJson = (file, fallback) => {
	if (!existsSync(file)) return fallback;
	try {
		return JSON.parse(readFileSync(file, 'utf8'));
	} catch {
		die(`${file} 不是合法的 JSON`);
	}
};

const getKey = () => {
	if (process.env.ELEVENLABS_API_KEY) return process.env.ELEVENLABS_API_KEY.trim();
	if (process.platform === 'darwin') {
		try {
			const out = execFileSync('security', ['find-generic-password', '-s', 'ELEVENLABS_API_KEY', '-w'], {
				stdio: ['ignore', 'pipe', 'ignore'],
			});
			const key = out.toString().trim();
			if (key) return key;
		} catch {
			// 鑰匙圈裡沒有，往下報錯
		}
	}
	die(
		'找不到 ElevenLabs 金鑰。請自己在終端機設定（不要貼給 AI）：\n' +
			'  Mac：security add-generic-password -U -a "$USER" -s ELEVENLABS_API_KEY -w\n' +
			'  Windows：重跑安裝腳本，在 ElevenLabs 那一步輸入金鑰',
	);
};

const api = async (path, init = {}) => {
	const res = await fetch(`${BASE}${path}`, {
		...init,
		headers: {'xi-api-key': getKey(), 'content-type': 'application/json', ...(init.headers || {})},
	});
	if (!res.ok) {
		let detail = '';
		try {
			const body = await res.json();
			detail = body?.detail?.message || body?.detail?.status || JSON.stringify(body).slice(0, 200);
		} catch {
			// 回應不是 JSON
		}
		if (res.status === 401) die('ElevenLabs 不接受這把金鑰（401）。請確認金鑰正確、沒有過期。');
		die(`ElevenLabs 回應 ${res.status}：${detail}`);
	}
	return res.json();
};

const arg = (name) => {
	const i = process.argv.indexOf(`--${name}`);
	return i > -1 ? process.argv[i + 1] : undefined;
};
const flag = (name) => process.argv.includes(`--${name}`);

const voices = async () => {
	const data = await api('/v1/voices');
	for (const v of data.voices || []) {
		const labels = Object.values(v.labels || {}).join('、');
		console.log(`${v.voice_id}  ${v.name}${labels ? `（${labels}）` : ''}`);
	}
	console.log('\n選好之後把 voiceId 寫進 vo.config.json，例如：{"voiceId": "上面那串", "model": "' + DEFAULT_MODEL + '"}');
};

const usage = async () => {
	const s = await api('/v1/user/subscription');
	const left = (s.character_limit ?? 0) - (s.character_count ?? 0);
	console.log(`方案：${s.tier ?? '不明'}　已用 ${s.character_count ?? '?'} ／ ${s.character_limit ?? '?'} 字元　剩 ${left}`);
};

const sayOne = async ({id, text, voice, model, force}, manifest, config) => {
	if (!id || !/^[A-Za-z0-9_-]+$/.test(id)) die(`id 只能用英數、底線、連字號：${id}`);
	if (!text || !text.trim()) die(`${id} 沒有要唸的字`);
	const voiceId = voice || config.voiceId || process.env.ELEVENLABS_VOICE_ID;
	if (!voiceId) die('還沒選聲音。先跑 node scripts/tts.mjs voices，再把 voiceId 寫進 vo.config.json');
	const modelId = model || config.model || DEFAULT_MODEL;
	const hash = createHash('sha256').update(`${voiceId}|${modelId}|${text}`).digest('hex').slice(0, 16);
	const file = `vo/${id}.mp3`;

	const old = manifest[id];
	if (!force && old && old.hash === hash && existsSync(join(ROOT, 'public', file))) {
		console.log(`- ${id}：文字沒變，沿用舊檔（${old.duration.toFixed(2)} 秒），不扣額度`);
		return;
	}

	console.log(`… ${id}：送出 ${[...text].length} 個字元`);
	const data = await api(`/v1/text-to-speech/${encodeURIComponent(voiceId)}/with-timestamps?output_format=mp3_44100_128`, {
		method: 'POST',
		body: JSON.stringify({text, model_id: modelId}),
	});
	if (!data.audio_base64) die(`${id}：回應裡沒有音檔`);
	mkdirSync(OUT_DIR, {recursive: true});
	writeFileSync(join(ROOT, 'public', file), Buffer.from(data.audio_base64, 'base64'));

	const al = data.alignment || data.normalized_alignment || {};
	const chars = al.characters || [];
	const starts = al.character_start_times_seconds || [];
	const ends = al.character_end_times_seconds || [];
	let duration = ends.length ? ends[ends.length - 1] : 0;
	if (!duration) {
		try {
			duration = Number(
				execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', join(ROOT, 'public', file)])
					.toString()
					.trim(),
			);
		} catch {
			die(`${id}：量不到音檔長度（沒有時間資料，也跑不了 ffprobe）`);
		}
	}

	manifest[id] = {
		file,
		duration: Math.round(duration * 1000) / 1000,
		text,
		hash,
		chars,
		starts: starts.map((n) => Math.round(n * 1000) / 1000),
	};
	console.log(`✓ ${id}：${manifest[id].duration.toFixed(2)} 秒 → public/${file}`);
};

const main = async () => {
	const cmd = process.argv[2];
	if (cmd === 'voices') return voices();
	if (cmd === 'usage') return usage();

	const manifest = readJson(MANIFEST, {});
	const config = readJson(CONFIG, {});
	const common = {voice: arg('voice'), model: arg('model'), force: flag('force')};

	if (cmd === 'say') {
		await sayOne({id: arg('id'), text: arg('text'), ...common}, manifest, config);
	} else if (cmd === 'batch') {
		const file = process.argv[3];
		if (!file) die('用法：node scripts/tts.mjs batch script.json');
		const list = readJson(file, null);
		if (!Array.isArray(list)) die(`${file} 要是陣列：[{"id":"s1","text":"…"}]`);
		const total = list.reduce((n, x) => n + [...(x.text || '')].length, 0);
		console.log(`共 ${list.length} 段、${total} 個字元（文字沒變的段落不會重配、不扣額度）`);
		for (const item of list) {
			await sayOne({...item, ...common}, manifest, config);
			writeFileSync(MANIFEST, JSON.stringify(manifest, null, '\t') + '\n');
		}
	} else {
		console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 12).join('\n').replace(/^\/\/ ?/gm, ''));
		process.exit(cmd ? 1 : 0);
	}
	writeFileSync(MANIFEST, JSON.stringify(manifest, null, '\t') + '\n');
};

main().catch((e) => die(e?.message || String(e)));
