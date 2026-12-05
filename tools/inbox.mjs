// Moves uploads from inbox/ to tracks/<Yandex ID>.mp3. Run by .github/workflows/inbox.yml.
//
// An upload is inbox/<key>.mp3 with inbox/<key>.json: {"artist": "...", "title": "...", "id": "<ID or track link>"}.
// For each one it writes results/<key>.json, which the uploader page waits for:
//   {"ok": true, "id", "title", "artists", "album", "hidden", "replaced"}
//   {"ok": false, "reason": "choose", "candidates": [...]}   several tracks fit: the page asks which
//   {"ok": false, "reason": "notfound" | "badid" | "nofile" | "notmp3" | "error", "message"}
// Yandex answers GitHub's servers with 451, so Yandex is asked through the project's proxy (see
// yandex.mjs). Without it the uploader must give the ID, which then goes in unchecked.
// An upload that needs a choice or an ID stays in inbox/ until the page writes one into its json.
import fs from 'node:fs';
import path from 'node:path';
import {find, choose, track, idFrom, reachable} from './yandex.mjs';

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
    let pick;
    const given = idFrom(meta.id);
    if (meta.id && !given) { write(key, {ok: false, reason: 'badid', message: 'Это не ID и не ссылка на трек Яндекса'}); continue; }
    if (!reachable) {
      if (!given) { write(key, {ok: false, reason: 'badid', message: 'Поиск в Яндексе сейчас недоступен — укажите ID или ссылку на трек'}); continue; }
      pick = {id: given, title: String(meta.title || '').slice(0, 200), artists: String(meta.artist || '').slice(0, 200)};
    } else if (given) {
      pick = await track(given);
      if (!pick) { write(key, {ok: false, reason: 'badid', message: `В Яндексе нет трека с ID ${given}`}); continue; }
    } else {
      const list = await find(meta.artist || '', meta.title || '');
      if (!list.length) { write(key, {ok: false, reason: 'notfound', message: 'В Яндексе не нашлось такого трека, даже среди скрытых. Укажите ID или ссылку.'}); continue; }
      const c = choose(list, meta.title || '');
      if (!c.pick) { write(key, {ok: false, reason: 'choose', candidates: c.candidates}); continue; }
      pick = c.pick;
    }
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
fs.writeFileSync(at('.inbox-message'), done.length ? 'Добавлено: ' + done.join('; ') : 'Входящие: нужен выбор или ID');
console.log(done.length ? done.join('\n') : 'Ничего не добавлено');
