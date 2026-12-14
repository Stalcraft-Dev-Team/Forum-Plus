'use strict';

// One public FPP2 read when the extension worker cannot be reached. No storage or page data.
window.addEventListener('message', async function readProfile(event) {
  if (window === window.parent || event.source !== window.parent ||
      event.origin !== 'https://forum.exbo.net' || event.ports.length !== 1) return;
  window.removeEventListener('message', readProfile);
  var port = event.ports[0];
  var payload = null;
  try {
    var match = typeof event.data === 'string' && event.data.match(/^([dbr]):([A-Za-z0-9_-]{3,24})$/);
    if (!match) return;
    var id = match[2];
    var url = match[1] === 'd' ? 'https://dpaste.org/' + id + '/raw'
      : match[1] === 'b' ? 'https://bpa.st/raw/' + id : 'https://paste.rs/' + id;
    var response = await fetch(url, {
      credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(8000)
    });
    if (!response.ok || Number(response.headers.get('content-length')) > 32776) return;
    var text = (await response.text()).trim();
    if (/^FPP1:[A-Za-z0-9_-]{4,32768}$/.test(text)) payload = text;
  } catch (_err) {
    // The parent applies a temporary cooldown and keeps the previous avatar.
  } finally {
    port.postMessage(payload);
    port.close();
  }
});
