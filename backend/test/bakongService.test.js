const assert = require('node:assert/strict');
const { after, test } = require('node:test');
const { BakongKHQR } = require('bakong-khqr');
const bakongService = require('../services/bakongService');

const originalEnvironment = {
  accountId: process.env.BAKONG_ACCOUNT_ID,
  apiToken: process.env.BAKONG_API_TOKEN,
  merchantName: process.env.BAKONG_MERCHANT_NAME,
  merchantCity: process.env.BAKONG_MERCHANT_CITY
};

function configureBakong() {
  process.env.BAKONG_ACCOUNT_ID = 'fashion-store@bank';
  process.env.BAKONG_API_TOKEN = 'test-token';
  process.env.BAKONG_MERCHANT_NAME = 'FASHION STORE';
  process.env.BAKONG_MERCHANT_CITY = 'Phnom Penh';
}

after(() => {
  if (originalEnvironment.accountId === undefined) delete process.env.BAKONG_ACCOUNT_ID;
  else process.env.BAKONG_ACCOUNT_ID = originalEnvironment.accountId;
  if (originalEnvironment.apiToken === undefined) delete process.env.BAKONG_API_TOKEN;
  else process.env.BAKONG_API_TOKEN = originalEnvironment.apiToken;
  if (originalEnvironment.merchantName === undefined) delete process.env.BAKONG_MERCHANT_NAME;
  else process.env.BAKONG_MERCHANT_NAME = originalEnvironment.merchantName;
  if (originalEnvironment.merchantCity === undefined) delete process.env.BAKONG_MERCHANT_CITY;
  else process.env.BAKONG_MERCHANT_CITY = originalEnvironment.merchantCity;
});

test('payment QR includes the order amount and produces a scan-ready image', async () => {
  configureBakong();
  const expiresAt = new Date(Date.now() + 300000);
  const payment = await bakongService.generatePaymentQr({
    amount: 12.34,
    billNumber: 'order-123',
    expiresAt
  });
  const decoded = BakongKHQR.decode(payment.qr);

  assert.equal(payment.md5.length, 32);
  assert.match(payment.qrImage, /^data:image\/png;base64,/);
  assert.equal(decoded.status.code, 0);
  assert.equal(Number(decoded.data.transactionAmount), 12.34);
  assert.equal(decoded.data.transactionCurrency, '840');
  assert.equal(decoded.data.pointofInitiationMethod, '12');
  assert.equal(Number(decoded.data.expirationTimestamp), expiresAt.getTime());
});

test('Bakong transaction must match account, currency, and exact order total', () => {
  configureBakong();
  const config = bakongService.getConfig();
  const payment = { total: 12.34, currency: 'USD' };
  const transaction = {
    hash: 'confirmed-hash',
    toAccountId: 'fashion-store@bank',
    currency: 'USD',
    amount: 12.34
  };

  assert.equal(bakongService.matchesPayment(transaction, payment, config), true);
  assert.equal(bakongService.matchesPayment({ ...transaction, amount: 12.35 }, payment, config), false);
  assert.equal(bakongService.matchesPayment({ ...transaction, currency: 'KHR' }, payment, config), false);
  assert.equal(bakongService.matchesPayment({ ...transaction, toAccountId: 'other@bank' }, payment, config), false);
});

test('payment status lookup uses the server token and treats an unseen QR as pending', async (context) => {
  configureBakong();
  const originalFetch = global.fetch;
  context.after(() => {
    global.fetch = originalFetch;
  });
  global.fetch = async (url, options) => {
    assert.equal(url, 'https://api-bakong.nbc.gov.kh/v1/check_transaction_by_md5');
    assert.equal(options.headers.Authorization, 'Bearer test-token');
    assert.deepEqual(JSON.parse(options.body), { md5: 'qr-md5' });
    return {
      ok: true,
      json: async () => ({ responseCode: 1, errorCode: 1, data: null })
    };
  };

  assert.equal(await bakongService.checkTransaction('qr-md5', bakongService.getConfig()), null);
});

test('checkout reports missing merchant account and token configuration', async () => {
  delete process.env.BAKONG_ACCOUNT_ID;
  delete process.env.BAKONG_API_TOKEN;

  await assert.rejects(
    bakongService.generatePaymentQr({
      amount: 12.34,
      billNumber: 'order-123',
      expiresAt: new Date(Date.now() + 300000)
    }),
    /BAKONG_ACCOUNT_ID, BAKONG_API_TOKEN/
  );
});
