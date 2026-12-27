import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const worker = fs.readFileSync(new URL('../src/background.js', import.meta.url), 'utf8');
function resolver(fetch) {
  const storage = {};
  const local = { get: async () => storage, set: async value => Object.assign(storage, value) };
  const ctx = { URL, AbortSignal, chrome: { storage: { local } }, fetch };
  vm.runInNewContext(fs.readFileSync(new URL('../src/modules/extension/core/profile-music-url.ts', import.meta.url), 'utf8'), ctx);
  vm.runInNewContext(worker.slice(worker.indexOf('const profileMusicCache')), ctx);
  return ctx.resolveProfileMusic;
}

test('SoundCloud caches client and stream, prefers MP3 and falls back to HLS', async () => {
  const calls = [];
  const resolve = resolver(async (url, opts) => {
    calls.push(url);
    assert.equal(opts.credentials, 'omit');
    const api = 'https://api-v2.soundcloud.com/media/';
    if (url === 'https://on.soundcloud.com/test123') {
      assert.equal(opts.method, 'HEAD');
      return { ok: true, url: 'https://soundcloud.com/user/first?si=test' };
    }
    if (url === 'https://soundcloud.com/') return new Response('<script src="https://a-v2.sndcdn.com/assets/test.js"></script>');
    if (url.endsWith('.js')) return new Response('client_id:"01234567890123456789012345678901"');
    assert.match(url, /client_id=01234567890123456789012345678901/);
    if (url.includes('/resolve?')) {
      const formats = url.includes('second') ? ['hls', 'hls'] : ['hls', 'progressive'];
      return Response.json({ kind: 'track', title: 'Track', media: { transcodings: formats.map((protocol, index) => ({
        format: { protocol, mime_type: protocol === 'hls' ? 'audio/mp4; codecs="mp4a.40.2"' : 'audio/mpeg' },
        url: api + (protocol === 'hls' ? 'hls' + index : protocol)
      })) } });
    }
    if (url.includes('/hls0')) return Response.json({ url: 'https://media-streaming.soundcloud.cloud.evil.test/a' });
    if (url.includes('/hls1')) return Response.json({ url: 'https://playback.media-streaming.soundcloud.cloud/a' });
    return Response.json({ url: 'https://test.sndcdn.com/' + new URL(url).pathname.slice(7) });
  });
  const first = 'https://on.soundcloud.com/test123';
  assert.equal((await resolve(first)).url, 'https://test.sndcdn.com/progressive');
  assert.equal((await resolve(first)).hls, false);
  assert.equal((await resolve('https://soundcloud.com/user/second')).hls, true);
  assert.equal(calls.length, 8);
  assert.equal(new URL(calls[3]).searchParams.get('url'), 'https://soundcloud.com/user/first');
});

test('YouTube selects direct audio only and fails safely for inaccessible tracks', async () => {
  const url = 'https://test.googlevideo.com/audio';
  const resolve = resolver(async (_, opts) => {
    const id = JSON.parse(opts.body).videoId;
    if (id === 'loginprompt') return Response.json({ playabilityStatus: { status: 'LOGIN_REQUIRED' } });
    return Response.json({
      playabilityStatus: { status: 'OK' }, videoDetails: { title: 'Test' },
      streamingData: { adaptiveFormats: [
        { mimeType: 'video/webm', url: url + 'video', bitrate: 300 },
        { mimeType: 'audio/mp4', url: 'https://googlevideo.com.evil.test/', bitrate: 200 },
        { mimeType: 'audio/webm', url: id === 'abcdefghijk' ? url : undefined, bitrate: 100 }
      ] }
    });
  });
  assert.equal((await resolve('https://youtu.be/abcdefghijk')).url, url);
  await assert.rejects(resolve('https://youtu.be/12345678901'), /format/);
  await assert.rejects(resolve('https://youtu.be/loginprompt'), /login/);
});
