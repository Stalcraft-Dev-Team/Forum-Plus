import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('../src/background.js', import.meta.url), 'utf8');
const payload = 'FPP1:dGVzdA';

function startBackground(fetch, data = {}) {
  let handler;
  let rule;
  const chrome = {
    runtime: {
      onInstalled: { addListener() {} },
      onMessage: { addListener(listener) { handler = listener; } }
    },
    storage: {
      local: {
        async get(keys, callback) {
          const result = Object.fromEntries(keys.map(key => [key, data[key]]));
          if (callback) callback(result);
          return result;
        },
        async set(values) { Object.assign(data, values); }
      }
    },
    declarativeNetRequest: {
      async updateDynamicRules({ addRules }) { [rule] = addRules; }
    }
  };
  vm.runInNewContext(source, { chrome, fetch, URLSearchParams, AbortSignal, setTimeout, clearTimeout });
  return {
    send(message) { return new Promise(resolve => handler(message, {}, resolve)); },
    rule
  };
}

test('publishes a profile using the dpaste.org form and accepts JSON served as HTML', async () => {
  const background = startBackground(async (url, options) => {
    assert.equal(url, 'https://dpaste.org/api/');
    assert.equal(options.method, 'POST');
    assert.deepEqual(Object.fromEntries(new URLSearchParams(options.body)), {
      content: payload,
      lexer: '_text',
      expires: '31536000',
      format: 'json'
    });
    return new Response('{"url":"https://dpaste.org/test-id"}', {
      headers: { 'Content-Type': 'text/html; charset=utf-8' }
    });
  });
  const result = await background.send({ type: 'FP_PUBLISH_SHORT_PROFILE', payload });
  assert.equal(result.code, 'FPP2:d:test-id');
});

test('resolves an uncached d: token and scopes the header rule to dpaste endpoints', async () => {
  const background = startBackground(async (url, options) => {
    assert.equal(url, 'https://dpaste.org/test-id/raw');
    assert.equal(options.credentials, 'omit');
    return new Response(payload + '\n');
  });
  assert.equal(background.rule.id, 9001);
  assert.deepEqual(Array.from(background.rule.condition.resourceTypes), ['xmlhttprequest', 'other']);
  const applies = new RegExp(background.rule.condition.regexFilter);
  assert.ok(applies.test('https://dpaste.org/api/'));
  assert.ok(applies.test('https://dpaste.org/test-id/raw'));
  assert.ok(!applies.test('https://dpaste.org/test-id'));
  assert.ok(!applies.test('https://other.example/https://dpaste.org/api/'));
  const result = await background.send({ type: 'FP_RESOLVE_SHORT_PROFILE', token: 'd:test-id' });
  assert.equal(result.payload, payload);
});

test('falls back to bpa.st when dpaste rejects publication', async () => {
  const requestedUrls = [];
  const background = startBackground(async (url) => {
    requestedUrls.push(url);
    if (url === 'https://dpaste.org/api/') return new Response('', { status: 503 });
    return Response.json({ link: 'https://bpa.st/backup-id' });
  });
  const result = await background.send({ type: 'FP_PUBLISH_SHORT_PROFILE', payload });
  assert.equal(result.code, 'FPP2:b:backup-id');
  assert.deepEqual(requestedUrls, ['https://dpaste.org/api/', 'https://bpa.st/api/v1/paste']);
});

test('retries dpaste when copying a cached fallback code', async () => {
  const data = { fpShortPublishCache: { [payload]: 'b:old-id' } };
  const urls = [];
  const background = startBackground(async (url) => {
    urls.push(url);
    return Response.json({ url: 'https://dpaste.org/new-id' });
  }, data);
  const copy = { type: 'FP_PUBLISH_SHORT_PROFILE', payload };
  assert.equal((await background.send(copy)).code, 'FPP2:d:new-id');
  assert.equal((await background.send(copy)).code, 'FPP2:d:new-id');
  assert.equal(data.fpShortPublishCache[payload], 'd:new-id');
  assert.deepEqual(urls, ['https://dpaste.org/api/']);
});
