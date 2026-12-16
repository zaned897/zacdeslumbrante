// Pruebas en el navegador de #112: la tarjeta de la mascota en la ciudad 3D y la hoja «Sacar a pasear».
// Uso:  node --test scripts/test-112-tarjeta-mascota.mjs
// Necesita la app levantada en BASE_URL (por omisión http://localhost:3000; p. ej.
// `bun run build && NODE_ENV=production bun run start`) y Playwright, que no está en package.json:
// npm install --no-save playwright && npx playwright install chromium. Sin la app, se salta.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { describe, test } from 'node:test';

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const CATEDRAL = 'Catedral Basílica de Zacatecas';
const PLATA = 'ruta-de-la-plata';
/** Paradas de la Ruta de la plata (src/data/tours3d.ts), sin repetir. */
const PLATA_STOPS = ['mina-el-eden', 'teleferico-zacatecas', 'museo-rafael-coronel', 'museo-felguerez', 'museo-pedro-coronel'];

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
   * Abre la app con o sin mascota. `hash`: '#3d' (la ciudad) o '#mascota'. La mascota se guarda con la
   * hora del navegador, así su ánimo es el que se pone aquí (62 = «contento»).
   */
  async function open(browser, { pet = true, hash = '#3d', width = 390, height = 844, colorScheme = 'light', mood = 62, energy = 80 } = {}) {
    const context = await browser.newContext({ viewport: { width, height }, colorScheme });
    await context.addInitScript(
      ({ pet, mood, energy }) => {
        localStorage.setItem('zacatecas_onboarded_v1', '1');
        localStorage.setItem('zacatecas_lang', 'es');
        localStorage.setItem('zacatecas_gestos_vistos_v1', '1');
        // Solo la primera carga: al cambiar de pestaña la mascota guardada debe seguir como quedó.
        if (pet && !sessionStorage.getItem('mascota-puesta')) {
          sessionStorage.setItem('mascota-puesta', '1');
          const now = new Date().toISOString();
          localStorage.setItem(
            'zacatecas_pet_v1',
            JSON.stringify({
              version: 2, name: 'Canterita', species: 'gatito', design: 0, mood, energy,
              inventory: { rio: 0, cobre: 0, cantera: 0, plata: 0, oro: 0, meteorito: 0 }, finds: [],
              lastTick: now, lastVisitAt: now, lastFedAt: null, lastMeteorDay: null, walk: null,
              completedWalks: [], adoptedAt: now, updatedAt: now,
            }),
          );
        }
      },
      { pet, mood, energy },
    );
    const page = await context.newPage();
    const problems = [];
    page.on('pageerror', (e) => problems.push(e.message));
    await page.goto(`${BASE}/?sinbienvenida&temporada=ninguna&hora=dia${hash}`, { waitUntil: 'domcontentloaded', timeout: 120_000 });
    if (hash === '#3d') {
      await page.locator(`button[aria-label="${CATEDRAL}"]`).first().waitFor({ state: 'attached', timeout: 120_000 });
      await page.waitForTimeout(3000);
    }
    return { context, page, problems };
  }

  const card = (page, name = 'Canterita') => page.getByRole('region', { name });
  const storedPet = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('zacatecas_pet_v1') ?? 'null'));
  const box = (locator) => locator.boundingBox();
  const overlap = (a, b) => a && b && a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

  /**
   * Sale de Explorar. La caminata simulada pasa por lugares con premio y el momento grande (#313) es un
   * diálogo modal que tapa todo: se cierra con Esc antes de tocar «Salir».
   */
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

  /** Acepta la hoja de privacidad de la ubicación (#97) si sale. */
  async function acceptLocation(page) {
    const accept = page.getByRole('button', { name: 'Activar ubicación' });
    await accept.waitFor({ timeout: 5000 });
    await accept.click();
  }

  test('criterio: al abrir solo se ven la ciudad, el encabezado, la tarjeta y la barra; sin «Demo» ni lista de recorridos', async () => {
    const browser = await launch();
    try {
      const { page, problems } = await open(browser);
      await card(page).waitFor();
      // Encabezado compacto: logo, «Ciudad 3D», idioma y cuenta.
      const header = page.locator('div.pointer-events-none').filter({ hasText: 'Ciudad 3D' }).first();
      // Sin «Demo»: AGENTS.md la quitó de la UI.
      assert.equal((await header.innerText()).replace(/\s+/g, ' ').trim(), 'Z Ciudad 3D ES');
      await page.getByRole('button', { name: 'Abrir tu cuenta' }).waitFor();
      // Los recorridos viven en la hoja, no a la vista.
      assert.equal(await page.getByText('Ruta de la plata').count(), 0);
      assert.equal(await page.getByRole('radiogroup', { name: 'Elegir recorrido' }).count(), 0);
      // La barra inferior sigue ahí y la tarjeta queda arriba de ella.
      const tabbar = await box(page.locator('.app-tabbar'));
      const petCard = await box(card(page));
      assert.ok(petCard.y + petCard.height <= tabbar.y, 'la tarjeta tapa la barra inferior');
      // La cuenta abre su hoja.
      await page.getByRole('button', { name: 'Abrir tu cuenta' }).click();
      await page.getByRole('dialog').waitFor({ timeout: 5000 });
      assert.deepEqual(problems, []);
    } finally {
      await browser.close();
    }
  });

  test('criterio: con mascota la tarjeta muestra nombre, frase y ánimo; sin mascota invita a adoptar y lleva a #mascota', async () => {
    const browser = await launch();
    try {
      const withPet = await open(browser);
      const petCard = card(withPet.page);
      await petCard.waitFor();
      assert.match(await petCard.innerText(), /Canterita\s+Me gustaría salir a pasear\.\s+Ánimo/);
      const meter = petCard.getByRole('meter', { name: 'Ánimo' });
      assert.equal(await meter.getAttribute('aria-valuenow'), '62');
      await petCard.getByRole('button', { name: 'Sacar a pasear' }).waitFor();
      await petCard.getByRole('button', { name: 'Recorrido' }).waitFor();
      assert.deepEqual(withPet.problems, []);
      await withPet.context.close();

      const noPet = await open(browser, { pet: false });
      const invite = card(noPet.page, 'Elige a tu compañero');
      await invite.waitFor();
      assert.match(await invite.innerText(), /Te acompaña en tus paseos/);
      const adopt = invite.getByRole('link', { name: 'Adoptar' });
      assert.equal(await adopt.getAttribute('href'), '#mascota');
      await adopt.click();
      await noPet.page.waitForFunction(() => location.hash === '#mascota');
      await noPet.page.getByRole('heading', { name: 'Elige a tu compañero' }).waitFor({ timeout: 10_000 });
      assert.deepEqual(noPet.problems, []);
    } finally {
      await browser.close();
    }
  });

  test('criterio: «Salir» empieza el mismo paseo que la pestaña Mascota, entra a Explorar y la parada se cuenta allá', async () => {
    const browser = await launch();
    try {
      // Desde la ciudad: hoja, Ruta de la plata, «Salir» y la hoja de privacidad.
      const city = await open(browser);
      await card(city.page).getByRole('button', { name: 'Sacar a pasear' }).click();
      const sheet = city.page.getByRole('dialog');
      await sheet.waitFor();
      assert.match(await sheet.innerText(), /Elige un recorrido\. Canterita va contigo\./);
      const options = sheet.getByRole('radio');
      assert.deepEqual(
        await options.evaluateAll((els) => els.map((el) => [el.querySelector('b').textContent, el.querySelector('small').textContent])),
        [
          ['Centro histórico en 2 minutos', '5 paradas'],
          ['Ruta de la plata', '5 paradas'],
          ['Callejoneada por el centro', '3 paradas'],
        ],
      );
      assert.equal(await options.first().getAttribute('aria-checked'), 'true', 'se ofrece primero el recorrido de la vista');
      await sheet.getByRole('radio', { name: /Ruta de la plata/ }).click();
      await sheet.getByRole('button', { name: 'Salir', exact: true }).click();
      await acceptLocation(city.page);
      // Entra a Explorar: el marcador de la colección y la tarjeta se guarda.
      await city.page.getByText(/^Colección: \d+\/\d+$/).waitFor({ timeout: 10_000 });
      assert.equal(await card(city.page).count(), 0, 'la tarjeta sigue a la vista en Explorar');
      const fromCity = (await storedPet(city.page)).walk;

      // Desde la pestaña Mascota, el mismo recorrido.
      const tab = await open(browser, { hash: '#mascota' });
      const row = tab.page.locator('li').filter({ hasText: 'Ruta de la plata' });
      await row.getByRole('button', { name: 'Salir' }).click();
      await acceptLocation(tab.page);
      await tab.page.getByText('De paseo: Ruta de la plata').waitFor();
      const fromTab = (await storedPet(tab.page)).walk;
      await tab.context.close();

      const { startedAt: a, ...cityWalk } = fromCity;
      const { startedAt: b, ...tabWalk } = fromTab;
      assert.ok(a && b);
      assert.deepEqual(cityWalk, tabWalk, 'el paseo no es igual al de la pestaña Mascota');
      assert.deepEqual(cityWalk, { tourId: PLATA, stopPlaceIds: PLATA_STOPS, visited: [] });

      // Se sale de Explorar y llega una visita a la primera parada con la tarjeta a la vista (como si la
      // anotara otra pestaña): el almacén de progreso avisa a quien escuche.
      await leaveExplore(city.page);
      await card(city.page).waitFor();
      await city.page.evaluate(() => {
        const key = 'zacatecas_visits_v1';
        const log = JSON.parse(localStorage.getItem(key) ?? '{"version":1,"visits":[]}');
        const at = new Date(Date.now() + 1000).toISOString();
        log.visits.push({ placeId: 'mina-el-eden', at });
        log.updatedAt = at;
        localStorage.setItem(key, JSON.stringify(log));
        window.dispatchEvent(new StorageEvent('storage', { key, storageArea: localStorage }));
      });
      await city.page.waitForTimeout(1200);
      // En la pestaña Mascota la parada cuenta y sale su aviso: la tarjeta no corre el reloj de la
      // mascota, así que no se queda con lo que encontró (con usePet aquí, este aviso no salía).
      await city.page.getByRole('button', { name: 'Mascota' }).click();
      await city.page.getByText('De paseo: Ruta de la plata').waitFor({ timeout: 10_000 });
      await city.page.getByText(/^1 de 5 paradas$/).waitFor();
      const toast = await city.page.getByRole('status').filter({ hasText: 'Canterita' }).first().innerText({ timeout: 5000 });
      assert.match(toast, /Canterita/);
      assert.deepEqual(city.problems, []);
    } finally {
      await browser.close();
    }
  });

  test('criterio: «Recorrido» inicia el recorrido animado y «Explorar libre» entra a Explorar sin paseo', async () => {
    const browser = await launch();
    try {
      const { page, problems } = await open(browser);
      await card(page).getByRole('button', { name: 'Recorrido' }).click();
      await page.getByText(/Centro histórico en 2 minutos · Parada 1 de 5/).waitFor({ timeout: 10_000 });
      assert.equal(await card(page).count(), 0, 'la tarjeta tapa el recorrido');
      await page.getByRole('button', { name: 'Detener' }).click();
      await card(page).waitFor();

      await card(page).getByRole('button', { name: 'Sacar a pasear' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Explorar libre' }).click();
      await acceptLocation(page);
      await page.getByText(/^Colección: \d+\/\d+$/).waitFor({ timeout: 10_000 });
      assert.equal((await storedPet(page)).walk, null, '«Explorar libre» no empieza un paseo');
      assert.deepEqual(problems, []);
    } finally {
      await browser.close();
    }
  });

  test('cansada no empieza otro paseo, pero sí sigue el que lleva', async () => {
    const browser = await launch();
    try {
      const { page } = await open(browser, { energy: 10 });
      await card(page).getByRole('button', { name: 'Sacar a pasear' }).click();
      const sheet = page.getByRole('dialog');
      assert.match(await sheet.innerText(), /Está muy cansada para pasear/);
      assert.equal(await sheet.getByRole('button', { name: 'Salir', exact: true }).isDisabled(), true);
      await sheet.getByRole('button', { name: 'Cerrar' }).click();
      // Ya iba de paseo (lo empezó antes de cansarse): ese sí puede seguir.
      await page.evaluate((stops) => {
        const pet = JSON.parse(localStorage.getItem('zacatecas_pet_v1'));
        pet.walk = { tourId: 'ruta-de-la-plata', stopPlaceIds: stops, visited: ['mina-el-eden'], startedAt: new Date().toISOString() };
        localStorage.setItem('zacatecas_pet_v1', JSON.stringify(pet));
      }, PLATA_STOPS);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await card(page).waitFor({ timeout: 120_000 });
      assert.match(await card(page).innerText(), /Vamos rumbo a Teleférico/);
      await card(page).getByRole('button', { name: 'Sacar a pasear' }).click();
      const again = page.getByRole('dialog');
      assert.equal(await again.getByRole('radio', { name: /Ruta de la plata/ }).getAttribute('aria-checked'), 'true');
      assert.match(await again.getByRole('radio', { name: /Ruta de la plata/ }).innerText(), /1 de 5 paradas/);
      assert.equal(await again.getByRole('button', { name: 'Salir', exact: true }).isDisabled(), false);
      await again.getByRole('radio', { name: /Callejoneada/ }).click();
      assert.equal(await again.getByRole('button', { name: 'Salir', exact: true }).isDisabled(), true);
    } finally {
      await browser.close();
    }
  });

  test('la rueda guarda la tarjeta mientras está abierta y la tarjeta vuelve al cerrarla o al acabar un recorrido', async () => {
    const browser = await launch();
    try {
      const { page, problems } = await open(browser);
      await card(page).waitFor();
      await page.getByRole('button', { name: 'Abrir menú de acciones' }).click();
      await page.getByRole('menuitem').first().waitFor();
      assert.equal(await card(page).count(), 0, 'la tarjeta queda debajo del abanico');
      await page.getByRole('button', { name: 'Cerrar menú' }).click();
      await card(page).waitFor();
      // Un recorrido desde la rueda la quita de la pantalla abierta: al acabar, la tarjeta regresa.
      await page.getByRole('button', { name: 'Abrir menú de acciones' }).click();
      await page.getByRole('menuitem', { name: 'Paseo' }).click();
      await page.getByRole('menuitem', { name: 'Callejoneada por el centro' }).click();
      await page.getByText(/Parada 1 de 3/).waitFor({ timeout: 10_000 });
      await page.getByRole('button', { name: 'Detener' }).click();
      await card(page).waitFor({ timeout: 5000 });
      assert.deepEqual(problems, []);
    } finally {
      await browser.close();
    }
  });

  for (const [width, height] of [[375, 812], [1440, 900]]) {
    for (const colorScheme of ['light', 'dark']) {
      test(`criterio: ${width} px en ${colorScheme === 'light' ? 'claro' : 'oscuro'}, sin scroll horizontal ni piezas encimadas`, async () => {
        const browser = await launch();
        try {
          const { page, problems } = await open(browser, { width, height, colorScheme });
          await card(page).waitFor();
          const scroll = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
          assert.equal(scroll[0], scroll[1], 'hay scroll horizontal');
          const petCard = await box(card(page));
          assert.ok(petCard.x >= 0 && petCard.x + petCard.width <= width, 'la tarjeta se sale de la pantalla');
          const fab = await box(page.getByRole('button', { name: 'Abrir menú de acciones' }));
          const controls = await box(page.getByRole('button', { name: 'Acercar' }).locator('..'));
          const chips = await box(page.getByRole('button', { name: /Ciudad estilizada/ }));
          assert.ok(!overlap(petCard, fab), 'la tarjeta tapa el botón de la rueda');
          assert.ok(!overlap(petCard, controls), 'la tarjeta tapa los controles del mapa');
          assert.ok(!overlap(petCard, chips), 'la tarjeta tapa los avisos');
          // Los botones caben en la tarjeta sin encimarse (con «Arma tu paseo», #167, van en dos filas;
          // scripts/test-167-arma-tu-paseo.mjs revisa cuáles van juntos).
          const buttons = [];
          for (const button of await card(page).getByRole('button').all()) buttons.push(await box(button));
          assert.ok(buttons.length >= 2);
          for (const [i, b] of buttons.entries()) {
            assert.ok(b.x >= petCard.x && b.x + b.width <= petCard.x + petCard.width + 0.5, 'un botón se sale de la tarjeta');
            for (const other of buttons.slice(i + 1)) assert.ok(!overlap(b, other), 'dos botones se enciman');
          }
          assert.deepEqual(problems, []);
        } finally {
          await browser.close();
        }
      });
    }
  }
});
