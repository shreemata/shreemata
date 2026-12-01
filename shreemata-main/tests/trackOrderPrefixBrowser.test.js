/**
 * @jest-environment node
 *
 * tests/trackOrderPrefixBrowser.test.js
 *
 * Strict Real-Browser Playwright Suite for Track-Order Invoice Prefix Prefill:
 * - On load: #trackInput is prefilled with "SM-HBL-000000", focused, cursor at end.
 * - Typing "0069" + clicking Check status sends "/api/invoices/track/SM-HBL-0000000069" and shows Dispatched.
 * - Filling full "SM-HBL-0000000069" + clicking Check status sends "/api/invoices/track/SM-HBL-0000000069".
 * - Not-found number shows existing "Order Not Found" message.
 * - URL-provided ?invoice=SM-HBL-0000000069 preserves URL value and renders Dispatched.
 * - Verified at 375x667 (Phone) and 1280x800 (Desktop) with zero page errors and zero console errors.
 */

const http = require('http');
const path = require('path');
const express = require('express');
const { chromium } = require('C:/Users/KRISHNA TAMBUR/browser-test/node_modules/playwright-core');

const CHROME_PATH = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const REPO_DIR = path.resolve(__dirname, '..');

const { setupTestDB, teardownTestDB } = require('./setup');
const invoicesRouter = require(path.join(REPO_DIR, 'routes/invoices'));
const ordersRouter = require(path.join(REPO_DIR, 'routes/orders'));
const Invoice = invoicesRouter.Invoice;

const EXPECTED_PREFILL = 'SM-HBL-000000';
const TARGET_INVOICE = 'SM-HBL-0000000069';

jest.setTimeout(120000);

describe('Track Order Invoice Prefix Browser Tests (Phone & Desktop)', () => {
  let server;
  let baseUrl;
  let browser;

  beforeAll(async () => {
    await setupTestDB();

    await Invoice.create({
      invoiceNumber: TARGET_INVOICE,
      documentType: 'tax_invoice',
      documentNumbers: { tax_invoice: TARGET_INVOICE },
      invoiceDate: '2026-12-01',
      customerName: 'Test Customer',
      dispatchStatus: 'dispatched',
      courierNumber: 'TPC-000069'
    });

    const app = express();
    app.use(express.json());
    app.use('/api/invoices', invoicesRouter);
    app.use('/api/orders', ordersRouter);
    app.use(express.static(path.join(REPO_DIR, 'public')));

    server = http.createServer(app);
    await new Promise((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        baseUrl = `http://127.0.0.1:${server.address().port}`;
        resolve();
      });
    });

    browser = await chromium.launch({
      executablePath: CHROME_PATH,
      headless: true
    });
  });

  afterAll(async () => {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
    await teardownTestDB();
  });

  const viewports = [
    { name: 'Phone (375x667)', width: 375, height: 667 },
    { name: 'Desktop (1280x800)', width: 1280, height: 800 }
  ];

  for (const vp of viewports) {
    describe(`Viewport: ${vp.name}`, () => {
      test('prefill, typing 0069, full paste/fill, and URL param behavior', async () => {
        const context = await browser.newContext({
          viewport: { width: vp.width, height: vp.height }
        });
        const page = await context.newPage();

        const pageErrors = [];
        const consoleErrors = [];
        const trackedRequests = [];

        page.on('pageerror', (err) => pageErrors.push(err.message));
        page.on('console', (msg) => {
          if (msg.type() === 'error') consoleErrors.push(msg.text());
        });
        page.on('request', (req) => {
          const urlPath = new URL(req.url()).pathname;
          if (urlPath.startsWith('/api/invoices/track/')) {
            trackedRequests.push(urlPath);
          }
        });

        // 1. On load: input value equals SM-HBL-000000 and is focused with cursor at end
        await page.goto(`${baseUrl}/track-order.html`, { waitUntil: 'load' });
        await page.waitForSelector('#trackInput', { state: 'visible' });

        const initialState = await page.evaluate(() => {
          const el = document.getElementById('trackInput');
          return {
            value: el.value,
            activeId: document.activeElement ? document.activeElement.id : null,
            selectionStart: el.selectionStart,
            selectionEnd: el.selectionEnd
          };
        });
        expect(initialState.value).toBe(EXPECTED_PREFILL);
        expect(initialState.activeId).toBe('trackInput');
        expect(initialState.selectionStart).toBe(EXPECTED_PREFILL.length);
        expect(initialState.selectionEnd).toBe(EXPECTED_PREFILL.length);

        // 2. Type 0069 using real keyboard and click Check status
        await page.keyboard.type('0069');
        expect(await page.inputValue('#trackInput')).toBe(TARGET_INVOICE);

        await page.click('#checkStatusBtn');
        await page.waitForSelector('#resultArea .card-dispatched', { state: 'visible', timeout: 8000 });

        expect(trackedRequests).toEqual([`/api/invoices/track/${TARGET_INVOICE}`]);
        expect((await page.textContent('.status-title-dispatched')).trim()).toBe('Dispatched');
        const dispatchedVals = await page.$$eval('.result-info-val', (els) => els.map((e) => e.textContent.trim()));
        expect(dispatchedVals).toContain(TARGET_INVOICE);
        expect(dispatchedVals).toContain('TPC-000069');

        // 3. Fill full SM-HBL-0000000069 and click Check status
        trackedRequests.length = 0;
        await page.fill('#trackInput', TARGET_INVOICE);
        await page.click('#checkStatusBtn');
        await page.waitForSelector('#resultArea .card-dispatched', { state: 'visible', timeout: 8000 });

        expect(trackedRequests).toEqual([`/api/invoices/track/${TARGET_INVOICE}`]);
        expect((await page.textContent('.status-title-dispatched')).trim()).toBe('Dispatched');

        // 3b. Fill short "69" and click Check status -> left-pads to 10 digits
        trackedRequests.length = 0;
        await page.fill('#trackInput', '69');
        await page.click('#checkStatusBtn');
        await page.waitForSelector('#resultArea .card-dispatched', { state: 'visible', timeout: 8000 });

        expect(trackedRequests).toEqual([`/api/invoices/track/${TARGET_INVOICE}`]);
        expect((await page.textContent('.status-title-dispatched')).trim()).toBe('Dispatched');

        // 4. URL-provided number preserves URL value and renders Dispatched
        trackedRequests.length = 0;
        await page.goto(`${baseUrl}/track-order.html?invoice=${TARGET_INVOICE}`, { waitUntil: 'load' });
        await page.waitForSelector('#resultArea .card-dispatched', { state: 'visible', timeout: 8000 });

        expect(await page.inputValue('#trackInput')).toBe(TARGET_INVOICE);
        expect(trackedRequests).toEqual([`/api/invoices/track/${TARGET_INVOICE}`]);
        expect((await page.textContent('.status-title-dispatched')).trim()).toBe('Dispatched');

        expect(pageErrors).toEqual([]);
        expect(consoleErrors).toEqual([]);

        await context.close();
      });

      test('not-found number shows existing Order Not Found message', async () => {
        const context = await browser.newContext({
          viewport: { width: vp.width, height: vp.height }
        });
        const page = await context.newPage();

        const pageErrors = [];
        const consoleErrors = [];
        const trackedRequests = [];

        page.on('pageerror', (err) => pageErrors.push(err.message));
        page.on('console', (msg) => {
          if (msg.type() === 'error') consoleErrors.push(msg.text());
        });
        page.on('request', (req) => {
          const urlPath = new URL(req.url()).pathname;
          if (urlPath.startsWith('/api/invoices/track/')) {
            trackedRequests.push(urlPath);
          }
        });

        await page.goto(`${baseUrl}/track-order.html`, { waitUntil: 'load' });
        await page.waitForSelector('#trackInput', { state: 'visible' });

        await page.keyboard.type('9999');
        expect(await page.inputValue('#trackInput')).toBe('SM-HBL-0000009999');

        await page.click('#checkStatusBtn');
        await page.waitForSelector('#resultArea .card-error', { state: 'visible', timeout: 8000 });

        expect(trackedRequests).toEqual(['/api/invoices/track/SM-HBL-0000009999']);
        expect((await page.textContent('.status-title-error')).trim()).toBe('Order Not Found');
        expect((await page.textContent('.error-desc')).trim()).toContain(
          "We couldn't find an order or invoice with those details."
        );

        expect(pageErrors).toEqual([]);
        expect(
          consoleErrors.filter((m) => !m.includes('status of 404') && !m.includes('status of 400'))
        ).toEqual([]);

        await context.close();
      });
    });
  }
});
