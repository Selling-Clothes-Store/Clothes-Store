const { BakongKHQR, IndividualInfo, khqrData } = require('bakong-khqr');
const QRCode = require('qrcode');
const httpError = require('../utils/httpError');

function getConfig() {
  const rawExpiresMinutes = process.env.BAKONG_QR_EXPIRES_MINUTES;
  const config = {
    accountId: (process.env.BAKONG_ACCOUNT_ID || '').trim(),
    apiToken: (process.env.BAKONG_API_TOKEN || '').trim(),
    merchantName: process.env.BAKONG_MERCHANT_NAME || 'FASHION STORE',
    merchantCity: process.env.BAKONG_MERCHANT_CITY || 'Phnom Penh',
    apiUrl: process.env.BAKONG_API_URL || 'https://api-bakong.nbc.gov.kh',
    expiresMinutes: rawExpiresMinutes === undefined ? 5 : Number(rawExpiresMinutes)
  };
  const missing = [];
  if (!config.accountId) missing.push('BAKONG_ACCOUNT_ID');
  if (!config.apiToken) missing.push('BAKONG_API_TOKEN');
  if (!config.merchantName) missing.push('BAKONG_MERCHANT_NAME');
  if (!config.merchantCity) missing.push('BAKONG_MERCHANT_CITY');
  if (missing.length) {
    throw httpError(503, `Bakong checkout is not configured. Set ${missing.join(', ')} in backend/.env.`);
  }
  if (!Number.isInteger(config.expiresMinutes) || config.expiresMinutes < 1 || config.expiresMinutes > 10) {
    throw httpError(500, 'BAKONG_QR_EXPIRES_MINUTES must be a whole number between 1 and 10.');
  }
  if (!config.apiUrl.startsWith('https://')) {
    throw httpError(500, 'BAKONG_API_URL must use HTTPS.');
  }
  return config;
}

async function generatePaymentQr({ amount, billNumber, expiresAt }) {
  const config = getConfig();
  const currency = khqrData.currency.usd;
  const info = new IndividualInfo(
    config.accountId,
    config.merchantName,
    config.merchantCity,
    {
      amount,
      currency,
      billNumber,
      storeLabel: 'Fashion Store',
      expirationTimestamp: expiresAt.getTime()
    }
  );
  const generated = new BakongKHQR().generateIndividual(info);
  if (generated.status.code !== 0 || !generated.data || !generated.data.qr || !generated.data.md5) {
    throw httpError(502, 'Bakong could not generate a payment QR for this order.');
  }

  const qrImage = await QRCode.toDataURL(generated.data.qr, {
    errorCorrectionLevel: 'M',
    margin: 2,
    width: 280,
    color: { dark: '#211c4a', light: '#ffffff' }
  });
  return { qr: generated.data.qr, md5: generated.data.md5, qrImage, config };
}

async function checkTransaction(md5, config) {
  let response;
  try {
    response = await fetch(`${config.apiUrl.replace(/\/+$/, '')}/v1/check_transaction_by_md5`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.apiToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ md5 }),
      signal: AbortSignal.timeout(8000)
    });
  } catch (error) {
    throw httpError(502, 'Could not reach Bakong to verify this payment. Please try again.');
  }

  let result;
  try {
    result = await response.json();
  } catch (error) {
    throw httpError(502, 'Bakong returned an unreadable payment verification response.');
  }
  if (!response.ok) {
    throw httpError(502, 'Bakong could not verify this payment. Please try again.');
  }
  if (result.responseCode === 0 && result.data) return result.data;
  if (result.responseCode === 1 && Number(result.errorCode) === 1) return null;
  throw httpError(502, 'Bakong returned an unexpected payment verification result.');
}

function matchesPayment(transaction, payment, config) {
  const amount = Math.round(Number(transaction.amount) * 100) / 100;
  return Boolean(
    transaction.hash &&
    String(transaction.toAccountId || '').toLowerCase() === config.accountId.toLowerCase() &&
    transaction.currency === payment.currency &&
    Number.isFinite(amount) &&
    amount === payment.total
  );
}

module.exports = { getConfig, generatePaymentQr, checkTransaction, matchesPayment };
