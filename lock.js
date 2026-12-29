// Общее для страницы пароля и расшифровщика. Сам пароль не хранится: в браузере лежит ключ, который нельзя прочитать.
const bytes = text => Uint8Array.from(atob(text), c => c.charCodeAt(0))

export async function derive(word, { salt, rounds }) {
  const raw = await crypto.subtle.importKey('raw', new TextEncoder().encode(word.normalize('NFC')), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes(salt), iterations: rounds }, raw, { name: 'AES-GCM', length: 256 }, false, ['decrypt'])
}

// Первые 12 байт файла — начальный вектор.
export const open = (key, data) => crypto.subtle.decrypt({ name: 'AES-GCM', iv: data.slice(0, 12) }, key, data.slice(12))

export async function list(key) {
  const data = await (await fetch('data/list.bin', { cache: 'no-store' })).arrayBuffer()
  return JSON.parse(new TextDecoder().decode(await open(key, data)))
}
export const check = async key => !!await list(key)

const base = () => new Promise((ok, no) => {
  const r = indexedDB.open('gesture-wreck-gate', 1)
  r.onupgradeneeded = () => r.result.createObjectStore('key')
  r.onsuccess = () => ok(r.result)
  r.onerror = () => no(r.error)
})
async function store(mode, act) {
  const db = await base()
  try {
    return await new Promise((ok, no) => { const t = db.transaction('key', mode), r = act(t.objectStore('key')); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error) })
  } finally { db.close() }
}
export const saved = () => store('readonly', s => s.get('key'))
export const keep = value => store('readwrite', s => s.put(value, 'key'))
export const forget = () => store('readwrite', s => s.delete('key'))
