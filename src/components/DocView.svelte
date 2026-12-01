<script lang="ts">
  import { t } from '../lib/i18n.svelte';
  import { assetUrl, normalizeSourceUrl } from '../lib/model/campaign';
  import { cleanDoc } from '../lib/docHtml';

  /*
   * Un documento del DM dentro de la app, como tarjeta desplegable. Se baja al abrirlo (el service
   * worker guarda la última versión para verlo sin internet) y se muestra con el estilo de la app.
   */
  let { title, desc = '', path, sourceUrl, open = false }: { title: string; desc?: string; path: string; sourceUrl: string; open?: boolean } = $props();

  const cache = new Map<string, string>();
  let html = $state('');
  let status = $state<'idle' | 'loading' | 'ok' | 'error'>('idle');
  let isOpen = $state(false);
  $effect(() => {
    isOpen = open;
  });
  const url = $derived(assetUrl(path, normalizeSourceUrl(sourceUrl)));

  async function load() {
    if (!url || status === 'loading') return;
    if (cache.has(url)) {
      html = cache.get(url)!;
      status = 'ok';
      return;
    }
    status = 'loading';
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(String(res.status));
      html = cleanDoc(await res.text(), url);
      cache.set(url, html);
      status = 'ok';
    } catch {
      status = 'error';
    }
  }
  $effect(() => {
    if (isOpen && status === 'idle') void load();
  });
</script>

<details class="card doc-card" bind:open={isOpen}>
  <summary>
    <span class="d-title">{title}</span>
    {#if desc}<span class="small muted d-desc">{desc}</span>{/if}
  </summary>
  {#if status === 'loading'}
    <p class="small muted">{t('Cargando...')}</p>
  {:else if status === 'error'}
    <p class="small bad">{t('No se pudo bajar este documento. Ábrelo una vez con internet y después se ve también sin conexión.')}</p>
    <button class="ghost" onclick={() => ((status = 'idle'), load())}>{t('Reintentar')}</button>
  {:else if status === 'ok'}
    <!-- HTML ya limpiado por cleanDoc: solo etiquetas y atributos de una lista cerrada. -->
    <div class="doc">{@html html}</div>
  {/if}
</details>

<style>
  .doc-card {
    padding: 0;
  }
  .doc-card > summary {
    list-style: none;
    cursor: pointer;
    display: grid;
    gap: 2px;
    padding: 14px 16px;
    position: relative;
    padding-right: 40px;
  }
  .doc-card > summary::-webkit-details-marker {
    display: none;
  }
  .doc-card > summary::after {
    content: '▾';
    position: absolute;
    right: 16px;
    top: 14px;
    color: var(--muted);
    transition: transform 0.15s;
  }
  .doc-card[open] > summary::after {
    transform: rotate(180deg);
  }
  .d-title {
    font-weight: 700;
    font-size: 1.05rem;
  }
  .doc-card > :not(summary) {
    margin: 0 16px 16px;
  }
  .bad {
    color: var(--bad);
  }

  /* Contenido del documento con el estilo de la app. */
  .doc {
    font-size: 0.92rem;
    line-height: 1.5;
    overflow-wrap: break-word;
  }
  .doc :global(h1),
  .doc :global(h2) {
    font-size: 1.05rem;
    margin: 18px 0 6px;
    padding-top: 10px;
    border-top: 1px solid var(--line);
    color: var(--accent);
  }
  .doc :global(h3) {
    font-size: 0.98rem;
    margin: 14px 0 4px;
  }
  .doc :global(h4),
  .doc :global(h5) {
    font-size: 0.92rem;
    margin: 10px 0 2px;
  }
  .doc :global(> :first-child) {
    margin-top: 0;
    border-top: 0;
    padding-top: 0;
  }
  .doc :global(p) {
    margin: 6px 0;
  }
  .doc :global(ul),
  .doc :global(ol) {
    margin: 6px 0;
    padding-left: 20px;
  }
  .doc :global(li) {
    margin: 3px 0;
  }
  .doc :global(b),
  .doc :global(strong) {
    color: var(--text);
  }
  .doc :global(i),
  .doc :global(em) {
    color: var(--muted);
  }
  .doc :global(u) {
    text-decoration: none;
  }
  /* Tablas: en el teléfono se desplazan de lado en vez de partir las palabras. */
  .doc :global(table) {
    border-collapse: collapse;
    margin: 8px 0;
    font-size: 0.85rem;
    display: block;
    max-width: 100%;
    overflow-x: auto;
  }
  .doc :global(th),
  .doc :global(td) {
    border: 1px solid var(--line);
    padding: 6px 8px;
    text-align: left;
    vertical-align: top;
    min-width: 5.5em;
    overflow-wrap: normal;
  }
  .doc :global(td:first-child),
  .doc :global(th:first-child) {
    min-width: 3em;
  }
  .doc :global(th) {
    background: var(--surface-2);
    font-weight: 600;
  }
  .doc :global(img) {
    display: block;
    max-width: 100%;
    max-height: 340px;
    border-radius: 10px;
    margin: 6px 0;
  }
  .doc :global(dl) {
    display: grid;
    grid-template-columns: minmax(5.5em, max-content) minmax(0, 1fr);
    gap: 3px 10px;
    margin: 6px 0;
    font-size: 0.86rem;
  }
  /* Algunos documentos agrupan cada par dt/dd en un div. */
  .doc :global(dl > div) {
    display: contents;
  }
  .doc :global(dt) {
    color: var(--muted);
  }
  .doc :global(dd) {
    margin: 0;
  }
  .doc :global(details) {
    border: 1px solid var(--line);
    border-radius: 10px;
    padding: 6px 10px;
    margin: 6px 0;
  }
  .doc :global(summary) {
    cursor: pointer;
    font-weight: 600;
  }
  /* Bloques de tarjeta de los documentos (clubes, cursos, personas, eventos). */
  .doc :global(article),
  .doc :global(.gday),
  .doc :global(li.ev),
  .doc :global(.box),
  .doc :global(.step),
  .doc :global(.notice) {
    display: block;
    border: 1px solid var(--line);
    background: var(--surface-2);
    border-radius: 10px;
    padding: 10px 12px;
    margin: 8px 0;
    list-style: none;
  }
  .doc :global(article h3),
  .doc :global(article h4),
  .doc :global(li.ev h4) {
    margin-top: 0;
  }
  .doc :global(ol.evs) {
    padding-left: 0;
  }
  .doc :global(.gday ol) {
    list-style: none;
    padding-left: 0;
  }
  .doc :global(.gsub) {
    color: var(--muted);
    font-size: 0.82rem;
    margin-top: 0;
  }
  .doc :global(.gday .t) {
    display: inline-block;
    min-width: 92px;
    color: var(--accent);
    font-variant-numeric: tabular-nums;
    font-size: 0.82rem;
  }
  .doc :global(.section-lead),
  .doc :global(.lead) {
    color: var(--muted);
  }
  .doc :global(.when) {
    display: flex;
    gap: 6px;
    align-items: baseline;
    color: var(--accent);
    font-weight: 600;
  }
  .doc :global(.rg),
  .doc :global(.st),
  .doc :global(.lvl),
  .doc :global(.chip),
  .doc :global(.term) {
    display: inline-block;
    font-size: 0.72rem;
    border: 1px solid var(--line);
    border-radius: 999px;
    padding: 0 7px;
    margin-right: 6px;
    color: var(--muted);
    font-style: normal;
  }
  .doc :global(.sts) {
    font-size: 0.8rem;
    color: var(--muted);
  }
  .doc :global(.mh) {
    display: flex;
    gap: 8px;
    align-items: baseline;
    flex-wrap: wrap;
  }
  .doc :global(.mh h3) {
    margin: 0;
  }
  .doc :global(.yr) {
    color: var(--muted);
    font-size: 0.8rem;
  }
  @container (min-width: 900px) {
    .doc :global(.grid),
    .doc :global(.list),
    .doc :global(.cards) {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 0 10px;
    }
  }
</style>
