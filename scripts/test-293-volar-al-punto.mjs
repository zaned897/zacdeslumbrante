// Pruebas en el navegador de #293: tocar un punto que no es edificio acerca la cámara y lo centra antes
// de abrir su tarjeta (con «reducir movimiento», salta), y la ayuda de gestos sale solo la primera vez.
// Uso:  node --test scripts/test-293-volar-al-punto.mjs
// Necesita la app levantada en BASE_URL (por omisión http://localhost:3000; p. ej.
// `bun run build && NODE_ENV=production bun run start`) y Playwright, que no está en package.json:
// npm install --no-save playwright && npx playwright install chromium. Sin la app, se salta.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { describe, test } from 'node:test';

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const CATEDRAL = 'Catedral Basílica de Zacatecas';
/** Plaza de nivel 2 (no es edificio): desde la vista de inicio queda fuera de cuadro y sin nombre. */
const JARDIN = 'Jardín Independencia';
const TELEFERICO = 'Teleférico de Zacatecas';
const HELP = 'Para moverte por la ciudad';
const GESTURES_KEY = 'zacatecas_gestos_vistos_v1';
/** Distancia (px) al centro del lienzo que cuenta como centrado. */
const CENTERED_PX = 30;

/** ¿Hay ciudad en BASE? */
async function serverUp() {
  try {
    return (await fetch(BASE, { signal: AbortSignal.timeout(3000) })).ok;
  } catch {
    return false;
  }
}

const browserSkip = (await serverUp()) ? false : `sin servidor en ${BASE}`;

describe('navegador', { skip: browserSkip, timeout: 900_000 }, () => {
  async function loadPlaywright() {
    try {
      return await import('playwright');
    } catch {
      // Instalado de forma global (NODE_PATH).
      return createRequire(import.meta.url)('playwright');
    }
  }

  async function launch() {
    const { chromium } = await loadPlaywright();
    return chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  }

  /**
   * Abre la ciudad (390 px por omisión) y devuelve la página y sus errores. `seen`: la ayuda de gestos ya
   * salió antes; `welcome`: con la bienvenida encima; `noStorage`: leer o escribir la marca de la ayuda
   * lanza error, como en modo privado estricto; `touch`: celular con pantalla táctil; `hold`: la ayuda no
   * se cierra sola (su espera de 3 s se alarga), para probar que el primer gesto la cierra.
   */
  async function openCity(browser, { reducedMotion = 'no-preference', seen = true, welcome = false, noStorage = false, touch = false, hold = false, viewport = { width: 390, height: 844 } } = {}) {
    const context = await browser.newContext({ viewport, reducedMotion, ...(touch ? { isMobile: true, hasTouch: true } : {}) });
    await context.addInitScript(({ seen, welcome, noStorage, hold, key, help }) => {
      if (!welcome) localStorage.setItem('zacatecas_onboarded_v1', '1');
      localStorage.setItem('zacatecas_lang', 'es');
      if (seen) localStorage.setItem(key, '1');
      if (hold) {
        const wait = window.setTimeout.bind(window);
        window.setTimeout = (fn, ms, ...args) => wait(fn, ms === 3000 ? 600_000 : ms, ...args);
      }
      if (noStorage) {
        const { getItem, setItem } = Storage.prototype;
        Storage.prototype.getItem = function (k) {
          if (k === key) throw new Error('almacenamiento bloqueado');
          return getItem.call(this, k);
        };
        Storage.prototype.setItem = function (k, v) {
          if (k === key) throw new Error('almacenamiento bloqueado');
          return setItem.call(this, k, v);
        };
      }
      // Bitácora de la ayuda: cuándo sale (con su texto y si recibe toques) y cuándo se va. El lienzo de
      // prueba, sin GPU, es lento: la ayuda puede irse antes de que la prueba alcance a leerla.
      window.__help = [];
      new MutationObserver(() => {
        const el = [...document.querySelectorAll('[role="status"]')].find((e) => e.textContent?.includes(help));
        const last = window.__help[window.__help.length - 1];
        if (Boolean(el) === Boolean(last?.on)) return;
        window.__help.push(el ? { on: true, at: performance.now(), text: el.textContent, pointerEvents: getComputedStyle(el).pointerEvents } : { on: false, at: performance.now() });
      }).observe(document, { childList: true, subtree: true });
    }, { seen, welcome, noStorage, hold, key: GESTURES_KEY, help: HELP });
    const page = await context.newPage();
    const problems = [];
    page.on('pageerror', (e) => problems.push(e.message));
    await page.goto(`${BASE}/?${welcome ? '' : 'sinbienvenida&'}temporada=ninguna&hora=dia#3d`, { waitUntil: 'domcontentloaded', timeout: 120_000 });
    await page.getByRole('button', { name: CATEDRAL }).first().waitFor({ state: 'attached', timeout: 120_000 });
    return { context, page, problems };
  }

  const helpShown = (page) => page.evaluate(() => window.__help.some((h) => h.on));
  /** Espera a que salga la ayuda y devuelve lo que se anotó al salir. */
  async function helpAppears(page) {
    await page.waitForFunction(() => window.__help.some((h) => h.on), null, { timeout: 60_000 });
    return page.evaluate(() => window.__help.find((h) => h.on));
  }
  /** Espera a que se vaya y devuelve cuánto estuvo a la vista (ms). */
  async function helpLeaves(page, timeout = 15_000) {
    // La bitácora alterna: sale, se va, sale...
    await page.waitForFunction(() => window.__help.length >= 2, null, { timeout });
    return page.evaluate(() => window.__help[1].at - window.__help[0].at);
  }

  /**
   * Dónde pone el motor el marcador de `name` respecto al centro del lienzo (lo que escribe CSS2DRenderer
   * en su transform; el rectángulo del botón puede ir un cuadro atrás), y si lleva su nombre a la vista.
   */
  const where = (page, name) =>
    page.evaluate((name) => {
      const b = document.querySelector(`button[aria-label="${name}"]`);
      const c = document.querySelector('canvas');
      const m = /translate\(([-\d.]+)px,\s*([-\d.]+)px\)/.exec(b.style.transform);
      const x = Number(m?.[1]);
      const y = Number(m?.[2]);
      const label = b.querySelector('b');
      return {
        x,
        y,
        off: Math.hypot(x - c.clientWidth / 2, y - c.clientHeight / 2),
        named: b.style.display !== 'none' && Boolean(label) && getComputedStyle(label).visibility !== 'hidden',
      };
    }, name);

  /** Sigue al marcador cuadro a cuadro hasta que sale su tarjeta: cuánto falta al centro en cada uno. */
  const track = (page, name) =>
    page.evaluate((name) => {
      window.__frames = [];
      const start = performance.now();
      const loop = () => {
        const b = document.querySelector(`button[aria-label="${name}"]`);
        const c = document.querySelector('canvas');
        const m = /translate\(([-\d.]+)px,\s*([-\d.]+)px\)/.exec(b.style.transform);
        const card = [...document.querySelectorAll('h3')].some((h) => h.textContent?.includes(name));
        const off = Math.hypot(Number(m?.[1]) - c.clientWidth / 2, Number(m?.[2]) - c.clientHeight / 2);
        window.__frames.push({ t: performance.now() - start, off, card });
        if (!card && performance.now() - start < 15_000) requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    }, name);
  const frames = (page) => page.evaluate(() => window.__frames);

  /** Toca el marcador de `name` (aunque el acomodo de letreros lo tenga oculto) y espera su tarjeta. */
  async function tap(page, name) {
    await track(page, name);
    await page.locator(`button[aria-label="${name}"]`).first().dispatchEvent('click');
    await page.locator('h3', { hasText: name }).waitFor({ timeout: 20_000 });
    // El seguimiento anota la tarjeta en su siguiente cuadro.
    await page.waitForFunction(() => window.__frames.some((f) => f.card), null, { timeout: 10_000 });
    return frames(page);
  }

  /**
   * Con la tarjeta de `name` abierta: a cuántos px queda su marcador del centro de lo que la tarjeta deja
   * libre (el motor corre la vista hacia ahí, como en Map3DView) y si la tarjeta lo tapa.
   */
  const clearOfCard = (page, name) =>
    page.evaluate((name) => {
      const b = document.querySelector(`button[aria-label="${name}"]`);
      const m = /translate\(([-\d.]+)px,\s*([-\d.]+)px\)/.exec(b.style.transform);
      const x = Number(m?.[1]);
      const y = Number(m?.[2]);
      const box = document.querySelector('canvas').getBoundingClientRect();
      const card = [...document.querySelectorAll('h3')].find((h) => h.textContent?.includes(name)).closest('.glass-sheet').getBoundingClientRect();
      const inset = card.width < box.width / 2 ? { bottom: 0, right: box.right - card.left } : { bottom: box.bottom - card.top, right: 0 };
      const gap = Math.hypot(x - (box.width - inset.right) / 2, y - (box.height - inset.bottom) / 2);
      const covered = x >= card.left - box.left && x <= card.right - box.left && y >= card.top - box.top && y <= card.bottom - box.top;
      return { gap: Math.round(gap), covered };
    }, name);

  /** Un punto libre del lienzo, lejos de marcadores y botones. */
  const freeSpot = (page) =>
    page.evaluate(() => {
      for (let y = 160; y < innerHeight - 200; y += 10) {
        for (let x = 40; x < innerWidth - 100; x += 15) {
          if (document.elementFromPoint(x, y)?.tagName === 'CANVAS') return { x, y };
        }
      }
      return null;
    });

  test('criterio: tocar un punto lejano lo acerca y lo centra antes de abrir la tarjeta', async () => {
    const browser = await launch();
    try {
      const { page, problems } = await openCity(browser);
      // Las capas diferidas (vegetación, tren, teleférico) cargan tras el primer cuadro.
      await page.waitForTimeout(8000);
      const before = await where(page, JARDIN);
      assert.ok(before.off > 150, `el jardín ya estaba cerca del centro: ${JSON.stringify(before)}`);
      assert.equal(before.named, false, 'de lejos el jardín (nivel 2) no lleva nombre');

      const list = await tap(page, JARDIN);
      const shown = list.find((f) => f.card);
      const flight = list.filter((f) => !f.card);
      // Hubo vuelo (~1 s): varios cuadros a medio camino, sin tarjeta.
      const onTheWay = flight.filter((f) => f.off > CENTERED_PX && f.off < before.off - 20);
      assert.ok(onTheWay.length >= 3, `cuadros a medio camino: ${onTheWay.length}`);
      // La cámara llegó antes de que saliera la tarjeta: el punto ya estaba al centro.
      assert.ok(flight.some((f) => f.off < CENTERED_PX), `sin tarjeta, el punto no llegó al centro: ${Math.round(Math.min(...flight.map((f) => f.off)))} px`);
      assert.ok(shown.t >= 900, `la tarjeta salió a los ${Math.round(shown.t)} ms, antes de terminar el vuelo`);
      // Luego la vista se corre para que la tarjeta no lo tape, como con un edificio (#334).
      await page.waitForTimeout(1500);
      const after = await clearOfCard(page, JARDIN);
      assert.ok(after.gap < CENTERED_PX, `el jardín quedó a ${after.gap} px del centro de lo que deja libre la tarjeta`);
      assert.equal(after.covered, false, 'la tarjeta tapa el jardín');
      assert.equal((await where(page, JARDIN)).named, true, 'de cerca el jardín lleva su nombre');
      // Con la ✕ la vista vuelve: el punto regresa al centro del lienzo.
      await page.getByRole('button', { name: 'Cerrar' }).first().dispatchEvent('click');
      await page.waitForTimeout(1500);
      const closed = await where(page, JARDIN);
      assert.ok(closed.off < CENTERED_PX, `al cerrar, el jardín quedó a ${Math.round(closed.off)} px del centro`);

      // El teleférico tampoco es edificio: vuela, y su tarjeta, más alta, tampoco lo tapa.
      const cable = (await tap(page, TELEFERICO)).filter((f) => !f.card);
      assert.ok(cable.some((f) => f.off < CENTERED_PX), 'sin tarjeta, el teleférico no llegó al centro');
      await page.waitForTimeout(1500);
      const cableAfter = await clearOfCard(page, TELEFERICO);
      assert.ok(cableAfter.gap < CENTERED_PX, `el teleférico quedó a ${cableAfter.gap} px del centro de lo libre`);
      assert.equal(cableAfter.covered, false, 'la tarjeta tapa el teleférico');
      // Arrastrar el mapa con el mouse y soltar sobre el suelo no cierra su tarjeta; tocar fuera sí, como
      // con un edificio.
      const grab = await freeSpot(page);
      assert.ok(grab, 'un punto libre del lienzo');
      await page.mouse.move(grab.x, grab.y);
      await page.mouse.down();
      await page.mouse.move(grab.x + 60, grab.y + 20, { steps: 5 });
      await page.mouse.up();
      await page.waitForTimeout(800);
      assert.equal(await page.locator('h3', { hasText: TELEFERICO }).count(), 1, 'arrastrar el mapa cerró la tarjeta del teleférico');
      const spot = await freeSpot(page);
      assert.ok(spot, 'un punto libre del lienzo');
      await page.mouse.click(spot.x, spot.y);
      await page.locator('h3', { hasText: TELEFERICO }).waitFor({ state: 'detached', timeout: 5000 });
      assert.deepEqual(problems, []);
    } finally {
      await browser.close();
    }
  });

  test('criterio: con «reducir movimiento» el punto salta, sin vuelo', async () => {
    const browser = await launch();
    try {
      const { page, problems } = await openCity(browser, { reducedMotion: 'reduce' });
      await page.waitForTimeout(8000);
      const before = await where(page, JARDIN);
      const list = await tap(page, JARDIN);
      // Antes de la tarjeta, ningún cuadro a medio camino: o donde estaba o ya centrado.
      const onTheWay = list.filter((f) => !f.card && f.off > CENTERED_PX && f.off < before.off - 20);
      assert.deepEqual(onTheWay, [], 'hubo cuadros de vuelo');
      const shown = list.find((f) => f.card);
      assert.ok(shown.t < 900, `la tarjeta tardó ${Math.round(shown.t)} ms`);
      // La vista se corre sin animación y la tarjeta no lo tapa.
      await page.waitForTimeout(1000);
      const after = await clearOfCard(page, JARDIN);
      assert.ok(after.gap < CENTERED_PX, `el jardín quedó a ${after.gap} px del centro de lo que deja libre la tarjeta`);
      assert.equal(after.covered, false, 'la tarjeta tapa el jardín');
      assert.deepEqual(problems, []);
    } finally {
      await browser.close();
    }
  });

  test('criterio: la ayuda de gestos sale solo la primera vez, se cierra sola y no recibe toques', async () => {
    const browser = await launch();
    try {
      const { page, problems } = await openCity(browser, { seen: false });
      const shown = await helpAppears(page);
      // No tapa la vista: es un velo que deja pasar los toques al mapa.
      assert.equal(shown.pointerEvents, 'none');
      // Unos 3 s; el lienzo de prueba (sin GPU) atrasa los temporizadores.
      const lasted = await helpLeaves(page);
      assert.ok(lasted >= 2900, `duró ${Math.round(lasted)} ms`);

      // Otra visita: ya no sale.
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.getByRole('button', { name: CATEDRAL }).first().waitFor({ state: 'attached', timeout: 120_000 });
      await page.waitForTimeout(6000);
      assert.equal(await helpShown(page), false, 'la ayuda salió otra vez');
      assert.deepEqual(problems, []);
    } finally {
      await browser.close();
    }
  });

  test('criterio: el primer gesto cierra la ayuda y mueve el mapa', async () => {
    const browser = await launch();
    try {
      // Sin cierre a los 3 s: si se va, fue por el arrastre.
      const { page } = await openCity(browser, { seen: false, hold: true });
      await helpAppears(page);
      const spot = await freeSpot(page);
      assert.ok(spot, 'un punto libre del lienzo');
      const before = await where(page, CATEDRAL);
      await page.mouse.move(spot.x, spot.y);
      await page.mouse.down();
      await page.mouse.move(spot.x + 70, spot.y + 30, { steps: 5 });
      await page.mouse.up();
      await helpLeaves(page, 3000);
      await page.waitForTimeout(800);
      const after = await where(page, CATEDRAL);
      assert.ok(Math.hypot(after.x - before.x, after.y - before.y) > 20, 'el arrastre no movió el mapa');
    } finally {
      await browser.close();
    }
  });

  test('criterio: con la bienvenida encima la ayuda espera; sin almacenamiento sale una vez por visita y sin errores', async () => {
    const browser = await launch();
    try {
      // La bienvenida tapa la ciudad: la ayuda no se gasta detrás de ella.
      const welcome = await openCity(browser, { seen: false, welcome: true });
      await welcome.page.waitForTimeout(6000);
      assert.equal(await helpShown(welcome.page), false, 'la ayuda salió detrás de la bienvenida');
      await welcome.page.getByRole('button', { name: 'Saltar' }).click();
      await helpAppears(welcome.page);
      await welcome.context.close();

      // Sin poder guardar la marca: sale, se va, y al volver a la ciudad en la misma visita no repite.
      const { page, problems } = await openCity(browser, { seen: false, noStorage: true });
      await helpAppears(page);
      await helpLeaves(page);
      await page.getByRole('button', { name: 'Mascota' }).first().click();
      await page.getByRole('button', { name: 'Ciudad 3D' }).first().click();
      await page.getByRole('button', { name: CATEDRAL }).first().waitFor({ state: 'attached', timeout: 120_000 });
      await page.waitForTimeout(6000);
      assert.equal((await page.evaluate(() => window.__help)).filter((h) => h.on).length, 1, 'la ayuda salió dos veces');
      assert.deepEqual(problems, []);
    } finally {
      await browser.close();
    }
  });

  test('la ayuda habla de mouse en escritorio y de dedos en celular', async () => {
    const browser = await launch();
    try {
      const desk = await openCity(browser, { seen: false, viewport: { width: 1440, height: 900 } });
      const deskText = (await helpAppears(desk.page)).text;
      for (const words of ['Arrastra con clic izquierdo', 'Arrastra con clic derecho', 'Gira la rueda', 'haz clic para cerrar']) {
        assert.ok(deskText.includes(words), `escritorio sin «${words}»: ${deskText}`);
      }
      await desk.context.close();

      const phone = await openCity(browser, { seen: false, touch: true });
      const phoneText = (await helpAppears(phone.page)).text;
      for (const words of ['Arrastra con un dedo', 'Dos dedos', 'Pellizca', 'toca para cerrar']) {
        assert.ok(phoneText.includes(words), `celular sin «${words}»: ${phoneText}`);
      }
    } finally {
      await browser.close();
    }
  });
});
