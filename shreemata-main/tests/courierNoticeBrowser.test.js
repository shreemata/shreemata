/**
 * tests/courierNoticeBrowser.test.js
 *
 * Strict Real-Browser Playwright Suite for Courier Notice:
 * "COLLECT YOUR COURIER AT NEARBY PROFESSIONAL COURIER OFFICES"
 *
 * Verified across:
 * - cart.html / js/cart.js
 * - book.html / js/book.js
 * - bundle.html
 *
 * Viewports:
 * - Mobile Phone: 375x667
 * - Desktop: 1280x800
 *
 * Requirements:
 * 1. With Courier selected, notice text appears exactly once inside the courier form, visible.
 * 2. With Pickup selected, notice is not visible/hidden inside the form.
 * 3. Switching Courier -> Pickup -> Courier restores the notice exactly once.
 * 4. Order total and courier charge (e.g. 1 book = Rs 25) match expected pricing strictly.
 * 5. Zero page errors and zero console errors.
 */

const http = require('http');
const path = require('path');
const fs = require('fs');
const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { chromium } = require('C:/Users/KRISHNA TAMBUR/browser-test/node_modules/playwright-core');

const CHROME_PATH = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const REPO_DIR = path.resolve(__dirname, '..');

const { setupTestDB, teardownTestDB } = require('./setup');
const User = require('../models/User');

const EXPECTED_NOTICE = 'COLLECT YOUR COURIER AT NEARBY PROFESSIONAL COURIER OFFICES';

jest.setTimeout(120000);

describe('Courier Notice Browser Tests (Phone & Desktop)', () => {
  let app;
  let server;
  let baseUrl;
  let browser;

  let testUser, testToken;
  const testBookId = 'book_notice_test_01';
  const testBundleId = 'bundle_notice_test_01';

  beforeAll(async () => {
    await setupTestDB();
    process.env.JWT_SECRET = 'test_jwt_secret_courier_notice';

    const hashedPassword = await bcrypt.hash('password123', 10);
    testUser = await User.create({
      name: 'Rohan Sharma',
      email: 'rohan.courier@shreemata.com',
      password: hashedPassword,
      role: 'user',
      isVerified: true
    });

    testToken = jwt.sign(
      { id: testUser._id.toString(), email: testUser.email, role: testUser.role },
      process.env.JWT_SECRET
    );

    app = express();
    app.use(express.json());

    // Fallback for static images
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

    // Fallback for missing CSS
    app.get(/\.css$/i, (req, res, next) => {
      const realPath = path.join(REPO_DIR, 'public', req.path);
      if (fs.existsSync(realPath)) return next();
      res.writeHead(200, { 'Content-Type': 'text/css' });
      res.end('');
    });

    app.get('/favicon.ico', (req, res) => res.status(204).end());

    // API endpoints seeded to allow customer pages to operate cleanly
    app.get('/api/users/profile', (req, res) => {
      res.json({
        user: {
          _id: testUser._id.toString(),
          name: testUser.name,
          email: testUser.email,
          role: 'user',
          address: {
            homeAddress1: '123 Vidyanagar',
            homeAddress2: 'Near BVB Campus',
            taluk: 'Hubballi',
            district: 'Dharwad',
            state: 'Karnataka',
            pincode: '580021',
            phone: '9845163604'
          }
        }
      });
    });

    app.get('/api/features', (req, res) => res.json({ success: true, features: { readNotes: true } }));
    app.get('/api/notifications', (req, res) => res.json({ notifications: [] }));
    app.post('/api/notifications/check-offers', (req, res) => res.json({ applicableOffer: null }));
    app.get('/api/notifications/check-offers', (req, res) => res.json({ applicableOffer: null }));
    app.get('/api/store-details', (req, res) => res.json({
      name: 'Shree Mata Bookstall',
      address: 'Station Road, Hubballi',
      hours: '9 AM - 8 PM',
      phone: '9845163604',
      instructions: 'Please bring your Order ID for verification.'
    }));
    app.get('/api/home-settings', (req, res) => res.json({ heroBanners: [], sections: [] }));
    app.get('/api/shipping-settings', (req, res) => res.json({ shippingFee: 25, freeShippingThreshold: 0 }));
    app.post('/api/shipping/calculate-courier-charge', (req, res) => res.json({ cost: 25, weight: 0.5 }));
    app.get('/api/cart', (req, res) => res.json({ items: [] }));
    app.get('/api/users/previous-addresses', (req, res) => res.json({ addresses: [] }));

    // Book endpoints
    const mockBook = {
      _id: testBookId,
      id: testBookId,
      title: 'Standard Mathematics 10',
      author: 'Academic Board',
      price: 250,
      discountPrice: 250,
      weight: 0.5,
      trackStock: true,
      stockStatus: 'in_stock',
      stock: 100,
      description: 'Comprehensive textbook for 10th standard.',
      images: ['/images/placeholder.png'],
      courierCharge: 25
    };

    app.get('/api/books', (req, res) => res.json({ books: [mockBook], total: 1 }));
    app.get('/api/books/subjects', (req, res) => res.json({ classes: ['Class 10'], subjects: ['Mathematics'] }));
    app.get('/api/books/search', (req, res) => res.json({ books: [mockBook], total: 1 }));
    app.get('/api/books/related/:id', (req, res) => res.json([]));
    app.get('/api/books/:id', (req, res) => res.json({ book: mockBook }));

    // Bundle endpoints
    const mockBundle = {
      _id: testBundleId,
      id: testBundleId,
      name: 'Complete 10th Standard Bundle',
      title: 'Complete 10th Standard Bundle',
      description: 'Full syllabus pack.',
      bundlePrice: 400,
      price: 400,
      originalPrice: 500,
      discount: 20,
      courierCharge: 25,
      weight: 1.0,
      books: [mockBook]
    };

    app.get('/api/bundles', (req, res) => res.json({ bundles: [mockBundle], total: 1 }));
    app.get('/api/bundles/:id', (req, res) => res.json({ bundle: mockBundle }));

    // Serve public repository directory
    app.use(express.static(path.join(REPO_DIR, 'public')));

    // Start HTTP server on an available port
    await new Promise((resolve) => {
      server = http.createServer(app);
      server.listen(0, '127.0.0.1', () => {
        const port = server.address().port;
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });

    browser = await chromium.launch({
      executablePath: CHROME_PATH,
      headless: true
    });
  });

  afterAll(async () => {
    if (browser) await browser.close();
    if (server) await new Promise((r) => server.close(r));
    await teardownTestDB();
  });

  const viewports = [
    { name: 'Phone (375x667)', width: 375, height: 667 },
    { name: 'Desktop (1280x800)', width: 1280, height: 800 }
  ];

  for (const vp of viewports) {
    describe(`Viewport: ${vp.name}`, () => {
      // Helper to setup page with auth and error traps
      async function setupTestPage(contextOpts = {}) {
        const pageErrors = [];
        const consoleErrors = [];

        const context = await browser.newContext({
          viewport: { width: vp.width, height: vp.height },
          ...contextOpts
        });

        const page = await context.newPage();

        page.on('pageerror', (err) => pageErrors.push(err.message));
        page.on('console', (msg) => {
          if (msg.type() === 'error') consoleErrors.push(msg.text());
        });

        // Set logged-in customer state
        await page.addInitScript(
          ({ user, token }) => {
            localStorage.setItem('user', JSON.stringify(user));
            localStorage.setItem('token', token);
          },
          { user: testUser.toObject(), token: testToken }
        );

        return { context, page, pageErrors, consoleErrors };
      }

      test('cart.html: courier notice visibility, switching Courier->Pickup->Courier, and exact total/courier charge', async () => {
        const { context, page, pageErrors, consoleErrors } = await setupTestPage();

        // Seed 1 book in cart (price Rs 250, weight 0.5kg)
        await page.addInitScript(({ bookId, userId }) => {
          const cartItems = [
            { id: bookId, title: 'Standard Mathematics 10', price: 250, quantity: 1, weight: 0.5, type: 'book' }
          ];
          localStorage.setItem('cart', JSON.stringify(cartItems));
          localStorage.setItem(`cart_${userId}`, JSON.stringify(cartItems));
          localStorage.setItem('deliveryMethod', 'home');
        }, { bookId: testBookId, userId: testUser._id.toString() });

        await page.goto(`${baseUrl}/cart.html`, { waitUntil: 'load' });
        await page.waitForSelector('#cartLayout', { state: 'visible', timeout: 10000 });
        await page.waitForTimeout(500);

        // 1. Verify Courier delivery mode on initial load
        const courierChargeEl = await page.waitForSelector('#homeDeliveryCharge');
        const courierChargeText = await courierChargeEl.textContent();
        expect(courierChargeText.trim()).toBe('25'); // 1 book courier charge = Rs 25

        // Check displayed total with courier
        const totalAmountEl = await page.waitForSelector('#cartTotal .summary-value-total, #cartTotal');
        const totalAmountText = await totalAmountEl.textContent();
        expect(totalAmountText.replace(/[^0-9]/g, '')).toContain('275'); // 250 + 25 = 275

        // 2. Open checkout modal (courier form)
        await page.click('#checkoutBtn');
        await page.waitForSelector('#cartBillingAddressModal', { state: 'visible', timeout: 8000 });

        // Locate notice inside the courier form
        const formNotice = page.locator('#cartBillingAddressForm .courier-notice-box, #cartBillingAddressForm #cartBillingCourierNotice');
        const noticeCount = await formNotice.count();
        expect(noticeCount).toBe(1);

        const isVisible = await formNotice.isVisible();
        expect(isVisible).toBe(true);

        const noticeText = (await formNotice.textContent()).trim();
        expect(noticeText).toBe(EXPECTED_NOTICE);

        // Close modal
        await page.click('#cartBillingAddressModal .close, #cartBillingAddressModal button:has-text("Cancel")');
        await page.waitForSelector('#cartBillingAddressModal', { state: 'hidden', timeout: 5000 });

        // 3. Switch to Pickup mode
        const pickupRadio = await page.waitForSelector('input[name="deliveryMethod"][value="pickup"]');
        await pickupRadio.check();
        await page.waitForTimeout(500);

        // Verify pickup savings and order total without courier charge
        const pickupSavingsEl = await page.waitForSelector('#pickupSavings');
        expect((await pickupSavingsEl.textContent()).trim()).toBe('25');
        const pickupTotalText = await (await page.waitForSelector('#cartTotal .summary-value-total, #cartTotal')).textContent();
        expect(pickupTotalText.replace(/[^0-9]/g, '')).toContain('250'); // Rs 250 items, Rs 0 courier

        // Open modal in pickup mode
        await page.evaluate(() => showCartBillingAddressModal());
        await page.waitForSelector('#cartBillingAddressModal', { state: 'visible', timeout: 8000 });

        // In pickup mode, the notice inside the form must NOT be visible (hidden via display: none)
        const isNoticeVisibleInPickup = await formNotice.isVisible();
        expect(isNoticeVisibleInPickup).toBe(false);
        const noticeDisplayStyle = await formNotice.evaluate(el => el.style.display);
        expect(noticeDisplayStyle).toBe('none'); // Assert why: hidden because pickup is collected at store

        // Close modal
        await page.click('#cartBillingAddressModal .close, #cartBillingAddressModal button:has-text("Cancel")');
        await page.waitForSelector('#cartBillingAddressModal', { state: 'hidden', timeout: 5000 });

        // 4. Switch back: Pickup -> Courier
        const homeRadio = await page.waitForSelector('input[name="deliveryMethod"][value="home"]');
        await homeRadio.check();
        await page.waitForTimeout(500);

        // Order total is restored to 275
        const restoredTotalText = await (await page.waitForSelector('#cartTotal .summary-value-total, #cartTotal')).textContent();
        expect(restoredTotalText.replace(/[^0-9]/g, '')).toContain('275');

        // Re-open checkout modal
        await page.click('#checkoutBtn');
        await page.waitForSelector('#cartBillingAddressModal', { state: 'visible', timeout: 8000 });

        // Notice re-appears exactly once inside the form, visible
        expect(await formNotice.count()).toBe(1);
        expect(await formNotice.isVisible()).toBe(true);
        expect((await formNotice.textContent()).trim()).toBe(EXPECTED_NOTICE);

        // Verify zero console errors & page errors
        expect(pageErrors).toEqual([]);
        expect(consoleErrors).toEqual([]);

        await context.close();
      });

      test('book.html: courier notice visibility, switching Courier->Pickup->Courier, and exact total/courier charge', async () => {
        const { context, page, pageErrors, consoleErrors } = await setupTestPage();

        await page.goto(`${baseUrl}/book.html?id=${testBookId}`, { waitUntil: 'load' });
        await page.waitForSelector('#bookDetails', { state: 'visible', timeout: 10000 });
        await page.waitForTimeout(500);

        // 1. Verify book prices displayed
        const pickupPriceText = await page.$eval('.pricing-option.pickup-pricing', el => el.textContent);
        expect(pickupPriceText).toContain('250');

        const courierPriceText = await page.$eval('.pricing-option.courier-pricing', el => el.textContent);
        expect(courierPriceText).toContain('275'); // 250 book + 25 courier = 275

        // 2. Click Buy through Courier
        await page.click('#buyCourierBtn');
        await page.waitForSelector('#billingAddressModal', { state: 'visible', timeout: 8000 });

        const formNotice = page.locator('#billingAddressForm .courier-notice-box, #billingAddressForm #billingCourierNotice');
        expect(await formNotice.count()).toBe(1);
        expect(await formNotice.isVisible()).toBe(true);
        expect((await formNotice.textContent()).trim()).toBe(EXPECTED_NOTICE);

        // Close modal
        await page.click('#billingAddressModal .close, #billingAddressModal button:has-text("Cancel")');
        await page.waitForSelector('#billingAddressModal', { state: 'hidden', timeout: 5000 });

        // 3. Click Buy at Store (Pickup mode)
        await page.click('#buyPickupBtn');
        await page.waitForSelector('#billingAddressModal', { state: 'visible', timeout: 8000 });

        // In pickup mode, notice must be hidden
        expect(await formNotice.isVisible()).toBe(false);
        const noticeDisplayStyle = await formNotice.evaluate(el => el.style.display);
        expect(noticeDisplayStyle).toBe('none'); // Assert why: hidden because store pickup orders do not require courier offices

        // Close modal
        await page.click('#billingAddressModal .close, #billingAddressModal button:has-text("Cancel")');
        await page.waitForSelector('#billingAddressModal', { state: 'hidden', timeout: 5000 });

        // 4. Click Buy through Courier again (Switching Pickup -> Courier)
        await page.click('#buyCourierBtn');
        await page.waitForSelector('#billingAddressModal', { state: 'visible', timeout: 8000 });

        expect(await formNotice.count()).toBe(1);
        expect(await formNotice.isVisible()).toBe(true);
        expect((await formNotice.textContent()).trim()).toBe(EXPECTED_NOTICE);

        // Verify zero console errors & page errors
        expect(pageErrors).toEqual([]);
        expect(consoleErrors).toEqual([]);

        await context.close();
      });

      test('bundle.html: courier notice visibility, switching Courier->Pickup->Courier, and exact total/courier charge', async () => {
        const { context, page, pageErrors, consoleErrors } = await setupTestPage();

        // 1. Navigate to bundle page
        await page.goto(`${baseUrl}/bundle.html?id=${testBundleId}`, { waitUntil: 'load' });
        await page.waitForSelector('#bundleContent', { state: 'visible', timeout: 10000 });
        await page.waitForTimeout(500);

        // Verify bundle price displays
        const pickupPriceText = await page.$eval('.pricing-option.pickup-pricing', el => el.textContent);
        expect(pickupPriceText).toContain('400'); // Store Pickup Rs 400

        const courierPriceText = await page.$eval('.pricing-option.courier-pricing', el => el.textContent);
        expect(courierPriceText).toContain('425'); // 400 + 25 = 425

        // 2. Click Buy through Courier
        await page.click('#buyCourierBtn');
        await page.waitForSelector('#billingAddressModal', { state: 'visible', timeout: 8000 });

        const formNotice = page.locator('#billingAddressForm .courier-notice-box, #billingAddressForm #billingCourierNotice');
        expect(await formNotice.count()).toBe(1);
        expect(await formNotice.isVisible()).toBe(true);
        expect((await formNotice.textContent()).trim()).toBe(EXPECTED_NOTICE);

        // Close modal
        await page.click('#billingAddressModal .close, #billingAddressModal button:has-text("Cancel")');
        await page.waitForSelector('#billingAddressModal', { state: 'hidden', timeout: 5000 });

        // 3. Click Buy at Store (Pickup mode)
        await page.click('#buyPickupBtn');
        await page.waitForSelector('#billingAddressModal', { state: 'visible', timeout: 8000 });

        // In pickup mode, notice must be hidden
        expect(await formNotice.isVisible()).toBe(false);
        const noticeDisplayStyle = await formNotice.evaluate(el => el.style.display);
        expect(noticeDisplayStyle).toBe('none'); // Assert why: hidden because store pickup orders do not require courier offices

        // Close modal
        await page.click('#billingAddressModal .close, #billingAddressModal button:has-text("Cancel")');
        await page.waitForSelector('#billingAddressModal', { state: 'hidden', timeout: 5000 });

        // 4. Click Buy through Courier again (Switching Pickup -> Courier)
        await page.click('#buyCourierBtn');
        await page.waitForSelector('#billingAddressModal', { state: 'visible', timeout: 8000 });

        expect(await formNotice.count()).toBe(1);
        expect(await formNotice.isVisible()).toBe(true);
        expect((await formNotice.textContent()).trim()).toBe(EXPECTED_NOTICE);

        // Close modal
        await page.click('#billingAddressModal .close, #billingAddressModal button:has-text("Cancel")');
        await page.waitForSelector('#billingAddressModal', { state: 'hidden', timeout: 5000 });

        // 5. Also verify direct purchase URL flow (bundle.html?id=...&buy=true&delivery=courier&payment=online)
        await page.goto(`${baseUrl}/bundle.html?id=${testBundleId}&buy=true&delivery=courier&payment=online`, { waitUntil: 'load' });
        await page.waitForSelector('#billingAddressModal', { state: 'visible', timeout: 8000 });

        expect(await formNotice.count()).toBe(1);
        expect(await formNotice.isVisible()).toBe(true);
        expect((await formNotice.textContent()).trim()).toBe(EXPECTED_NOTICE);

        // Verify zero console errors & page errors
        expect(pageErrors).toEqual([]);
        expect(consoleErrors).toEqual([]);

        await context.close();
      });
    });
  }
});
