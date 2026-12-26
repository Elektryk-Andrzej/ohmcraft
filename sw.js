// Keeps a copy of the game in the browser, so it also opens without the internet.
// The page itself always comes from the network when there is one: a new version is never held back.
const CACHE = 'ohmcraft';
// A server may answer with "Vary", and then a copy would not match its own address
const ANY = { ignoreVary: true };
const HOME = new URL('./', self.location).href;

const isHome = (url) => [HOME, `${HOME}index.html`].includes(url.replace(/[?#].*$/, ''));

/** Everything a page or a style sheet names: scripts, styles and the fonts really used on screens */
const namesIn = (text, base) => [...text.matchAll(/(?:src|href)="([^"#]+\.(?:js|css|png|webmanifest))"|url\("?([^")]+\.woff2)"?\)/g)].map((m) => new URL(m[1] ?? m[2], base).href).filter((u) => u.startsWith(HOME));

/** Fetches the whole version the page belongs to, then forgets what older versions have left */
async function keep(page) {
  const cache = await caches.open(CACHE);
  const wanted = new Set([HOME]);
  const add = async (url) => {
    if (wanted.has(url)) return;
    wanted.add(url);
    let answer = await cache.match(url, ANY);
    if (!answer) {
      answer = await fetch(url);
      if (!answer.ok) throw new Error(url);
      await cache.put(url, answer.clone());
    }
    if (url.endsWith('.css')) await Promise.all(namesIn(await answer.text(), url).map(add));
  };
  await Promise.all(namesIn(await page.clone().text(), HOME).map(add));
  await cache.put(HOME, page);
  for (const old of await cache.keys()) if (!wanted.has(old.url)) await cache.delete(old);
}

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(fetch(HOME, { cache: 'no-cache' }).then(keep));
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || !request.url.startsWith(HOME)) return;
  if (request.mode === 'navigate') {
    e.respondWith(
      fetch(request).then(
        (page) => {
          // Only the game itself: a picture opened in a tab is a page for the browser too
          if (page.ok && isHome(request.url) && /html/.test(page.headers.get('content-type') ?? '')) e.waitUntil(keep(page.clone()).catch(() => {}));
          return page;
        },
        async () => (isHome(request.url) && (await caches.match(HOME, ANY))) || Response.error()
      )
    );
    return;
  }
  // Names of scripts, styles and fonts carry a mark of their content, so a kept copy is always the right one
  if (request.url.includes('/assets/')) e.respondWith(caches.match(request, ANY).then((kept) => kept ?? fetch(request)));
  else e.respondWith(fetch(request).catch(async () => (await caches.match(request, ANY)) ?? Response.error()));
});
