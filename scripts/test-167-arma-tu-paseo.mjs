// Pruebas en el navegador de #167: la hoja «Arma tu paseo» con el plan del agente (POST /api/py/agent/plan).
// Uso:  node --test scripts/test-167-arma-tu-paseo.mjs
// Necesita la app levantada en BASE_URL (por omisión http://localhost:3000; p. ej. `./scripts/dev.sh`, o
// `bun run build && NODE_ENV=production bun run start` con `bun run dev:py`) y Playwright, que no está en
// package.json: npm install --no-save playwright && npx playwright install chromium. Sin la app, se salta.
// Las paradas salen de la API Python con sus datos de prueba y la hora fija de abajo; «sin API» se simula
// cortando /api/py/agent/plan en el navegador.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { describe, test } from 'node:test';

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const CATEDRAL = 'Catedral Basílica de Zacatecas';
/** Sábado a mediodía en Zacatecas: el plan del agente sale igual en cada corrida. */
const AT = '2026-12-05T12:30:00-06:00';
const PLAZA = { lat: 22.77617, lng: -102.5721 };
const PLAN_PATH = '/api/py/agent/plan';

async function up(url) {
  try {
    return (await fetch(url, { signal: AbortSignal.timeout(3000) })).ok;
  } catch {
    return false;
  }
}

/** Con la web y la API Python detrás de ella (`/api/py/health`). */
const browserSkip = !(await up(BASE)) ? `sin servidor en ${BASE}` : !(await up(`${BASE}/api/py/health`)) ? 'sin la API Python detrás de la web' : false;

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
   * Abre la app a la hora `AT`, con o sin mascota. `hash`: '#3d' (la ciudad, con la tarjeta de la mascota)
   * o '#planes' (sin 3D: más rápido para probar la hoja).
   */
  async function open(browser, { pet = true, hash = '#3d', width = 390, height = 844, colorScheme = 'light' } = {}) {
    const context = await browser.newContext({ viewport: { width, height }, colorScheme, timezoneId: 'America/Mexico_City' });
    await context.addInitScript(
      ({ pet, at }) => {
        localStorage.setItem('zacatecas_onboarded_v1', '1');
        localStorage.setItem('zacatecas_lang', 'es');
        localStorage.setItem('zacatecas_gestos_vistos_v1', '1');
        // Solo la primera carga: al recargar o cambiar de pestaña, la mascota sigue como quedó.
        if (pet && !sessionStorage.getItem('mascota-puesta')) {
          sessionStorage.setItem('mascota-puesta', '1');
          const iso = new Date(at).toISOString();
          localStorage.setItem(
            'zacatecas_pet_v1',
            JSON.stringify({
              version: 2, name: 'Canterita', species: 'gatito', design: 0, mood: 62, energy: 80,
              inventory: { rio: 0, cobre: 0, cantera: 0, plata: 0, oro: 0, meteorito: 0 }, finds: [],
              lastTick: iso, lastVisitAt: iso, lastFedAt: null, lastMeteorDay: null, walk: null,
              completedWalks: [], adoptedAt: iso, updatedAt: iso,
            }),
          );
        }
      },
      { pet, at: AT },
    );
    const page = await context.newPage();
    const problems = [];
    page.on('pageerror', (e) => problems.push(e.message));
    await page.clock.setFixedTime(new Date(AT));
    await page.goto(`${BASE}/?sinbienvenida&temporada=ninguna&hora=dia${hash}`, { waitUntil: 'domcontentloaded', timeout: 120_000 });
    if (hash === '#3d') await cityReady(page);
    return { context, page, problems };
  }

  async function cityReady(page) {
    await page.locator(`button[aria-label="${CATEDRAL}"]`).first().waitFor({ state: 'attached', timeout: 120_000 });
    await page.waitForTimeout(3000);
  }

  /** Lo que la página pide y recibe del agente. */
  function track(page) {
    const log = { requests: [], responses: [] };
    page.on('request', (r) => {
      if (r.method() === 'POST' && new URL(r.url()).pathname === PLAN_PATH) log.requests.push(JSON.parse(r.postData() ?? '{}'));
    });
    page.on('response', async (r) => {
      if (new URL(r.url()).pathname !== PLAN_PATH || !r.ok()) return;
      try {
        log.responses.push(await r.json());
      } catch {
        // Respuesta cortada a propósito.
      }
    });
    return log;
  }

  const card = (page, name = 'Canterita') => page.getByRole('region', { name });
  const sheet = (page) => page.getByRole('dialog');
  const stopList = (page) => sheet(page).getByRole('list', { name: 'Tu paseo' });
  const stopNames = (page) => stopList(page).locator(':scope > li b').allInnerTexts();
  const storedPet = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('zacatecas_pet_v1') ?? 'null'));
  const box = (locator) => locator.boundingBox();
  const flat = (s) => s.replace(/\s+/g, ' ').trim();

  /** Desde Planes, sin esperar a la ciudad 3D. */
  async function openFromPlans(page) {
    await page.getByRole('button', { name: /Arma tu paseo/ }).first().click();
    await sheet(page).waitFor();
  }

  /** «Armar mi paseo» y espera la lista (o el aviso de error). */
  async function build(page) {
    await sheet(page).getByRole('button', { name: 'Armar mi paseo' }).click();
    await Promise.race([
      stopList(page).waitFor({ timeout: 20_000 }),
      sheet(page).getByRole('alert').waitFor({ timeout: 20_000 }),
    ]);
  }

  /** «Otra opción» en la parada `index` y espera a que termine de buscar. */
  async function another(page, index) {
    await stopList(page).locator(':scope > li').nth(index).getByRole('button', { name: 'Otra opción' }).click();
    await sheet(page).getByRole('button', { name: 'Buscando otra…' }).waitFor({ state: 'detached', timeout: 30_000 });
  }

  /** Acepta la hoja de privacidad de la ubicación (#97) si sale. */
  async function acceptLocation(page) {
    const accept = page.getByRole('button', { name: 'Activar ubicación' });
    await accept.waitFor({ timeout: 5000 });
    await accept.click();
  }

  /** Sale de Explorar; el momento grande de un premio (#313) es un diálogo modal y se cierra con Esc. */
  async function leaveExplore(page) {
    for (let i = 0; i < 4; i++) {
      while (await page.getByTestId('prize-moment').count()) {
        await page.keyboard.press('Escape');
        await page.waitForTimeout(400);
      }
      try {
        await page.getByRole('button', { name: 'Salir', exact: true }).click({ timeout: 3000 });
        return;
      } catch {
        // Salió otro premio a medio clic: se vuelve a intentar.
      }
    }
    throw new Error('no se pudo salir de Explorar');
  }

  /** Una parada con la forma del contrato (docs/API.md), para las respuestas armadas a mano. */
  const fakeStop = (placeId, name, kind = 'vendor', minute = 35) => ({
    placeId, kind, name: { es: name, en: name }, lat: 22.7765, lng: -102.5725, reason: { es: `Motivo de ${name}`, en: `Why ${name}` },
    arriveAt: `2026-12-05T12:${minute}:00-06:00`, stayMin: 15, walkMin: 3, waitMin: null, signal: null, source: 'prueba',
  });
  const fakePlan = (...stops) => ({ _mock: true, at: new Date(AT).toISOString(), stops, totalMin: 60, notes: [] });

  test('criterio: un plan en 3 toques o menos desde la tarjeta de la mascota, con lo que dice el agente', async () => {
    const browser = await launch();
    try {
      const { page, problems } = await open(browser);
      const log = track(page);
      let taps = 0;
      await card(page).getByRole('button', { name: 'Arma tu paseo' }).click();
      taps++;
      const s = sheet(page);
      await s.waitFor();
      // Trae elegido 1 h y a pie; sin la posición del jugador se parte de la Plaza de Armas y se dice.
      assert.equal(await s.getByRole('radio', { name: '1 h' }).getAttribute('aria-checked'), 'true');
      assert.equal(await s.getByRole('button', { name: 'A pie' }).getAttribute('aria-pressed'), 'true');
      await s.getByText('Partimos de la Plaza de Armas.').waitFor();
      await build(page);
      taps++;
      assert.ok(taps <= 3, `${taps} toques`);
      assert.deepEqual(log.requests, [{ start: PLAZA, minutes: 60, at: new Date(AT).toISOString() }]);

      // Todo sale de la respuesta del agente: cada parada con llegada, caminata, espera y motivo; las notas arriba.
      const plan = log.responses[0];
      assert.ok(plan.stops.length > 0, 'el agente no armó paradas con los datos de prueba');
      const items = (await stopList(page).locator(':scope > li').allInnerTexts()).map(flat);
      assert.equal(items.length, plan.stops.length);
      for (const [i, stop] of plan.stops.entries()) {
        const time = await page.evaluate(
          (iso) => new Intl.DateTimeFormat('es-MX', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Mexico_City' }).format(new Date(iso)),
          stop.arriveAt,
        );
        const line = [`Llegas ${flat(time)}`, `${stop.walkMin} min a pie`, ...(stop.waitMin ? [`espera ${stop.waitMin} min`] : [])].join(' · ');
        assert.ok(items[i].startsWith(`${i + 1} ${stop.name.es} ${line} ${flat(stop.reason.es)}`), `parada ${i + 1}: ${items[i]}`);
      }
      for (const note of plan.notes) await s.getByText(note.es).waitFor();
      assert.match(flat(await s.innerText()), new RegExp(`Tu paseo ${plan.stops.length} paradas · unos ${plan.totalMin} min`));
      assert.deepEqual(problems, []);
    } finally {
      await browser.close();
    }
  });

  test('desde Planes también se abre la hoja y lo elegido viaja en la petición', async () => {
    const browser = await launch();
    try {
      const { page, problems } = await open(browser, { hash: '#planes' });
      const log = track(page);
      await openFromPlans(page);
      const s = sheet(page);
      await s.getByRole('radio', { name: '2 h' }).click();
      await s.getByRole('button', { name: 'Tengo hambre' }).click();
      await s.getByRole('button', { name: 'Museos' }).click();
      await s.getByRole('button', { name: 'Historia' }).click();
      await s.getByRole('button', { name: '$$', exact: true }).click();
      await s.getByRole('button', { name: 'Con carriola' }).click();
      // Tocar otra vez el presupuesto lo quita.
      await s.getByRole('button', { name: '$$', exact: true }).click();
      assert.equal(await s.getByRole('button', { name: '$$', exact: true }).getAttribute('aria-pressed'), 'false');
      await build(page);
      assert.deepEqual(log.requests, [
        { start: PLAZA, minutes: 120, interests: ['museos', 'historia'], mobility: 'carriola', hungry: true, at: new Date(AT).toISOString() },
      ]);
      // «Cambiar» vuelve a la hoja con lo elegido.
      await s.getByRole('button', { name: 'Cambiar' }).first().click();
      assert.equal(await s.getByRole('radio', { name: '2 h' }).getAttribute('aria-checked'), 'true');
      assert.equal(await s.getByRole('button', { name: 'Museos' }).getAttribute('aria-pressed'), 'true');
      assert.deepEqual(problems, []);
    } finally {
      await browser.close();
    }
  });

  test('criterio: «Otra opción» cambia esa parada y respeta las demás; lo que ya cambiaste no regresa', async () => {
    const browser = await launch();
    try {
      const { page, problems } = await open(browser, { hash: '#planes' });
      const log = track(page);
      await openFromPlans(page);
      await sheet(page).getByRole('radio', { name: '2 h' }).click();
      await build(page);
      const first = log.responses[0];
      const before = await stopNames(page);
      assert.ok(before.length >= 3, 'hacen falta al menos 3 paradas para probar');

      // La segunda parada cambia; las demás siguen, en el mismo orden.
      await another(page, 1);
      const after = await stopNames(page);
      const others = before.filter((_, i) => i !== 1);
      assert.ok(!after.includes(before[1]), `«${before[1]}» sigue en el plan`);
      assert.deepEqual(after.filter((n) => others.includes(n)), others, 'cambió o movió otras paradas');
      assert.equal(after.length, before.length, 'la parada no se cambió por otra');
      // Se pide con esa parada en `avoid` y a la hora del plan que se ve, para que las demás conserven la suya.
      const changed = first.stops[1].placeId;
      const retries = log.requests.slice(1);
      assert.ok(retries.length >= 1);
      for (const r of retries) {
        // El mismo instante (el agente lo regresa con la zona de Zacatecas).
        assert.equal(Date.parse(r.at), Date.parse(log.requests[0].at));
        assert.equal(r.avoid[0], changed);
      }

      // Otra más, ahora en la primera: la que ya se cambió sigue evitada.
      const seen = log.requests.length;
      await another(page, 0);
      for (const r of log.requests.slice(seen)) assert.ok(r.avoid.includes(changed) && r.avoid.includes(first.stops[0].placeId), JSON.stringify(r.avoid));
      const last = await stopNames(page);
      assert.ok(!last.includes(before[0]) && !last.includes(before[1]));
      // Lo que no cupo con el cambio se dice; nada desaparece sin aviso.
      const gone = after.slice(1).filter((n) => !last.includes(n));
      if (gone.length) await sheet(page).getByText(`Para que cupiera el cambio, salió: ${gone.join(', ')}.`).waitFor();
      assert.deepEqual(problems, []);
    } finally {
      await browser.close();
    }
  });

  test('«Otra opción» sin nada con qué cambiar: la parada sale y se dice; si otra no cupo, también', async () => {
    const browser = await launch();
    try {
      const { page, problems } = await open(browser, { hash: '#planes' });
      // Respuestas armadas a mano (con «_mock»): aquí se prueba la hoja, no el agente.
      const a = fakeStop('acueducto-el-cubo', 'Acueducto El Cubo', 'place', 35);
      const b = fakeStop('puesto-b', 'Puesto B', 'vendor', 45);
      const c = fakeStop('puesto-c', 'Puesto C', 'vendor', 55);
      const x = fakeStop('puesto-x', 'Puesto X', 'vendor', 40);
      const answers = [fakePlan(a, b, c), fakePlan(a, c), fakePlan(x)];
      await page.route(`**${PLAN_PATH}`, (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(answers.shift() ?? fakePlan(x)) }));
      await openFromPlans(page);
      await build(page);
      assert.deepEqual(await stopNames(page), ['Acueducto El Cubo', 'Puesto B', 'Puesto C']);

      await another(page, 1);
      assert.deepEqual(await stopNames(page), ['Acueducto El Cubo', 'Puesto C']);
      await sheet(page).getByText('No encontré otra opción para Puesto B; la quité del paseo.').waitFor();

      // Ahora el agente cambia la primera, pero «Puesto C» ya no cabe en ningún intento.
      await another(page, 0);
      assert.deepEqual(await stopNames(page), ['Puesto X']);
      assert.match(flat(await sheet(page).innerText()), /^Tu paseo 1 parada · unos 60 min/);
      await sheet(page).getByText('Para que cupiera el cambio, salió: Puesto C.').waitFor();
      assert.equal(await sheet(page).getByText(/No encontré otra opción/).count(), 0);
      assert.deepEqual(problems, []);
    } finally {
      await browser.close();
    }
  });

  test('criterio: sin la API Python, mensaje claro y ningún plan falso; con API, reintentar sí arma', async () => {
    const browser = await launch();
    try {
      const { page, problems } = await open(browser, { hash: '#planes' });
      await openFromPlans(page);
      const s = sheet(page);
      const noPlan = async () => {
        await s.getByRole('alert').waitFor({ timeout: 15_000 });
        assert.equal(flat(await s.getByRole('alert').innerText()), 'No pude armar el paseo ahora. Revisa tu conexión o inténtalo en un momento.');
        assert.equal(await stopList(page).count(), 0, 'salió una lista de paradas');
        assert.doesNotMatch(await s.innerText(), /Llegas|Empezar|Ver en la ciudad/);
      };
      // La API no está (503 del proxy), la red falla o no contesta en 8 s.
      await page.route(`**${PLAN_PATH}`, (route) => route.fulfill({ status: 503, body: 'sin API' }));
      await build(page);
      await noPlan();
      await page.unroute(`**${PLAN_PATH}`);
      await page.route(`**${PLAN_PATH}`, (route) => route.abort('failed'));
      await s.getByRole('button', { name: 'Reintentar' }).click();
      await noPlan();
      await page.unroute(`**${PLAN_PATH}`);
      await page.route(`**${PLAN_PATH}`, () => {});
      const started = Date.now();
      await s.getByRole('button', { name: 'Reintentar' }).click();
      await noPlan();
      assert.ok(Date.now() - started < 12_000, 'tardó más de 8 s en rendirse');

      // Vuelve la API: «Reintentar» arma el plan.
      await page.unroute(`**${PLAN_PATH}`);
      await s.getByRole('button', { name: 'Reintentar' }).click();
      await stopList(page).waitFor({ timeout: 20_000 });
      const names = await stopNames(page);

      // «Otra opción» sin API: se dice y el plan no cambia.
      await page.route(`**${PLAN_PATH}`, (route) => route.fulfill({ status: 503, body: 'sin API' }));
      await another(page, 0);
      await s.getByText('No pude cambiar esa parada ahora.').waitFor();
      assert.deepEqual(await stopNames(page), names);
      assert.deepEqual(problems, []);
    } finally {
      await browser.close();
    }
  });

  test('criterio: «Ver en la ciudad» muestra la ruta numerada (#168), con los puestos, y al volver se retoma igual', async () => {
    const browser = await launch();
    try {
      const { page, problems } = await open(browser);
      await card(page).getByRole('button', { name: 'Arma tu paseo' }).click();
      await sheet(page).getByRole('radio', { name: '2 h' }).click();
      await build(page);
      const names = await stopNames(page);
      await sheet(page).getByRole('button', { name: 'Ver en la ciudad' }).click();
      await sheet(page).waitFor({ state: 'hidden' });

      const region = page.getByRole('region', { name: 'Paradas del plan' });
      const numbered = async () => {
        await region.waitFor({ timeout: 10_000 });
        assert.match(flat(await region.innerText()), new RegExp(`^Tu plan · ${names.length} paradas Tu paseo`, 'i'));
        const chips = (await region.getByRole('listitem').allInnerTexts()).map(flat);
        assert.deepEqual(chips, names.map((n, i) => `${i + 1} ${n}`));
      };
      await numbered();
      // Cada parada lleva su pin con el número en la ciudad, también los puestos que no son del catálogo.
      await page.waitForTimeout(2000);
      for (const [i, name] of names.entries()) {
        const pins = await page.locator(`button[aria-label="${name}"]`).evaluateAll((els) => els.map((el) => el.textContent));
        assert.ok(pins.includes(`${name}${i + 1}`), `sin pin ${i + 1} para ${name}: ${JSON.stringify(pins)}`);
      }
      assert.equal(await card(page).count(), 0, 'la tarjeta de la mascota tapa el plan');

      // Al volver, «Tu último plan» lo trae igual, con los puestos.
      await page.reload({ waitUntil: 'domcontentloaded' });
      await cityReady(page);
      await page.getByRole('button', { name: /Tu último plan/ }).first().click();
      await page.getByRole('button', { name: 'Verlo en el mapa' }).click();
      await numbered();
      assert.deepEqual(problems, []);
    } finally {
      await browser.close();
    }
  });

  test('criterio: «Empezar» saca a pasear a la mascota con las paradas del plan y cuenta las que visitas', async () => {
    const browser = await launch();
    try {
      // Un plan de museos: dos lugares.
      const { page, problems } = await open(browser);
      const log = track(page);
      await card(page).getByRole('button', { name: 'Arma tu paseo' }).click();
      await sheet(page).getByRole('radio', { name: '2 h' }).click();
      await sheet(page).getByRole('button', { name: 'Museos' }).click();
      await build(page);
      const places = log.responses[0].stops.filter((s) => s.kind === 'place').map((s) => s.placeId);
      assert.ok(places.length >= 2, 'hacen falta dos lugares para contar «1 de N»');
      await sheet(page).getByRole('button', { name: 'Empezar' }).click();
      await acceptLocation(page);
      // Como «Salir» de la tarjeta (#112): entra a Explorar y la mascota va de paseo con esas paradas.
      await page.getByText(/^Colección: \d+\/\d+$/).waitFor({ timeout: 10_000 });
      const { startedAt, ...walk } = (await storedPet(page)).walk;
      assert.ok(startedAt);
      assert.deepEqual(walk, { tourId: 'tu-paseo', stopPlaceIds: places, visited: [] });

      // Llega una visita a la primera parada: en la pestaña Mascota cuenta.
      await leaveExplore(page);
      await page.clock.setFixedTime(new Date(Date.parse(AT) + 30 * 60_000));
      await page.evaluate((placeId) => {
        const key = 'zacatecas_visits_v1';
        const log = JSON.parse(localStorage.getItem(key) ?? '{"version":1,"visits":[]}');
        const at = new Date(Date.now() - 60_000).toISOString();
        log.visits.push({ placeId, at });
        log.updatedAt = at;
        localStorage.setItem(key, JSON.stringify(log));
        window.dispatchEvent(new StorageEvent('storage', { key, storageArea: localStorage }));
      }, places[0]);
      await page.getByRole('button', { name: 'Mascota' }).click();
      await page.getByText('De paseo: Tu paseo').waitFor({ timeout: 10_000 });
      await page.getByText(new RegExp(`^1 de ${places.length} paradas$`)).waitFor();
      assert.deepEqual(problems, []);
    } finally {
      await browser.close();
    }
  });

  test('«Empezar» con puestos: la mascota cuenta solo los lugares, que son los que se pueden visitar', async () => {
    const browser = await launch();
    try {
      const { page, problems } = await open(browser);
      const log = track(page);
      await card(page).getByRole('button', { name: 'Arma tu paseo' }).click();
      await sheet(page).getByRole('radio', { name: '2 h' }).click();
      await build(page);
      const stops = log.responses[0].stops;
      assert.ok(stops.some((s) => s.kind === 'vendor') && stops.some((s) => s.kind === 'place'), 'el plan de prueba debe traer puestos y lugares');
      await sheet(page).getByRole('button', { name: 'Empezar' }).click();
      await acceptLocation(page);
      await page.getByText(/^Colección: \d+\/\d+$/).waitFor({ timeout: 10_000 });
      assert.deepEqual((await storedPet(page)).walk.stopPlaceIds, stops.filter((s) => s.kind === 'place').map((s) => s.placeId));
      assert.deepEqual(problems, []);
    } finally {
      await browser.close();
    }
  });

  for (const [width, height] of [[375, 812], [1440, 900]]) {
    for (const colorScheme of ['light', 'dark']) {
      test(`criterio: ${width} px en ${colorScheme === 'light' ? 'claro' : 'oscuro'}, sin scroll horizontal y con todo a la vista`, async () => {
        const browser = await launch();
        try {
          const { page, problems } = await open(browser, { width, height, colorScheme });
          // En la tarjeta: «Sacar a pasear» en su fila; «Arma tu paseo» y «Recorrido» juntos debajo.
          const walk = await box(card(page).getByRole('button', { name: 'Sacar a pasear' }));
          const plan = await box(card(page).getByRole('button', { name: 'Arma tu paseo' }));
          const tour = await box(card(page).getByRole('button', { name: 'Recorrido' }));
          assert.equal(Math.round(plan.y), Math.round(tour.y), '«Arma tu paseo» y «Recorrido» no van en una fila');
          assert.ok(plan.y >= walk.y + walk.height, '«Arma tu paseo» no va debajo de «Sacar a pasear»');

          const noScroll = async () => {
            const [doc, panel] = await page.evaluate(() => {
              const el = document.querySelector('[role="dialog"]');
              const scroller = [...el.querySelectorAll('*')].find((x) => /(auto|scroll)/.test(getComputedStyle(x).overflowY)) ?? el;
              return [
                [document.documentElement.scrollWidth, document.documentElement.clientWidth],
                [scroller.scrollWidth, scroller.clientWidth],
              ];
            });
            assert.equal(doc[0], doc[1], 'hay scroll horizontal en la página');
            assert.ok(panel[0] <= panel[1], 'hay scroll horizontal en la hoja');
            const dialog = await box(sheet(page));
            assert.ok(dialog.x >= 0 && dialog.x + dialog.width <= width, 'la hoja se sale de la pantalla');
          };
          await card(page).getByRole('button', { name: 'Arma tu paseo' }).click();
          await sheet(page).waitFor();
          await page.waitForTimeout(500);
          await noScroll();
          await sheet(page).getByRole('radio', { name: '2 h' }).click();
          await build(page);
          await noScroll();
          // Los dos botones del pie en una fila y su texto en un renglón, sin cortarse.
          const footer = [sheet(page).getByRole('button', { name: 'Ver en la ciudad' }), sheet(page).getByRole('button', { name: 'Empezar' })];
          const [map, start] = [await box(footer[0]), await box(footer[1])];
          assert.equal(Math.round(map.y), Math.round(start.y), 'los botones del pie no caben en una fila');
          for (const button of footer) {
            const fits = await button.evaluate((el) => {
              const text = [...el.childNodes].find((n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim());
              const range = document.createRange();
              range.selectNodeContents(text);
              return range.getClientRects().length === 1 && el.scrollWidth <= el.clientWidth;
            });
            assert.ok(fits, `el texto de «${await button.innerText()}» no cabe en un renglón`);
          }
          assert.deepEqual(problems, []);
        } finally {
          await browser.close();
        }
      });
    }
  }
});
