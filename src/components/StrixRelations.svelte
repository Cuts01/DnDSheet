<script lang="ts">
  import { t } from '../lib/i18n.svelte';
  import { store } from '../lib/store.svelte';
  import { uid } from '../lib/model/character';
  import { relStatus } from '../lib/strixhaven';

  /* Relaciones del PJ (Relationship Points, Friend / Rival / Beloved). `people`: nombres para sugerir. */
  let { people = [] }: { people?: { name: string; tag: string }[] } = $props();
  function addRel() {
    store.c.strixhaven.relationships.push({ id: uid(), name: '', points: 0, beloved: false, boon: '', bane: '', notes: '' });
  }
  function bump(i: number, d: number) {
    const r = store.c.strixhaven.relationships[i];
    r.points = Math.max(-20, Math.min(20, r.points + d));
    if (r.points < 1) r.beloved = false; // el Beloved termina si baja de 1
  }
  const statusLabel = { beloved: 'Beloved', friend: 'Friend', rival: 'Rival', neutral: 'Neutral' } as const;
  const tagOf = (name: string) => people.find((p) => p.name === name)?.tag ?? '';
</script>

<div class="card stack">
  <div class="title-row">
    <h2>{t('Relaciones')}</h2>
    <button class="ghost" onclick={addRel}>+ {t('Relación')}</button>
  </div>
  <p class="small muted">{t('Relationship Points con otros estudiantes: con 2 o más es Friend (Bond Boon); con −2 o menos, Rival (Bond Bane). Un Friend puede ser tu Beloved; termina si baja de 1 punto. Cada Beloved da un uso de Beloved Inspiration por Long Rest.')}</p>
  {#if people.length}<datalist id="strix-people">{#each people as p (p.name)}<option value={p.name}>{p.tag}</option>{/each}</datalist>{/if}
  {#each store.c.strixhaven.relationships as r, i (r.id)}
    {@const st = relStatus(r)}
    <div class="rel">
      <div class="rel-head">
        <input bind:value={r.name} list={people.length ? 'strix-people' : undefined} placeholder={t('Nombre del estudiante')} aria-label={t('Nombre del estudiante')} />
        <span class="chip {st}">{statusLabel[st]}</span>
        <button class="ghost danger" aria-label={t('Quitar relación')} onclick={() => store.c.strixhaven.relationships.splice(i, 1)}>✕</button>
      </div>
      <div class="rel-pts">
        <button aria-label={t('Restar punto')} onclick={() => bump(i, -1)}>−</button>
        <b>{r.points > 0 ? `+${r.points}` : r.points}</b>
        <button aria-label={t('Sumar punto')} onclick={() => bump(i, 1)}>+</button>
        <label class="check">
          <input type="checkbox" bind:checked={r.beloved} disabled={!r.beloved && r.points < 2} />
          <span>Beloved</span>
        </label>
      </div>
      {#if st === 'friend' || st === 'beloved'}
        <input bind:value={r.boon} placeholder="Bond Boon" aria-label="Bond Boon" />
      {:else if st === 'rival'}
        <input bind:value={r.bane} placeholder="Bond Bane" aria-label="Bond Bane" />
      {/if}
      {#if tagOf(r.name)}<span class="small muted">{tagOf(r.name)}</span>{/if}
      <input bind:value={r.notes} placeholder={t('Notas')} aria-label={t('Notas de la relación')} />
    </div>
  {:else}
    <p class="small muted">{t('Sin relaciones todavía.')}</p>
  {/each}
</div>


<style>
  .title-row button {
    white-space: nowrap;
    flex: none;
  }
  .rel {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 10px 0;
    border-bottom: 1px solid var(--line);
  }
  .rel-head {
    display: flex;
    gap: 8px;
    align-items: center;
  }
  .rel-head input {
    flex: 1;
    min-width: 0;
  }
  .rel-pts {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .rel-pts button {
    width: 40px;
    padding: 0;
  }
  .rel-pts b {
    min-width: 28px;
    text-align: center;
  }
  .check {
    display: flex;
    gap: 6px;
    align-items: center;
    margin-left: auto;
  }
  .chip {
    font-size: 0.75rem;
    padding: 3px 8px;
    border-radius: 999px;
    border: 1px solid var(--line);
    color: var(--muted);
    white-space: nowrap;
  }
  .chip.friend,
  .chip.beloved {
    color: var(--accent);
    border-color: var(--accent);
  }
  .chip.rival {
    color: var(--bad);
    border-color: var(--bad);
  }
</style>
