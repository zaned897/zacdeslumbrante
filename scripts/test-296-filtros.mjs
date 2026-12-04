// Pruebas en el navegador de #296: filtros por intención en la ciudad 3D. Las de la lógica (qué deja
// cada filtro y el encuadre de respaldo) están en src/scene3d/intentFilters.test.ts y corren en CI.
// Uso:  node --test scripts/test-296-filtros.mjs
// Necesita la app levantada en BASE_URL (por omisión http://localhost:3000; p. ej.
// `bun run build && NODE_ENV=production bun run start`) y Playwright, que no está en package.json:
// npm install --no-save playwright && npx playwright install chromium. Sin la app, se salta.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { describe, test } from 'node:test';

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const CATEDRAL = 'Catedral Basílica de Zacatecas';
/** Un evento de hoy en la Catedral, como lo manda `GET /api/py/events` (#160). */
const EVENTS_TODAY = {
  date: '2026-12-05',
  town: null,
  events: [
    {
      id: 'prueba-296', kind: 'event', name: { es: 'Concierto de prueba', en: 'Test concert' }, start: '2026-12-05', end: '2026-12-05',
      seasonId: null, placeId: 'catedral-zacatecas', provisional: true, sourceUrl: null, sourceNote: null, _mock: true,
    },
  ],
};

async function serverUp() {
  try {
    return (await fetch(BASE, { signal: AbortSignal.timeout(3000) })).ok;
  } catch {
    return false;
  }
}

const browserSkip = (await serverUp()) ? false : `sin servidor en ${BASE}`;

describe('navegador', { skip: browserSkip, timeout: 900_000 }, () => {
  async function launch() {
    let playwright;
    try {
      playwright = await import('playwright');
    } catch {
      playwright = createRequire(import.meta.url)('playwright');
    }
    return playwright.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  }

  /**
   * Abre la ciudad. `api`: 'eventos' responde `/events` con un evento en la Catedral; 'sin' contesta 503
   * a toda la API Python, como si no estuviera levantada. Google Fonts no se pide (no hay red).
   */
  async function openCity(browser, { width = 390, height = 844, api = 'real' } = {}) {
    const context = await browser.newContext({ viewport: { width, height } });
    await context.addInitScript(() => {
      localStorage.setItem('zacatecas_onboarded_v1', '1');
      localStorage.setItem('zacatecas_lang', 'es');
      localStorage.setItem('zacatecas_gestos_vistos_v1', '1');
    });
    await context.route('https://fonts.googleapis.com/**', (route) => route.fulfill({ status: 200, contentType: 'text/css', body: '' }));
    if (api === 'sin') await context.route('**/api/py/**', (route) => route.fulfill({ status: 503, body: 'sin API' }));
    if (api === 'eventos') {
      await context.route('**/api/py/events**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(EVENTS_TODAY) }));
    }
    const page = await context.newPage();
    const problems = [];
    const consoleErrors = [];
    const requests = [];
    page.on('pageerror', (e) => problems.push(e.message));
    page.on('console', (m) => m.type() === 'error' && consoleErrors.push({ text: m.text(), url: m.location().url }));
    page.on('request', (r) => requests.push(new URL(r.url()).pathname));
    await page.goto(`${BASE}/?sinbienvenida&temporada=ninguna&hora=dia#3d`, { waitUntil: 'domcontentloaded', timeout: 120_000 });
    await page.locator(`button[aria-label="${CATEDRAL}"]`).first().waitFor({ state: 'attached', timeout: 120_000 });
    await page.waitForTimeout(4000);
    return { context, page, problems, consoleErrors, requests };
  }

  const chips = (page) => page.getByRole('group', { name: 'Filtrar la ciudad' });
  const chip = (page, name) => chips(page).getByRole('button', { name, exact: true });

  /** Los marcadores por nivel (#295) con su nombre y si están atenuados. */
  const markers = (page) =>
    page.evaluate(() =>
      [...document.querySelectorAll('button[aria-label]')]
        .filter((b) => b.firstElementChild?.tagName === 'SPAN' && b.querySelector('b'))
        .map((b) => ({ name: b.getAttribute('aria-label'), dimmed: b.firstElementChild.style.opacity === '0.45' })),
    );
  const transformOf = (page, name) => page.locator(`button[aria-label="${name}"]`).first().evaluate((b) => b.style.transform);

  /** Enciende un filtro y devuelve lo que dice su tarjeta y los marcadores que quedan sin atenuar. */
  async function turnOn(page, name) {
    await chip(page, name).click();
    const card = page.getByRole('region', { name });
    await card.waitFor({ timeout: 10_000 });
    // El vuelo dura 2 s; el conteo «en vista» llega al encuadrar.
    await page.waitForTimeout(2600);
    const text = await card.innerText();
    const counts = text.match(/(\d+)(?: DE (\d+))? EN VISTA/i);
    const all = await markers(page);
    return { text, inView: Number(counts?.[1]), total: Number(counts?.[2] ?? counts?.[1]), kept: all.filter((m) => !m.dimmed).map((m) => m.name), all };
  }

  test('criterio: cada filtro deja solo sus lugares, los encuadra y dice cuántos quedan a la vista', async () => {
    const browser = await launch();
    try {
      const { page, problems } = await openCity(browser);
      assert.deepEqual(await chips(page).getByRole('button').allTextContents(), ['Comer', 'Museos', 'Miradores', 'Templos', 'Hoy']);
      const expected = {
        Museos: { has: ['Museo Pedro Coronel', 'Museo Francisco Goitia', 'Museo Zacatecano'], not: [CATEDRAL, 'Parroquia de Santo Domingo'], title: 'Museos del centro' },
        Templos: { has: [CATEDRAL, 'Parroquia de Santo Domingo'], not: ['Museo Pedro Coronel'], title: 'Templos del centro' },
        Miradores: { has: ['Cerro de la Bufa y Santuario del Patrocinio', 'Mirador Paseo de la Bufa'], not: [CATEDRAL], title: 'Miradores' },
        Comer: { has: ['Mercado González Ortega', 'Mercado Genaro Codina'], not: [CATEDRAL, 'Museo Pedro Coronel'], title: 'Dónde comer' },
      };
      for (const [name, want] of Object.entries(expected)) {
        const before = await transformOf(page, CATEDRAL);
        const on = await turnOn(page, name);
        assert.match(on.text, new RegExp(want.title));
        for (const n of want.has) assert.ok(on.kept.includes(n), `${name}: falta ${n}`);
        for (const n of want.not) assert.ok(!on.kept.includes(n), `${name}: sigue ${n}`);
        // Lo que no se atenúa son justo los lugares del filtro que cuenta la tarjeta.
        assert.equal(on.kept.length, on.total, `${name}: ${on.kept.length} sin atenuar y la tarjeta dice ${on.total}`);
        assert.ok(on.inView >= 1 && on.inView <= on.total);
        assert.ok(on.all.filter((m) => m.dimmed).length > 0, `${name}: no se atenuó nada`);
        // La cámara voló a encuadrarlos.
        assert.notEqual(await transformOf(page, CATEDRAL), before, `${name}: la cámara no se movió`);
        assert.equal(await chip(page, name).getAttribute('aria-pressed'), 'true');
      }
      assert.deepEqual(problems, []);
    } finally {
      await browser.close();
    }
  });

  test('criterio: tocar el filtro otra vez regresa a la jerarquía normal', async () => {
    const browser = await launch();
    try {
      const { page, problems } = await openCity(browser);
      const normal = await markers(page);
      assert.equal(normal.filter((m) => m.dimmed).length, 0);
      await turnOn(page, 'Museos');
      await chip(page, 'Museos').click();
      await page.getByRole('region', { name: 'Museos' }).waitFor({ state: 'detached', timeout: 5000 });
      await page.waitForTimeout(800);
      const back = await markers(page);
      assert.deepEqual(back, normal, 'los marcadores no regresaron como estaban');
      assert.equal(await chip(page, 'Museos').getAttribute('aria-pressed'), 'false');
      assert.deepEqual(problems, []);
    } finally {
      await browser.close();
    }
  });

  test('«Hoy» deja los lugares de los eventos del día que manda la API y nombra el evento', async () => {
    const browser = await launch();
    try {
      const { page, problems } = await openCity(browser, { api: 'eventos' });
      const on = await turnOn(page, 'Hoy');
      assert.deepEqual(on.kept, [CATEDRAL]);
      assert.match(on.text, /Hoy en Zacatecas\s+Concierto de prueba/);
      assert.match(on.text, /1 EN VISTA/i);
      assert.deepEqual(problems, []);
    } finally {
      await browser.close();
    }
  });

  test('criterio: sin la API Python «Hoy» no sale y los filtros no suman errores ni peticiones', async () => {
    const browser = await launch();
    try {
      const { page, problems, consoleErrors, requests } = await openCity(browser, { api: 'sin' });
      assert.deepEqual(await chips(page).getByRole('button').allTextContents(), ['Comer', 'Museos', 'Miradores', 'Templos']);
      for (const name of ['Comer', 'Museos', 'Miradores', 'Templos']) {
        await turnOn(page, name);
        await chip(page, name).click();
        await page.getByRole('region', { name }).waitFor({ state: 'detached', timeout: 5000 });
      }
      // Los únicos errores son los de siempre: la API que no contesta (capas de antes de #296).
      const other = consoleErrors.filter((e) => !(e.text.includes('Failed to load resource') && e.url.includes('/api/py/')));
      assert.deepEqual(other, []);
      assert.deepEqual(problems, []);
      // «Hoy» reusa la petición del arranque: los filtros no piden los eventos otra vez.
      assert.equal(requests.filter((p) => p === '/api/py/events').length, 1);
    } finally {
      await browser.close();
    }
  });

  test('otro modo quita el filtro y tocar un filtro cierra la tarjeta del lugar', async () => {
    const browser = await launch();
    try {
      const { page, problems } = await openCity(browser);
      // Con la tarjeta de un lugar abierta, el filtro la cierra y pone la suya.
      await page.locator(`button[aria-label="${CATEDRAL}"]`).first().dispatchEvent('click');
      await page.locator('h3', { hasText: CATEDRAL }).waitFor({ timeout: 10_000 });
      await turnOn(page, 'Templos');
      assert.equal(await page.locator('h3', { hasText: CATEDRAL }).count(), 0, 'la tarjeta del lugar sigue abierta');
      // Un recorrido desde la rueda quita los filtros; al acabar no queda ninguno encendido.
      await page.getByRole('button', { name: 'Abrir menú de acciones' }).click();
      await page.getByRole('menuitem', { name: 'Paseo' }).click();
      await page.getByRole('menuitem', { name: 'Callejoneada por el centro' }).click();
      await page.getByText(/Parada 1 de 3/).waitFor({ timeout: 10_000 });
      assert.equal(await chips(page).count(), 0, 'los filtros siguen a la vista en el recorrido');
      await page.getByRole('button', { name: 'Detener' }).click();
      await chips(page).waitFor({ timeout: 5000 });
      assert.equal(await chips(page).getByRole('button', { pressed: true }).count(), 0);
      assert.equal((await markers(page)).filter((m) => m.dimmed).length, 0);
      assert.deepEqual(problems, []);
    } finally {
      await browser.close();
    }
  });

  for (const [width, height] of [[375, 812], [1440, 900]]) {
    test(`${width} px: sin scroll horizontal y nada encimado`, async () => {
      const browser = await launch();
      try {
        const { page, problems } = await openCity(browser, { width, height });
        await turnOn(page, 'Museos');
        const scroll = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
        assert.equal(scroll[0], scroll[1], 'hay scroll horizontal');
        const box = (l) => l.boundingBox();
        const overlap = (a, b) => a && b && a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
        const row = await box(chips(page));
        const card = await box(page.getByRole('region', { name: 'Museos' }));
        const fab = await box(page.getByRole('button', { name: 'Abrir menú de acciones' }));
        const controls = await box(page.getByRole('button', { name: 'Acercar' }).locator('..'));
        const lang = await box(page.getByRole('button', { name: 'Cambiar a Inglés' }));
        assert.ok(row.x >= 0 && row.x + row.width <= width, 'la fila se sale de la pantalla');
        assert.ok(!overlap(row, lang), 'la fila tapa el idioma');
        assert.ok(!overlap(row, controls), 'la fila tapa los controles');
        assert.ok(!overlap(card, fab), 'la tarjeta tapa la rueda');
        assert.ok(!overlap(card, controls), 'la tarjeta tapa los controles');
        assert.deepEqual(problems, []);
      } finally {
        await browser.close();
      }
    });
  }
});
