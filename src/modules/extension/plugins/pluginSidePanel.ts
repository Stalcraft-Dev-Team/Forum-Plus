import { SIDE_PANEL_ID, type ActiveRuntimeEntry } from './pluginSandbox';

let anchorPanelEl: HTMLElement | null = null;
let openPanelPluginId = '';
let onPanelClose: (() => void) | undefined;
let resizeBound = false;

export function setSidePanelAnchor(anchor?: HTMLElement | null): void {
  if (anchor) anchorPanelEl = anchor;
}

export function getOpenSidePanelPluginId(): string {
  return openPanelPluginId;
}

function getHostPanel(anchor?: HTMLElement | null): HTMLElement | null {
  if (anchor && anchor.isConnected) return anchor;
  if (anchorPanelEl && anchorPanelEl.isConnected) return anchorPanelEl;
  return document.getElementById('exbo-qr-theme-panel');
}

function resolveThemeId(anchor?: HTMLElement | null): string {
  return getHostPanel(anchor)?.getAttribute('data-ext-theme') || 'classic';
}

function clearHostDockState(anchor?: HTMLElement | null): void {
  const host = getHostPanel(anchor);
  if (!host) return;
  host.classList.remove('fp-has-side-panel');
  host.removeAttribute('data-side-dock');
}

export function positionSidePanel(sideEl: HTMLElement): void {
  const host = getHostPanel();
  if (!host) return;

  const cs = window.getComputedStyle(host);
  const rect = host.getBoundingClientRect();
  const isLeftHost = host.getAttribute('data-side') === 'left';
  const vw = window.innerWidth || 1280;
  const hostWidth = Math.round(host.offsetWidth || rect.width || 364);
  const topCss = cs.top && cs.top !== 'auto' ? cs.top : '14px';
  const bottomCss = cs.bottom && cs.bottom !== 'auto' ? cs.bottom : '14px';
  const parsedLeft = parseFloat(cs.left);
  const parsedRight = parseFloat(cs.right);
  const edgeOffset = isLeftHost
    ? (Number.isFinite(parsedLeft) ? parsedLeft : 14)
    : (Number.isFinite(parsedRight) ? parsedRight : 14);
  const seamGap = 0;
  const maxAvail = vw - edgeOffset - hostWidth - seamGap - 12;
  const width = Math.max(280, Math.min(378, Math.floor(maxAvail)));

  if (maxAvail < 260) {
    sideEl.classList.add('is-stacked-fallback');
    sideEl.style.top = topCss;
    sideEl.style.bottom = bottomCss;
    sideEl.style.left = '12px';
    sideEl.style.right = '12px';
    sideEl.style.width = 'auto';
    clearHostDockState(host);
  } else if (isLeftHost) {
    sideEl.classList.remove('is-stacked-fallback');
    sideEl.style.top = topCss;
    sideEl.style.bottom = bottomCss;
    sideEl.style.left = Math.round(edgeOffset + hostWidth + seamGap) + 'px';
    sideEl.style.right = 'auto';
    sideEl.style.width = width + 'px';
    host.classList.add('fp-has-side-panel');
    host.setAttribute('data-side-dock', 'right');
  } else {
    sideEl.classList.remove('is-stacked-fallback');
    sideEl.style.top = topCss;
    sideEl.style.bottom = bottomCss;
    sideEl.style.left = 'auto';
    sideEl.style.right = Math.round(edgeOffset + hostWidth + seamGap) + 'px';
    sideEl.style.width = width + 'px';
    host.classList.add('fp-has-side-panel');
    host.setAttribute('data-side-dock', 'left');
  }

  sideEl.setAttribute('data-side', isLeftHost ? 'right' : 'left');
  sideEl.setAttribute('data-ext-theme', resolveThemeId(host));
}

function ensureSidePanelEl(): HTMLElement {
  let sideEl = document.getElementById(SIDE_PANEL_ID);
  if (sideEl) return sideEl;
  sideEl = document.createElement('aside');
  sideEl.id = SIDE_PANEL_ID;
  sideEl.hidden = true;
  sideEl.setAttribute('aria-label', 'Панель модуля Forum+');
  sideEl.setAttribute('data-ext-theme', resolveThemeId());
  sideEl.innerHTML = [
    '<div class="fp-panel-snowcap" aria-hidden="true"><svg viewBox="0 0 400 26" preserveAspectRatio="none"><path d="M0,0 L400,0 L400,11 Q368,21 334,12 Q296,3 256,16 Q216,24 176,12 Q132,3 92,17 Q46,24 0,13 Z" fill="rgba(224,242,254,0.92)"/><path d="M0,0 L400,0 L400,6 Q350,14 295,6 Q238,16 184,7 Q122,16 62,8 Q28,13 0,7 Z" fill="#ffffff"/></svg></div>',
    '<div class="fp-panel-garland" aria-hidden="true"><span class="fp-pg-bulb"></span><span class="fp-pg-bulb"></span><span class="fp-pg-bulb"></span><span class="fp-pg-bulb"></span><span class="fp-pg-bulb"></span><span class="fp-pg-bulb"></span><span class="fp-pg-bulb"></span><span class="fp-pg-bulb"></span><span class="fp-pg-bulb"></span><span class="fp-pg-bulb"></span><span class="fp-pg-bulb"></span><span class="fp-pg-bulb"></span><span class="fp-pg-bulb"></span><span class="fp-pg-bulb"></span></div>',
    '<div class="fp-plug-side-head">',
    '  <div class="fp-plug-side-titles">',
    '    <h4 data-plug-panel-title>Модуль</h4>',
    '    <div class="fp-plug-side-sub" data-plug-panel-sub></div>',
    '  </div>',
    '  <button type="button" class="fp-close-btn" data-plug-panel-close aria-label="Закрыть панель модуля">✕</button>',
    '</div>',
    '<div class="fp-plug-side-body" data-plug-panel-body></div>',
  ].join('');
  sideEl.querySelector('[data-plug-panel-close]')?.addEventListener('click', (e) => {
    e.stopPropagation();
    closeSidePanel();
  });
  (document.body || document.documentElement).appendChild(sideEl);

  if (!resizeBound) {
    resizeBound = true;
    const syncIfOpen = () => {
      const el = document.getElementById(SIDE_PANEL_ID);
      if (el && !el.hidden) positionSidePanel(el);
    };
    window.addEventListener('resize', syncIfOpen);
    const host = getHostPanel();
    if (host && typeof ResizeObserver === 'function') {
      new ResizeObserver(syncIfOpen).observe(host);
    }
  }
  return sideEl;
}

export function closeSidePanel(): void {
  const sideEl = document.getElementById(SIDE_PANEL_ID);
  const host = getHostPanel();
  const focusBack = sideEl?.contains(document.activeElement)
    ? host?.querySelector<HTMLElement>('.fp-view:not([hidden]) .fp-mod-card.is-open .fp-mod-open-btn')
    : null;
  openPanelPluginId = '';
  const cleanup = onPanelClose;
  onPanelClose = undefined;
  cleanup?.();
  if (sideEl) {
    sideEl.hidden = true;
    sideEl.removeAttribute('data-plugin-id');
    sideEl.querySelector('[data-plug-panel-body]')?.replaceChildren();
  }
  host?.querySelectorAll('.fp-mod-card.is-open').forEach((card) => {
    card.classList.remove('is-open');
    const button = card.querySelector('.fp-mod-open-btn');
    if (button) button.textContent = 'Настроить';
  });
  clearHostDockState(host);
  focusBack?.focus({ preventScroll: true });
}

export function syncSidePanelLayout(anchor?: HTMLElement | null): void {
  if (anchor) anchorPanelEl = anchor;
  const sideEl = document.getElementById(SIDE_PANEL_ID);
  if (!sideEl) return;
  sideEl.setAttribute('data-ext-theme', resolveThemeId(anchor));
  if (!sideEl.hidden) positionSidePanel(sideEl);
}

export function renderSidePanelForPlugin(
  pluginId: string,
  activePlugins: Map<string, ActiveRuntimeEntry>
): boolean {
  const entry = activePlugins.get(pluginId);
  if (!entry?.panel) return false;
  const opening = openPanelPluginId !== pluginId;
  if (openPanelPluginId && openPanelPluginId !== pluginId) closeSidePanel();
  onPanelClose = entry.panel.onClose;
  const sideEl = ensureSidePanelEl();
  sideEl.setAttribute('data-plugin-id', pluginId);
  const titleEl = sideEl.querySelector<HTMLElement>('[data-plug-panel-title]');
  const subEl = sideEl.querySelector<HTMLElement>('[data-plug-panel-sub]');
  const bodyEl = sideEl.querySelector<HTMLElement>('[data-plug-panel-body]');
  if (titleEl) titleEl.textContent = entry.panel.title;
  if (subEl) subEl.textContent = entry.panel.subtitle || '';
  if (bodyEl) {
    try {
      entry.panel.render(bodyEl);
    } catch (err) {
      console.error('[Forum+ Isolated Plugin Error]', pluginId, err);
      bodyEl.textContent = 'Ошибка отрисовки модуля.';
    }
  }
  sideEl.hidden = false;
  positionSidePanel(sideEl);
  openPanelPluginId = pluginId;
  if (opening) sideEl.querySelector<HTMLElement>('[data-plug-panel-close]')?.focus({ preventScroll: true });
  return true;
}
