// Moves uploads from inbox/ to tracks/<Yandex ID>.mp3. Run by .github/workflows/inbox.yml.
//
// An upload is inbox/<key>.mp3 with inbox/<key>.json: {"artist": "...", "title": "...", "id": "<ID or track link>"}.
// For each one it writes results/<key>.json, which the uploader page waits for:
//   {"ok": true, "id", "title", "artists", "replaced"}
//   {"ok": false, "reason": "badid" | "nofile" | "notmp3" | "error", "message"}
// Yandex answers GitHub's servers with 451, so nothing here asks Yandex: the ID comes from the uploader.
// An upload without a usable ID stays in inbox/ until the page writes one into its json.
import fs from 'node:fs';
import path from 'node:path';
import {idFrom} from './yandex.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const KEY = /^[a-z0-9-]{6,64}$/;
const WEEK = 7 * 24 * 60 * 60 * 1000;
const at = (...p) => path.join(ROOT, ...p);
const write = (key, value) => fs.writeFileSync(at('results', key + '.json'), JSON.stringify({...value, at: new Date().toISOString()}, null, 2) + '\n');
const done = [];

for (const name of fs.readdirSync(at('inbox')).filter(n => n.endsWith('.json')).sort()) {
  const key = name.slice(0, -5);
  if (!KEY.test(key)) continue;
  const mp3 = at('inbox', key + '.mp3');
  let meta;
  try { meta = JSON.parse(fs.readFileSync(at('inbox', name), 'utf8')); } catch { meta = {}; }
  if (!fs.existsSync(mp3)) { write(key, {ok: false, reason: 'nofile', message: 'Файл не дошёл до репозитория'}); fs.rmSync(at('inbox', name)); continue; }
  const head = Buffer.alloc(4); const fd = fs.openSync(mp3, 'r'); fs.readSync(fd, head, 0, 4, 0); fs.closeSync(fd);
  if (!(head.toString('latin1', 0, 3) === 'ID3' || (head[0] === 0xff && (head[1] & 0xe0) === 0xe0))) {
    write(key, {ok: false, reason: 'notmp3', message: 'Это не MP3-файл'}); fs.rmSync(mp3); fs.rmSync(at('inbox', name)); continue;
  }
  try {
    const given = idFrom(meta.id);
    if (!given) { write(key, {ok: false, reason: 'badid', message: meta.id ? 'Это не ID и не ссылка на трек Яндекса' : 'Укажите ID или ссылку на трек в Яндексе'}); continue; }
    const pick = {id: given, title: String(meta.title || '').slice(0, 200), artists: String(meta.artist || '').slice(0, 200)};
    const target = at('tracks', pick.id + '.mp3');
    const replaced = fs.existsSync(target);
    fs.renameSync(mp3, target);
    fs.rmSync(at('inbox', name));
    write(key, {ok: true, ...pick, replaced});
    done.push(`${pick.artists} — ${pick.title} (${pick.id})`);
  } catch (e) {
    write(key, {ok: false, reason: 'error', message: String(e.message || e).slice(0, 300)});
  }
}

// Uploads nobody finished within a week, and old results, are dropped.
const now = Date.now();
for (const dir of ['inbox', 'results']) {
  for (const n of fs.readdirSync(at(dir))) {
    if (n === '.gitkeep') continue;
    if (now - fs.statSync(at(dir, n)).mtimeMs > WEEK) fs.rmSync(at(dir, n));
  }
}
fs.writeFileSync(at('.inbox-message'), done.length ? 'Добавлено: ' + done.join('; ') : 'Входящие: нужен ID');
console.log(done.length ? done.join('\n') : 'Ничего не добавлено');
