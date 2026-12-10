import test from 'node:test';
import assert from 'node:assert/strict';
import { requestQr, pollQrStatus, applyQrStatus, ILinkQrError } from './ilink-qr.mjs';

function mockFetch(payload, status = 200) {
  const calls = [];
  return { calls, fetchImpl: async (url, init) => {
    calls.push({ url: String(url), init });
    return new Response(JSON.stringify(payload), { status });
  } };
}

test('requests QR using bot_type 3 and returns QR content', async () => {
  const mock = mockFetch({ qrcode: 'opaque-ticket', qrcode_img_content: 'https://weixin.example/qr' });
  assert.deepEqual(await requestQr({ fetchImpl: mock.fetchImpl }), { qrcode: 'opaque-ticket', url: 'https://weixin.example/qr' });
  assert.equal(new URL(mock.calls[0].url).searchParams.get('bot_type'), '3');
  assert.equal(mock.calls[0].init.method, 'POST');
});

test('polls status with encoded ticket and optional verify code', async () => {
  const mock = mockFetch({ status: 'scaned' });
  assert.equal((await pollQrStatus({ qrcode: 'ticket &', verifyCode: '1234', fetchImpl: mock.fetchImpl })).status, 'scaned');
  const url = new URL(mock.calls[0].url);
  assert.equal(url.searchParams.get('qrcode'), 'ticket &');
  assert.equal(url.searchParams.get('verify_code'), '1234');
});

test('maps redirect, verification, terminal and confirmed states', () => {
  assert.deepEqual(applyQrStatus({ status: 'scaned_but_redirect', redirect_host: 'idc.example' }), { state: 'redirect', nextBaseUrl: 'https://idc.example' });
  assert.equal(applyQrStatus({ status: 'need_verifycode' }).state, 'need_verifycode');
  assert.equal(applyQrStatus({ status: 'expired' }).state, 'expired');
  assert.deepEqual(applyQrStatus({ status: 'confirmed', ilink_bot_id: 'acct', bot_token: 'secret', baseurl: 'https://api.example' }), {
    state: 'confirmed', nextBaseUrl: 'https://api.example', accountId: 'acct', token: 'secret', userId: undefined,
  });
  assert.throws(() => applyQrStatus({ status: 'confirmed', ilink_bot_id: 'acct' }), ILinkQrError);
});

test('rejects malformed and failed responses', async () => {
  const missing = mockFetch({});
  await assert.rejects(requestQr({ fetchImpl: missing.fetchImpl }), /missing qrcode/);
  const failed = mockFetch({ errmsg: 'nope' }, 503);
  await assert.rejects(pollQrStatus({ qrcode: 'x', fetchImpl: failed.fetchImpl }), (e) => e instanceof ILinkQrError && e.status === 503);
  await assert.rejects(pollQrStatus({ qrcode: 'x', fetchImpl: mockFetch({ status: 'mystery' }).fetchImpl }), /unknown QR status/);
});
