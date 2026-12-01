<script lang="ts">
  import { t } from '../lib/i18n.svelte';
  import { store } from '../lib/store.svelte';
  import { uid } from '../lib/model/character';
  import { SKILLS } from '../lib/rules/tables';

  /* Exámenes del PJ (report card): Passed da 1 Student Die y Aced 2, hasta el fin del año. */
  let { courses = [] }: { courses?: string[] } = $props();
  const s = $derived(store.c.strixhaven);
  function addExam() {
    store.c.strixhaven.exams.push({ id: uid(), year: s.year, name: '', skills: '', result: '' });
  }
  const resultLabel: Record<string, string> = { '': '-', failed: 'Failed', passed: 'Passed', aced: 'Aced' };
  const skillNames = SKILLS.map((x) => x.name);
</script>

<div class="card stack">
  <div class="title-row">
    <h2>{t('Exámenes (report card)')}</h2>
    <button class="ghost" onclick={addExam}>+ {t('Examen')}</button>
  </div>
  <p class="small muted">{t('Cada examen son dos pruebas. Una acertada: Passed (1 Student Die). Dos: Aced (2). Ninguna: Failed (tutorías). Los dados de exámenes se pierden al terminar el año.')}</p>
  {#if courses.length}<datalist id="strix-courses">{#each courses as n (n)}<option value={n}></option>{/each}</datalist>{/if}
  <datalist id="strix-skills">{#each skillNames as n (n)}<option value={n}></option>{/each}</datalist>
  {#each store.c.strixhaven.exams as ex, i (ex.id)}
    <div class="exam">
      <select class="ey" bind:value={ex.year} aria-label={t('Año')}>
        {#each [1, 2, 3, 4] as y (y)}<option value={y}>{t('Año')} {y}</option>{/each}
      </select>
      <input class="en" bind:value={ex.name} placeholder={t('Examen')} aria-label={t('Nombre del examen')} />
      <input class="es" bind:value={ex.skills} list="strix-skills" placeholder={t('Skills (ej. Arcana, History)')} aria-label={t('Skills del examen')} />
      <select class="er" bind:value={ex.result} aria-label={t('Resultado')}>
        {#each Object.entries(resultLabel) as [v, l] (v)}<option value={v}>{l}</option>{/each}
      </select>
      <button class="ghost danger ex-x" aria-label={t('Quitar examen')} onclick={() => store.c.strixhaven.exams.splice(i, 1)}>✕</button>
    </div>
  {:else}
    <p class="small muted">{t('Sin exámenes todavía.')}</p>
  {/each}
</div>


<style>
  .title-row button {
    white-space: nowrap;
    flex: none;
  }
  .exam {
    display: grid;
    grid-template-columns: 110px 1fr 44px;
    grid-template-areas: 'ey en en' 'es es es' 'er er ex';
    gap: 6px;
    padding: 8px 0;
    border-bottom: 1px solid var(--line);
  }
  .ey {
    grid-area: ey;
  }
  .en {
    grid-area: en;
  }
  .es {
    grid-area: es;
  }
  .er {
    grid-area: er;
  }
  .ex-x {
    grid-area: ex;
  }
</style>
