/**
 * @jest-environment node
 *
 * tests/razorpayReportsUiBrowser.test.js
 *
 * Strict Real-Browser Playwright Suite for redesigned public/admin-razorpay-reports.html:
 * - Mocked Razorpay Reports API endpoints via page.route with real response shapes
 * - Verified at 375x667 (Phone) and 1280x800 (Desktop)
 * - Verifies exact stat card values, table cell values, Load Data & pagination queries,
 *   action button endpoints (Refresh, Get ALL Settlements, View Settlement History, Get ALL Refunds),
 *   zero horizontal overflow at 375px, clipboard Copy button, XSS escaping,
 *   and zero console/page errors.
 */

const http = require('http');
const path = require('path');
const fs = require('fs');
const express = require('express');
const { chromium } = require('C:/Users/KRISHNA TAMBUR/browser-test/node_modules/playwright-core');

const CHROME_PATH = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const REPO_DIR = path.resolve(__dirname, '..');

jest.setTimeout(120000);

const MOCK_SUMMARY_RESPONSE = {
  success: true,
  summary: {
    dateRange: { from: '2026-11-01', to: '2026-12-30' },
    total: { count: 3, amount: 3250 },
    captured: { count: 2, amount: 2750 },
    failed: { count: 1, amount: 500 },
    refunded: { count: 1, amount: 250 },
    settled: { count: 2, amount: 2685, fees: 55, tax: 10 },
    methodBreakdown: {
      card: { count: 1, amount: 950 },
      netbanking: { count: 1, amount: 500 },
      upi: { count: 1, amount: 1800 },
      wallet: { count: 0, amount: 0 },
      other: { count: 0, amount: 0 }
    }
  }
};

const XSS_NAME = '<img src=x onerror="window.__xssExecuted=true">';

const MOCK_PAYMENTS_PAGE_0 = [
  {
    id: 'pay_RzpLongPaymentId000000001',
    order_id: 'order_RzpLongOrderId000000001',
    amount: 180000,
    status: 'captured',
    method: 'upi',
    user_name: 'Ananya Deshmukh',
    user_email: 'ananya@example.com',
    user_phone: '9876543210',
    created_at: 1793520000,
    captured_at: 1793520060,
    order_found: true,
    match_method: 'razorpay_order_id'
  },
  {
    id: 'pay_RzpLongPaymentId000000002',
    order_id: 'order_RzpLongOrderId000000002',
    amount: 95000,
    status: 'captured',
    method: 'card',
    user_name: XSS_NAME,
    user_email: 'rahul.k@example.com',
    user_phone: '9123456789',
    created_at: 1793606400,
    captured_at: 1793606430,
    order_found: false,
    match_method: 'none'
  },
  {
    id: 'pay_RzpLongPaymentId000000003',
    order_id: 'order_RzpLongOrderId000000003',
    amount: 50000,
    status: 'failed',
    method: 'netbanking',
    user_name: 'Kiran Kulkarni',
    user_email: 'kiran@example.com',
    user_phone: '9988776655',
    created_at: 1793692800,
    captured_at: null,
    order_found: false,
    match_method: 'none'
  }
];

const MOCK_PAYMENTS_PAGE_1 = [
  {
    id: 'pay_RzpLongPaymentId000000004',
    order_id: 'order_RzpLongOrderId000000004',
    amount: 45000,
    status: 'captured',
    method: 'upi',
    user_name: 'Meera Joshi',
    user_email: 'meera@example.com',
    user_phone: '9000011111',
    created_at: 1793779200,
    captured_at: 1793779245,
    order_found: true,
    match_method: 'razorpay_payment_id'
  }
];

const MOCK_ALL_SETTLEMENTS_RESPONSE = {
  success: true,
  settlements: {
    count: 2,
    totalAmount: 15000,
    totalFees: 300,
    totalTax: 54,
    items: [
      {
        id: 'setl_MockSettlement001',
        amount: 1000000,
        fees: 20000,
        tax: 3600,
        utr: 'UTR1234567890',
        status: 'processed',
        created_at: 1793606400
      },
      {
        id: 'setl_MockSettlement002',
        amount: 500000,
        fees: 10000,
        tax: 1800,
        utr: 'UTR0987654321',
        status: 'processed',
        created_at: 1793520000
      }
    ]
  }
};

const MOCK_ALL_REFUNDS_RESPONSE = {
  success: true,
  refunds: {
    total: { count: 3, amount: 1200 },
    processed: { count: 2, amount: 900 },
    pending: { count: 1, amount: 300 },
    failed: { count: 0, amount: 0 }
  }
};

describe('Admin Razorpay Reports UI Browser Tests (Phone & Desktop)', () => {
  let server;
  let baseUrl;
  let browser;

  beforeAll(async () => {
    const app = express();
    const transparentPng = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
      'base64'
    );
    app.get(/\.(png|jpg|jpeg|gif|webp|svg)$/i, (req, res, next) => {
      const realPath = path.join(REPO_DIR, 'public', req.path);
      if (fs.existsSync(realPath)) return next();
      res.writeHead(200, { 'Content-Type': 'image/png' });
      res.end(transparentPng);
    });
    app.get('/favicon.ico', (req, res) => res.status(204).end());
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
  });

  const viewports = [
    { name: 'Phone (375x667)', width: 375, height: 667 },
    { name: 'Desktop (1280x800)', width: 1280, height: 800 }
  ];

  for (const vp of viewports) {
    describe(`Viewport: ${vp.name}`, () => {
      test('stats, table rendering, XSS safety, filters, pagination, actions, clipboard, and overflow', async () => {
        const context = await browser.newContext({
          viewport: { width: vp.width, height: vp.height },
          permissions: ['clipboard-read', 'clipboard-write']
        });
        const page = await context.newPage();

        const pageErrors = [];
        const consoleErrors = [];
        const apiRequests = [];

        page.on('pageerror', (err) => pageErrors.push(err.message));
        page.on('console', (msg) => {
          if (msg.type() === 'error') consoleErrors.push(msg.text());
        });
        page.on('dialog', (dialog) => dialog.accept());

        await page.addInitScript(() => {
          localStorage.setItem('token', 'fake-admin-jwt-token');
          localStorage.setItem(
            'user',
            JSON.stringify({ id: 'admin_1', name: 'Admin User', email: 'admin@shreemata.com', role: 'admin' })
          );
        });

        await page.route('**/api/razorpay-reports/**', async (route) => {
          const reqUrl = new URL(route.request().url());
          apiRequests.push({ pathname: reqUrl.pathname, search: reqUrl.search, params: Object.fromEntries(reqUrl.searchParams) });

          if (reqUrl.pathname === '/api/razorpay-reports/summary') {
            await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_SUMMARY_RESPONSE) });
            return;
          }
          if (reqUrl.pathname === '/api/razorpay-reports/payments') {
            const skip = reqUrl.searchParams.get('skip');
            const payments = skip === '25' ? MOCK_PAYMENTS_PAGE_1 : MOCK_PAYMENTS_PAGE_0;
            const hasMore = skip !== '25';
            await route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({ success: true, payments, pagination: { hasMore } })
            });
            return;
          }
          if (reqUrl.pathname === '/api/razorpay-reports/all-settlements') {
            await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_ALL_SETTLEMENTS_RESPONSE) });
            return;
          }
          if (reqUrl.pathname === '/api/razorpay-reports/all-refunds') {
            await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_ALL_REFUNDS_RESPONSE) });
            return;
          }
          await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true }) });
        });

        await page.goto(`${baseUrl}/admin-razorpay-reports.html`, { waitUntil: 'networkidle' });
        await page.waitForSelector('#paymentsContainer', { state: 'visible', timeout: 8000 });

        // 1. Every stat card shows EXACTLY the value computed from mocked data
        expect((await page.textContent('#totalAmount')).trim()).toBe(`₹${(3250).toLocaleString()}`);
        expect((await page.textContent('#capturedAmount')).trim()).toBe(`₹${(2750).toLocaleString()}`);
        expect((await page.textContent('#failedAmount')).trim()).toBe(`₹${(500).toLocaleString()}`);
        expect((await page.textContent('#settledAmount')).trim()).toBe(`₹${(2685).toLocaleString()}`);
        expect((await page.textContent('#feesAmount')).trim()).toBe(`₹${(55).toLocaleString()}`);
        expect((await page.textContent('#refundedAmount')).trim()).toBe(`₹${(250).toLocaleString()}`);
        expect((await page.textContent('#netSettlement')).trim()).toBe(`₹${(2685).toLocaleString()}`);
        expect((await page.textContent('#totalFees')).trim()).toBe(`₹${(65).toLocaleString()}`);
        expect((await page.textContent('#settlementRate')).trim()).toBe('97.64%');
        expect((await page.textContent('#feePercentage')).trim()).toBe('2.36%');

        // 2. Payments list shows exactly the mocked rows
        const rows = page.locator('#paymentsTableBody tr');
        expect(await rows.count()).toBe(3);

        const firstRowCells = await rows.nth(0).locator('td').allTextContents();
        expect(firstRowCells[0].trim()).toBe('pay_RzpLongPaymentId000000001');
        expect(firstRowCells[1].trim()).toBe('order_RzpLongOrderId000000001✅');
        expect(firstRowCells[2].trim()).toBe(`₹${(1800).toLocaleString()}`);
        expect(firstRowCells[3].trim()).toBe('captured');
        expect(firstRowCells[4].trim()).toBe('upi');
        expect(firstRowCells[5].trim()).toBe('Ananya Deshmukh');
        expect(firstRowCells[6].trim()).toBe('ananya@example.com');
        expect(firstRowCells[7].trim()).toBe('9876543210');
        expect(firstRowCells[8].trim()).toBe(new Date(1793520000 * 1000).toLocaleString('en-IN'));
        expect(firstRowCells[9].trim()).toBe(new Date(1793520060 * 1000).toLocaleString('en-IN'));

        // 7. XSS payload in name is rendered as literal text and NOT executed
        const secondRowName = (await rows.nth(1).locator('td').nth(5).textContent()).trim();
        expect(secondRowName).toBe(XSS_NAME);
        expect(await page.evaluate(() => window.__xssExecuted)).toBeUndefined();

        // 5. At 375px no horizontal page scroll
        if (vp.width === 375) {
          const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
          expect(scrollWidth).toBeLessThanOrEqual(375);
        }

        // 6. Copy button puts full payment id in clipboard
        await rows.nth(0).locator('td').nth(0).locator('.copy-id-btn').click();
        const clipboardText = await page.evaluate(() => navigator.clipboard.readText());
        expect(clipboardText).toBe('pay_RzpLongPaymentId000000001');

        // 3. Clicking Load Data sends exact expected query, and Next/Previous sends expected skip/page
        apiRequests.length = 0;
        await page.fill('#fromDate', '2026-11-01');
        await page.fill('#toDate', '2026-12-30');
        await page.selectOption('#statusFilter', 'all');
        await page.selectOption('#countFilter', '25');
        await page.click('#loadBtn');
        await page.waitForSelector('#paymentsContainer', { state: 'visible' });

        expect(apiRequests).toEqual([
          {
            pathname: '/api/razorpay-reports/payments',
            search: '?from=2026-11-01&to=2026-12-30&status=all&count=25&skip=0',
            params: { from: '2026-11-01', to: '2026-12-30', status: 'all', count: '25', skip: '0' }
          }
        ]);
        expect((await page.textContent('#pageInfo')).trim()).toBe('Page 1');

        apiRequests.length = 0;
        await page.click('#nextBtn');
        await page.waitForSelector('#paymentsContainer', { state: 'visible' });
        expect(apiRequests[0].params.skip).toBe('25');
        expect((await page.textContent('#pageInfo')).trim()).toBe('Page 2');
        expect(await page.locator('#paymentsTableBody tr').count()).toBe(1);

        apiRequests.length = 0;
        await page.click('#prevBtn');
        await page.waitForSelector('#paymentsContainer', { state: 'visible' });
        expect(apiRequests[0].params.skip).toBe('0');
        expect((await page.textContent('#pageInfo')).trim()).toBe('Page 1');

        // 4. Refresh, Get ALL Settlements, View Settlement History, Get ALL Refunds call same endpoints
        apiRequests.length = 0;
        await page.click('#refreshSettlementsBtn');
        await page.waitForTimeout(150);
        expect(apiRequests.map((r) => r.pathname)).toEqual(['/api/razorpay-reports/summary']);

        apiRequests.length = 0;
        await page.click('#fetchAllSettlementsBtn');
        await page.waitForTimeout(150);
        expect(apiRequests.map((r) => r.pathname)).toEqual(['/api/razorpay-reports/all-settlements']);
        expect((await page.textContent('#settledAmount')).trim()).toBe(`₹${(15000).toLocaleString()}`);
        expect((await page.textContent('#feesAmount')).trim()).toBe(`₹${(300).toLocaleString()}`);

        apiRequests.length = 0;
        await page.click('#viewSettlementHistoryBtn');
        await page.waitForSelector('#settlementHistorySection', { state: 'visible' });
        expect(apiRequests.map((r) => r.pathname)).toEqual(['/api/razorpay-reports/all-settlements']);
        expect(await page.locator('#settlementHistoryBody tr').count()).toBe(2);

        apiRequests.length = 0;
        await page.click('#fetchAllRefundsBtn');
        await page.waitForTimeout(150);
        expect(apiRequests.map((r) => r.pathname)).toEqual(['/api/razorpay-reports/all-refunds']);
        expect((await page.textContent('#totalRefundAmount')).trim()).toBe(`₹${(1200).toLocaleString()}`);
        expect((await page.textContent('#processedRefundAmount')).trim()).toBe(`₹${(900).toLocaleString()}`);
        expect((await page.textContent('#pendingRefundAmount')).trim()).toBe(`₹${(300).toLocaleString()}`);
        expect((await page.textContent('#failedRefundAmount')).trim()).toBe(`₹${(0).toLocaleString()}`);

        expect(pageErrors).toEqual([]);
        expect(consoleErrors).toEqual([]);

        await context.close();
      });
    });
  }
});
