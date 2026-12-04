const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { test } = require('node:test');

const { authUrl, pkce, refresh, signIn } = require('../oauth');

test('pkce challenge is the S256 hash of the verifier', () => {
  const { verifier, challenge } = pkce();
  assert.equal(challenge, crypto.createHash('sha256').update(verifier).digest('base64url'));
  assert.match(verifier, /^[A-Za-z0-9_-]{43}$/);
});

test('auth url asks for a refresh token with PKCE', () => {
  const u = new URL(authUrl({ clientId: 'cid', redirectUri: 'http://127.0.0.1:1/', scopes: ['a', 'b'], challenge: 'ch', state: 's' }));
  const p = Object.fromEntries(u.searchParams);
  assert.equal(u.origin + u.pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
  assert.deepEqual(
    p,
    { client_id: 'cid', redirect_uri: 'http://127.0.0.1:1/', response_type: 'code', scope: 'a b', code_challenge: 'ch', code_challenge_method: 'S256', state: 's', access_type: 'offline', prompt: 'consent' },
  );
});

const idToken = `x.${Buffer.from(JSON.stringify({ email: 'a@b.c' })).toString('base64url')}.y`;
const tokenFetch = (calls) => async (url, init) => {
  calls.push(Object.fromEntries(init.body));
  return { ok: true, json: async () => ({ access_token: 'acc', refresh_token: 'ref', expires_in: 100, id_token: idToken }) };
};

test('sign in: loopback redirect, state check, code exchange', async () => {
  const calls = [];
  const tokens = await signIn({
    clientId: 'cid',
    clientSecret: 'sec',
    scopes: ['s'],
    fetch: tokenFetch(calls),
    openExternal: async (url) => {
      const q = new URL(url).searchParams;
      const redirect = new URL(q.get('redirect_uri'));
      assert.equal(redirect.hostname, '127.0.0.1');
      assert.equal((await fetch(`${redirect}?code=bad&state=wrong`)).status, 404); // foreign request is ignored
      const ok = await fetch(`${redirect}?code=thecode&state=${q.get('state')}`);
      assert.match(await ok.text(), /close this tab/);
    },
  });
  assert.deepEqual(tokens, { access: 'acc', refresh: 'ref', expiresIn: 100, email: 'a@b.c' });
  assert.equal(calls[0].code, 'thecode');
  assert.equal(calls[0].client_secret, 'sec');
  assert.match(calls[0].code_verifier, /^[A-Za-z0-9_-]{43}$/);
});

test('sign in: denied access resolves null', async () => {
  const tokens = await signIn({
    clientId: 'cid',
    clientSecret: 'sec',
    scopes: [],
    fetch: tokenFetch([]),
    openExternal: async (url) => {
      const q = new URL(url).searchParams;
      await fetch(`${q.get('redirect_uri')}?error=access_denied&state=${q.get('state')}`);
    },
  });
  assert.equal(tokens, null);
});

test('refresh keeps Google error codes in the message', async () => {
  const bad = async () => ({ ok: false, status: 400, json: async () => ({ error: 'invalid_grant', error_description: 'Token revoked' }) });
  await assert.rejects(refresh({ clientId: 'c', clientSecret: 's', refreshToken: 'r', fetch: bad }), /invalid_grant/);
  const calls = [];
  assert.deepEqual(await refresh({ clientId: 'c', clientSecret: 's', refreshToken: 'r', fetch: tokenFetch(calls) }), { access: 'acc', expiresIn: 100 });
  assert.equal(calls[0].grant_type, 'refresh_token');
});
