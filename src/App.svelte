<script lang="ts">
  import { t, i18n } from './lib/i18n.svelte';
  import { onMount, untrack } from 'svelte';
  import { store } from './lib/store.svelte';
  import { classSummary, totalLevel } from './lib/rules/derive';
  import CombatView from './components/CombatView.svelte';
  import SheetView from './components/SheetView.svelte';
  import EditView from './components/EditView.svelte';
  import DataView from './components/DataView.svelte';
  import CreateView from './components/CreateView.svelte';
  import SpellsView from './components/SpellsView.svelte';
  import { spellcasting } from './lib/rules/derive';
  import { featSpells } from './lib/rules/spells';
  import { autoSyncLocal } from './lib/packImport';
  import { compendium } from './lib/compendium.svelte';
  import CharacterSwitcher from './components/CharacterSwitcher.svelte';
  import CampaignView from './components/CampaignView.svelte';
  import { campaigns } from './lib/campaigns.svelte';
  import { syncGrants } from './lib/rules/grants';

  type View = 'combat' | 'sheet' | 'spells' | 'edit' | 'campaign' | 'data';

  let view = $state<View>('combat');
  let switching = $state(false);
  // Desde 768 px de ancho de ventana (Tab S9 vertical u horizontal) Combate y Hoja se ven juntos.
  let wide = $state(false);

  // La pestaña Spells aparece si alguna clase lanza spells o ya hay spells en la lista.
  const showSpells = $derived(
    spellcasting(store.c).length > 0 || store.c.spells.length > 0 || featSpells(store.c, compendium.packs).slots.length > 0 ||
      featSpells(store.c, compendium.packs).granted.length > 0
  );
  const spellsTab = { id: 'spells' as View, label: 'Spells', icon: '✧' };
  // Pestaña opcional: se activa en Datos > Campañas.
  const campaignTab = $derived({ id: 'campaign' as View, label: t('Campaña'), icon: '⚑' });
  const tabs = $derived(
    (wide
      ? [
          { id: 'combat' as View, label: t('Juego'), icon: '⚔' },
          spellsTab,
          { id: 'edit' as View, label: t('Editar'), icon: '✎' },
          campaignTab,
          { id: 'data' as View, label: t('Datos'), icon: '⇅' }
        ]
      : [
          { id: 'combat' as View, label: t('Combate'), icon: '⚔' },
          { id: 'sheet' as View, label: t('Hoja'), icon: '☰' },
          spellsTab,
          { id: 'edit' as View, label: t('Editar'), icon: '✎' },
          campaignTab,
          { id: 'data' as View, label: t('Datos'), icon: '⇅' }
        ]
    ).filter((x) => (x.id !== 'spells' || showSpells) && (x.id !== 'campaign' || campaigns.enabled || !!store.c.campaignId))
  );
  const isActive = (id: View) => view === id || (wide && id === 'combat' && view === 'sheet');

  onMount(() => {
    document.documentElement.lang = i18n.lang;
    const mq = matchMedia('(min-width: 768px)');
    wide = mq.matches;
    const onMq = (e: MediaQueryListEvent) => (wide = e.matches);
    mq.addEventListener('change', onMq);

    // Guarda de inmediato si la app pasa a segundo plano (cambio de app, pantalla apagada).
    const onHide = () => {
      if (document.visibilityState !== 'hidden') return;
      void store.flush();
      void campaigns.flush();
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onHide);
    // Al volver a la app o recuperar internet, revisa los links de las campañas (como mucho cada 2 minutos).
    let lastSync = 0;
    const onShow = () => {
      if (document.visibilityState === 'hidden' || Date.now() - lastSync < 120000) return;
      lastSync = Date.now();
      void campaigns.syncAll();
    };
    document.addEventListener('visibilitychange', onShow);
    window.addEventListener('online', onShow);

    compendium.load().then(() => autoSyncLocal());
    const shared = takeSharedLink();
    void Promise.all([store.load(), campaigns.load()]).then(async () => {
      lastSync = Date.now();
      if (shared) await openShared(shared);
      return campaigns.syncAll();
    });
    return () => {
      mq.removeEventListener('change', onMq);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onHide);
      document.removeEventListener('visibilitychange', onShow);
      window.removeEventListener('online', onShow);
    };
  });

  // Lo que dan los class features sin elegir (skills fijas, saves) se escribe en el personaje.
  $effect(() => {
    if (!store.loaded || !store.hasCharacter) return;
    const next = syncGrants(store.c, compendium.packs);
    if (next) {
      store.c.skillPicks = next.skillPicks;
      store.c.autoSaves = next.autoSaves;
      store.c.scoreBonus = next.scoreBonus;
      // Al ganar HP máximo (Tough, subir de nivel con Dwarven Toughness...) los HP actuales suben lo mismo.
      const delta = next.hpBonus - (store.c.hpBonus ?? 0);
      if (delta) {
        store.c.hpBonus = next.hpBonus;
        store.c.hp.current = Math.max(0, Math.min(store.c.hp.max + next.hpBonus, store.c.hp.current + Math.max(0, delta)));
      }
    }
  });

  // Autoguardado: cualquier cambio en el personaje se encola para IndexedDB.
  $effect(() => {
    const snap = store.snapshot();
    if (store.loaded && store.hasCharacter) store.queueSave(snap);
  });

  /*
   * Link para compartir una campaña: …/DnDSheet/?campaign=<link del repo o del campaign.json>.
   * La app la agrega, la conecta al PJ abierto (si no tiene campaña) y abre la pestaña Campaña.
   */
  let pendingCampaign = $state<string | null>(null);
  let sharedMsg = $state('');
  function takeSharedLink(): string | null {
    const params = new URLSearchParams(location.search);
    const link = params.get('campaign');
    if (!link) return null;
    params.delete('campaign');
    const q = params.toString();
    history.replaceState(null, '', `${location.pathname}${q ? `?${q}` : ''}${location.hash}`);
    return link;
  }
  async function openShared(link: string) {
    sharedMsg = t('Agregando la campaña...');
    const k = await campaigns.importFromUrl(link);
    if (!k) {
      sharedMsg = t('No se pudo bajar la campaña del link. Revisa tu internet y vuelve a abrirlo.');
      return;
    }
    sharedMsg = '';
    if (!store.hasCharacter) {
      pendingCampaign = k.id;
      return;
    }
    if (!store.c.campaignId) store.c.campaignId = k.id;
    if (store.c.campaignId === k.id && k.strixhaven) store.c.strixhaven.enabled = true;
    go('campaign');
  }
  let justLinked = false;
  function linkPending(): boolean {
    if (!pendingCampaign || !store.hasCharacter) return false;
    justLinked = true;
    const k = campaigns.get(pendingCampaign);
    if (!store.c.campaignId) store.c.campaignId = pendingCampaign;
    if (k?.strixhaven && store.c.campaignId === k.id) store.c.strixhaven.enabled = true;
    pendingCampaign = null;
    go('campaign');
    return true;
  }
  function created() {
    // El $effect de abajo puede haber conectado la campaña antes de que llegue aquí.
    if (linkPending() || justLinked) go('campaign');
    else go('edit');
    justLinked = false;
  }
  // También si el PJ llega importando un respaldo.
  $effect(() => {
    if (pendingCampaign && store.hasCharacter) untrack(linkPending);
  });

  function go(id: View) {
    view = id;
    window.scrollTo({ top: 0 });
  }
</script>

{#if store.loaded && !store.hasCharacter}
  {#if pendingCampaign}<p class="banner info">{t('Campaña {name} agregada. Crea tu personaje y queda conectado a ella.', { name: campaigns.get(pendingCampaign)?.name ?? '' })}</p>{/if}
  <CreateView oncreated={created} />
{:else}
<div class="app">
  <header class="top">
    <button class="who ghost" class:with-photo={!!store.c.photo} aria-haspopup="dialog" aria-label={t('Cambiar de personaje')} onclick={() => (switching = true)}>
      {#if store.c.photo}<img class="avatar" src={store.c.photo} alt="" />{/if}
      <span class="who-text">
      <span class="name-row"><span class="h1">{store.c.name || t('Sin nombre')}</span><span class="swap" aria-hidden="true">▾</span></span>
      <p class="muted">{classSummary(store.c)} · {t('nivel')} {totalLevel(store.c)} · {store.c.ruleset}{store.list.length > 1 ? ` · ${t('{n} personajes', { n: store.list.length })}` : ''}</p>
      </span>
    </button>
  </header>
  <CharacterSwitcher bind:open={switching} />
  {#if sharedMsg}<p class="banner info">{sharedMsg}</p>{/if}

  {#if store.loadError}
    <p class="banner">{store.loadError}</p>
  {/if}

  <main>
    {#if !store.loaded}
      <p class="muted">{t('Cargando...')}</p>
    {:else if view === 'combat' || view === 'sheet'}
      {#if wide}
        <div class="play">
          <div class="col-combat"><CombatView /></div>
          <div class="col-sheet"><SheetView /></div>
        </div>
      {:else if view === 'combat'}
        <CombatView />
      {:else}
        <SheetView />
      {/if}
    {:else if view === 'spells'}
      <SpellsView />
    {:else if view === 'edit'}
      <EditView />
    {:else if view === 'campaign' && campaigns.enabled}
      <CampaignView />
    {:else}
      <DataView />
    {/if}
  </main>

  <nav class="tabbar" aria-label={t('Secciones')}>
    {#each tabs as tab (tab.id)}
      <button class:active={isActive(tab.id)} aria-current={isActive(tab.id) ? 'page' : undefined} onclick={() => go(tab.id)}>
        <span class="icon" aria-hidden="true">{tab.icon}</span>
        <span>{tab.label}</span>
      </button>
    {/each}
  </nav>
</div>
{/if}

<style>
  .app {
    min-height: 100dvh;
    padding: env(safe-area-inset-top) 0 0;
  }
  .top {
    padding: 14px 16px 6px;
    max-width: 1400px;
    margin: 0 auto;
  }
  .h1 {
    margin: 0;
    font-weight: 700;
    font-size: 1.35rem;
    line-height: 1.2;
  }
  .who.with-photo {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .avatar {
    flex: none;
    width: 52px;
    height: 52px;
    border-radius: 14px;
    object-fit: cover;
    border: 1px solid var(--line);
  }
  .who-text {
    display: block;
    min-width: 0;
  }
  .who {
    display: block;
    width: 100%;
    text-align: left;
    border: 0;
    padding: 4px 6px;
    margin: -4px -6px;
    min-height: 0;
    border-radius: 10px;
  }
  .name-row {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .swap {
    color: var(--muted);
    font-size: 0.9rem;
  }
  .who p {
    font-weight: 400;
    margin: 2px 0 0;
    font-size: 0.85rem;
  }
  .banner {
    margin: 8px 16px;
    padding: 10px 12px;
    border: 1px solid var(--bad);
    border-radius: 10px;
    color: var(--bad);
  }
  .banner.info {
    border-color: var(--accent);
    color: var(--text);
  }
  main {
    padding: 8px 12px calc(var(--tabbar-h) + env(safe-area-inset-bottom) + 20px);
    max-width: 1400px;
    margin: 0 auto;
    /* Los layouts internos de cada vista responden al ancho de su contenedor, no de la pantalla. */
    container-type: inline-size;
  }
  .col-combat,
  .col-sheet {
    container-type: inline-size;
  }

  .play {
    display: grid;
    grid-template-columns: minmax(330px, 1fr) 1.15fr;
    gap: var(--gap);
    align-items: start;
  }
  @media (min-width: 1180px) {
    .play {
      grid-template-columns: minmax(360px, 1fr) 1.6fr;
    }
  }

  .tabbar {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    display: flex;
    justify-content: center;
    gap: 4px;
    padding: 6px 8px calc(6px + env(safe-area-inset-bottom));
    background: color-mix(in srgb, var(--bg) 92%, transparent);
    backdrop-filter: blur(10px);
    border-top: 1px solid var(--line);
    z-index: 10;
  }
  .tabbar button {
    flex: 1;
    min-width: 0;
    max-width: 180px;
    padding: 0 2px;
    min-height: 52px;
    border: none;
    background: transparent;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    font-size: 0.72rem;
    color: var(--muted);
    border-radius: 12px;
  }
  .tabbar button.active {
    color: var(--accent);
    background: var(--surface);
  }
  .icon {
    font-size: 1.2rem;
    line-height: 1;
  }
</style>
