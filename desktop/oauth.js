// Google's installed-app flow (PKCE + loopback redirect) for the desktop shell: Google blocks sign-in inside embedded browsers.
const crypto = require('node:crypto');
const http = require('node:http');

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const TIMEOUT_MS = 5 * 60_000;

const PAGE = `<!doctype html><meta charset="utf-8"><title>Lessonbook</title>
<body style="font:18px system-ui;text-align:center;margin-top:20vh;color:#2B2A33">
<p>You can close this tab and return to Lessonbook.</p><p>Bu sekmeyi kapatıp Lessonbook'a dönebilirsiniz.</p>`;

const b64url = (buf) => buf.toString('base64url');

function pkce() {
  const verifier = b64url(crypto.randomBytes(32));
  return { verifier, challenge: b64url(crypto.createHash('sha256').update(verifier).digest()) };
}

function authUrl({ clientId, redirectUri, scopes, challenge, state }) {
  const q = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: scopes.join(' '),
    code_challenge: challenge,
    code_challenge_method: 'S256',
    state,
    access_type: 'offline', // refresh token: the desktop app stays connected
    prompt: 'consent', // Google only returns a refresh token on consent
  });
  return `${AUTH_URL}?${q}`;
}

async function postToken(fetchFn, params) {
  const res = await fetchFn(TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params),
  });
  const json = await res.json().catch(() => ({}));
  // The message keeps Google's error code (invalid_grant = access revoked): the renderer classifies on it.
  if (!res.ok) throw new Error(`${json.error ?? 'token_error'}: ${json.error_description ?? res.status}`);
  return json;
}

const emailOf = (idToken) => {
  try {
    return JSON.parse(Buffer.from(idToken.split('.')[1], 'base64url').toString()).email;
  } catch {
    return undefined;
  }
};

let cancelPrevious;

/** Resolves with the tokens, or null when the user denied access or a newer sign-in replaced this one. */
async function signIn({ clientId, clientSecret, scopes, openExternal, fetch: fetchFn = fetch, timeoutMs = TIMEOUT_MS }) {
  if (!clientId || !clientSecret) throw new Error('no client id');
  cancelPrevious?.();
  const { verifier, challenge } = pkce();
  const state = b64url(crypto.randomBytes(16));
  let redirectUri;

  const code = await new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const url = new URL(req.url, 'http://127.0.0.1');
      if (url.pathname !== '/' || url.searchParams.get('state') !== state) return res.writeHead(404).end(); // favicon, port scanners
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(PAGE);
      const error = url.searchParams.get('error');
      finish(error === 'access_denied' ? () => resolve(null) : error ? () => reject(new Error(error)) : () => resolve(url.searchParams.get('code')));
    });
    const timer = setTimeout(() => finish(() => reject(new Error('timeout'))), timeoutMs);
    function finish(settle) {
      cancelPrevious = undefined;
      clearTimeout(timer);
      server.close();
      server.closeAllConnections();
      settle();
    }
    cancelPrevious = () => finish(() => resolve(null));
    server.once('error', (e) => finish(() => reject(e)));
    server.listen(0, '127.0.0.1', () => {
      redirectUri = `http://127.0.0.1:${server.address().port}/`;
      Promise.resolve(openExternal(authUrl({ clientId, redirectUri, scopes, challenge, state }))).catch((e) => finish(() => reject(e)));
    });
  });
  if (!code) return null;

  const t = await postToken(fetchFn, {
    client_id: clientId,
    client_secret: clientSecret,
    code,
    code_verifier: verifier,
    grant_type: 'authorization_code',
    redirect_uri: redirectUri,
  });
  return { access: t.access_token, refresh: t.refresh_token, expiresIn: t.expires_in ?? 3600, email: t.id_token && emailOf(t.id_token) };
}

async function refresh({ clientId, clientSecret, refreshToken, fetch: fetchFn = fetch }) {
  if (!clientId || !clientSecret) throw new Error('no client id');
  const t = await postToken(fetchFn, { client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken, grant_type: 'refresh_token' });
  return { access: t.access_token, expiresIn: t.expires_in ?? 3600 };
}

module.exports = { pkce, authUrl, signIn, refresh };
