import { readdirSync, writeFileSync } from 'node:fs'
const assets = [
  '/',
  ...readdirSync('dist', { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && f.name !== 'sw.js' && !/asyncify|jsep/.test(f.name))
    .map((f) => f.parentPath.slice(4) + '/' + f.name),
]
writeFileSync(
  'dist/sw.js',
  `
const version='quiz-${Date.now()}'
const assets=${JSON.stringify(assets)}
self.oninstall=e=>e.waitUntil(caches.open(version).then(c=>c.addAll(assets)).then(()=>self.skipWaiting()))
self.onactivate=e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith("quiz-")&&k!==version).map(k=>caches.delete(k)))).then(()=>clients.claim()))
self.onfetch=e=>{
 const url=new URL(e.request.url)
 if(url.origin===location.origin && assets.includes(url.pathname))e.respondWith(caches.match(url.pathname).then(hit=>hit||fetch(e.request)))
}`,
)
