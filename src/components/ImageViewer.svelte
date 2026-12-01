<script lang="ts">
  import { t } from '../lib/i18n.svelte';

  /* Imagen a pantalla completa con zoom (mapas de la campaña). */
  let { src, alt = '', onclose }: { src: string; alt?: string; onclose: () => void } = $props();
  let zoom = $state(1);
  const ZOOMS = [1, 1.5, 2, 3, 4];
  const step = (d: 1 | -1) => (zoom = ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, ZOOMS.indexOf(zoom) + d))]);
  function onkey(e: KeyboardEvent) {
    if (e.key === 'Escape') onclose();
    else if (e.key === '+' || e.key === '=') step(1);
    else if (e.key === '-') step(-1);
  }
</script>

<svelte:window onkeydown={onkey} />

<div class="viewer" role="dialog" aria-modal="true" aria-label={alt || t('Imagen')}>
  <div class="bar">
    <b class="ttl">{alt}</b>
    <button class="ghost" aria-label={t('Alejar')} disabled={zoom <= 1} onclick={() => step(-1)}>−</button>
    <span class="z">{Math.round(zoom * 100)}%</span>
    <button class="ghost" aria-label={t('Acercar')} disabled={zoom >= 4} onclick={() => step(1)}>+</button>
    <a class="ghost btn" href={src} target="_blank" rel="noopener">{t('Abrir')}</a>
    <button class="ghost" aria-label={t('Cerrar')} onclick={onclose}>✕</button>
  </div>
  <div class="pane">
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
    <img {src} {alt} style:width="{zoom * 100}%" onclick={() => (zoom = zoom === 1 ? 2 : 1)} />
  </div>
</div>

<style>
  .viewer {
    position: fixed;
    inset: 0;
    z-index: 50;
    background: color-mix(in srgb, var(--bg) 96%, black);
    display: grid;
    grid-template-rows: auto 1fr;
    padding: env(safe-area-inset-top) 0 env(safe-area-inset-bottom);
  }
  .bar {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 8px 10px;
    border-bottom: 1px solid var(--line);
  }
  .ttl {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .z {
    font-size: 0.8rem;
    color: var(--muted);
    min-width: 42px;
    text-align: center;
    font-variant-numeric: tabular-nums;
  }
  .btn {
    display: inline-flex;
    align-items: center;
    padding: 0 10px;
    min-height: 40px;
    border-radius: 10px;
    color: var(--text);
    text-decoration: none;
  }
  .pane {
    overflow: auto;
    touch-action: pan-x pan-y pinch-zoom;
  }
  .pane img {
    display: block;
    max-width: none;
    margin: 0 auto;
    cursor: zoom-in;
  }
</style>
