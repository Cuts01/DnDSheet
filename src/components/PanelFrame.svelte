<script lang="ts">
  import { t } from '../lib/i18n.svelte';

  /*
   * Panel del alumno del DM dentro de la app. Se baja el HTML del repo y se muestra en un iframe
   * (GitHub sirve los .html del raw como texto, así que no se puede usar como src).
   * El service worker guarda la última versión para verlo sin internet.
   */
  let { url, title }: { url: string; title: string } = $props();

  let html = $state('');
  let status = $state<'loading' | 'ok' | 'error'>('loading');
  let full = $state(false);
  let loadedFor = '';

  async function load(fresh = false) {
    status = html ? 'ok' : 'loading';
    try {
      const res = await fetch(url, fresh ? { cache: 'reload' } : {});
      if (!res.ok) throw new Error(String(res.status));
      const text = await res.text();
      if (text !== html) html = text;
      status = 'ok';
    } catch {
      if (!html) status = 'error';
    }
  }
  $effect(() => {
    if (url && url !== loadedFor) {
      loadedFor = url;
      html = '';
      void load();
    }
  });
  function onkey(e: KeyboardEvent) {
    if (e.key === 'Escape' && full) full = false;
  }
</script>

<svelte:window onkeydown={onkey} />

<div class="panel-wrap" class:full>
  <div class="bar">
    <b class="ttl">{title}</b>
    <button class="ghost" onclick={() => load(true)} disabled={status === 'loading'}>{t('Actualizar')}</button>
    <button class="ghost" onclick={() => (full = !full)}>{full ? t('Salir de pantalla completa') : t('Pantalla completa')}</button>
  </div>
  {#if status === 'loading' && !html}
    <p class="msg muted">{t('Cargando el panel...')}</p>
  {:else if status === 'error'}
    <p class="msg bad">{t('No se pudo bajar el panel. Ábrelo una vez con internet y después se ve también sin conexión.')}</p>
  {:else}
    <!-- El panel usa localStorage para sus registros (relaciones, evaluación): necesita allow-same-origin. -->
    <iframe {title} srcdoc={html} sandbox="allow-scripts allow-same-origin allow-modals allow-popups allow-downloads allow-forms"></iframe>
  {/if}
</div>

<style>
  .panel-wrap {
    display: grid;
    grid-template-rows: auto 1fr;
    gap: 6px;
    height: calc(100dvh - var(--tabbar-h) - env(safe-area-inset-bottom) - 40px);
    min-height: 480px;
  }
  .panel-wrap.full {
    position: fixed;
    inset: 0;
    z-index: 40;
    height: auto;
    background: var(--bg);
    padding: env(safe-area-inset-top) 8px env(safe-area-inset-bottom);
  }
  .bar {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .bar button {
    min-height: 38px;
    padding: 0 12px;
    font-size: 0.85rem;
  }
  .ttl {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  @container (max-width: 440px) {
    .ttl {
      font-size: 0.85rem;
    }
  }
  iframe {
    width: 100%;
    height: 100%;
    border: 1px solid var(--line);
    border-radius: 12px;
    background: #fff;
  }
  .msg {
    padding: 20px 4px;
  }
  .bad {
    color: var(--bad);
  }
</style>
