// Расшифровщик: отдаёт игре файлы из папки game/, которой на сайте нет.
import { list, open, saved } from './lock.js'

const root = new URL('./', self.location.href), game = new URL('game/', root).href, prefix = 'gesture-wreck-'
let ready

async function load() {
  const own = await saved()
  if (!own) throw new Error('нет ключа')
  const files = await list(own.key), name = prefix + own.salt
  for (const old of await caches.keys()) if (old.startsWith(prefix) && old !== name) await caches.delete(old)
  return { ...own, files, cache: await caches.open(name) }
}
const state = () => ready ??= load().catch(e => { ready = undefined; throw e })

async function answer(request) {
  const url = new URL(request.url), home = Response.redirect(root.href)
  try {
    if (request.mode === 'navigate') {
      // Вышла новая сборка или сменился пароль: войти надо заново.
      const meta = await fetch(new URL('meta.json', root), { cache: 'no-store' }).then(r => r.json()).catch(() => undefined)
      if (meta && meta.salt !== (await saved())?.salt) { ready = undefined; return home }
      if (meta && ready && (await state()).salt !== meta.salt) ready = undefined
    }
    const { key, files, cache } = await state(), path = decodeURIComponent(url.href.slice(game.length).split(/[?#]/)[0]) || 'index.html', file = files[path]
    if (!file) return new Response('', { status: 404 })
    const headers = { 'content-type': file.type, 'cache-control': 'no-store' }
    if (request.method === 'HEAD') return new Response(null, { headers })
    const from = new URL(`data/${file.id}.bin`, root).href
    let hit = await cache.match(from)
    if (!hit) {
      hit = await fetch(from)
      if (!hit.ok) return new Response('', { status: 502 })
      // Места может не хватить: тогда просто скачаем ещё раз.
      await cache.put(from, hit.clone()).catch(() => {})
    }
    const plain = await open(key, await hit.arrayBuffer())
    return new Response(file.zip ? new Blob([plain]).stream().pipeThrough(new DecompressionStream('gzip')) : plain, { headers })
  } catch { return request.mode === 'navigate' ? home : new Response('', { status: 503 }) }
}

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', e => { if (e.request.url.startsWith(game)) e.respondWith(answer(e.request)) })
