export const ILINK_BASE_URL = 'https://ilinkai.weixin.qq.com';
export const DEFAULT_BOT_TYPE = '3';

export class ILinkQrError extends Error {
  constructor(message, { status, body } = {}) {
    super(message);
    this.name = 'ILinkQrError';
    this.status = status;
    this.body = body;
  }
}

async function jsonRequest(fetchImpl, url, init) {
  let response;
  try { response = await fetchImpl(url, init); }
  catch (error) { throw new ILinkQrError(`iLink request failed: ${error.message}`); }
  const raw = await response.text();
  let data;
  try { data = raw ? JSON.parse(raw) : {}; }
  catch { throw new ILinkQrError('iLink returned invalid JSON', { status: response.status }); }
  if (!response.ok) throw new ILinkQrError(`iLink returned HTTP ${response.status}`, { status: response.status, body: data });
  return data;
}

export async function requestQr({ fetchImpl = fetch, baseUrl = ILINK_BASE_URL, botType = DEFAULT_BOT_TYPE, signal } = {}) {
  const url = new URL('/ilink/bot/get_bot_qrcode', baseUrl);
  url.searchParams.set('bot_type', botType);
  const data = await jsonRequest(fetchImpl, url, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}), signal,
  });
  if (typeof data.qrcode !== 'string' || typeof data.qrcode_img_content !== 'string') {
    throw new ILinkQrError('iLink QR response is missing qrcode or qrcode_img_content', { body: data });
  }
  return { qrcode: data.qrcode, url: data.qrcode_img_content };
}

export async function pollQrStatus({ qrcode, fetchImpl = fetch, baseUrl = ILINK_BASE_URL, verifyCode, signal } = {}) {
  if (!qrcode) throw new TypeError('qrcode is required');
  const url = new URL('/ilink/bot/get_qrcode_status', baseUrl);
  url.searchParams.set('qrcode', qrcode);
  if (verifyCode) url.searchParams.set('verify_code', verifyCode);
  const data = await jsonRequest(fetchImpl, url, { method: 'GET', signal });
  const valid = new Set(['wait', 'scaned', 'confirmed', 'expired', 'scaned_but_redirect', 'need_verifycode', 'confirmed_but_need_verifycode', 'verify_code_blocked', 'binded_redirect']);
  if (!valid.has(data.status)) throw new ILinkQrError('iLink returned an unknown QR status', { body: data });
  return data;
}

export function applyQrStatus(status, currentBaseUrl = ILINK_BASE_URL) {
  switch (status?.status) {
    case 'wait': case 'scaned': return { state: status.status, nextBaseUrl: currentBaseUrl };
    case 'scaned_but_redirect':
      return status.redirect_host
        ? { state: 'redirect', nextBaseUrl: `https://${status.redirect_host}` }
        : { state: 'scaned_but_redirect', nextBaseUrl: currentBaseUrl };
    case 'need_verifycode': case 'confirmed_but_need_verifycode': return { state: 'need_verifycode', nextBaseUrl: currentBaseUrl };
    case 'verify_code_blocked': case 'expired': case 'binded_redirect':
      return { state: status.status, nextBaseUrl: currentBaseUrl };
    case 'confirmed':
      if (!status.ilink_bot_id || !status.bot_token) throw new ILinkQrError('Confirmed QR response is missing bot credentials');
      return { state: 'confirmed', nextBaseUrl: status.baseurl || currentBaseUrl, accountId: status.ilink_bot_id, token: status.bot_token, userId: status.ilink_user_id };
    default: throw new ILinkQrError('Unsupported QR status');
  }
}
