<script lang="ts">
  import { t } from '../lib/i18n.svelte';
  import { store } from '../lib/store.svelte';
  import { uid } from '../lib/model/character';
  import { COLLEGES, EXTRACURRICULARS, JOBS, JOB_PAY_GP, collegeOf, maxExtracurriculars, relStatus, YEAR_NAMES } from '../lib/strixhaven';
  import { SKILLS } from '../lib/rules/tables';
  import { campaigns } from '../lib/campaigns.svelte';
  import StrixCourses from './StrixCourses.svelte';
  import StrixExams from './StrixExams.svelte';
  import StrixRelations from './StrixRelations.svelte';
  import { campaignPeople } from '../lib/rules/schedule';

  /* Editar > Strixhaven: college, año, extracurriculars, job, exámenes y relaciones. */
  const s = $derived(store.c.strixhaven);
  const college = $derived(collegeOf(store.c));
  const info = $derived(COLLEGES.find((x) => x.name === college) ?? null);
  const bgCollege = $derived(/^(\w+) Student$/i.exec(store.c.background.name.trim())?.[1] ?? '');
  const maxEc = $derived(maxExtracurriculars(store.c));
  /* Con catálogo de campaña, clubes, trabajo y clases se eligen en la pestaña Campaña. */
  const catalog = $derived(campaigns.get(store.c.campaignId)?.catalog ?? null);
  const jobKnown = $derived(JOBS.some((p) => p.jobs.some((j) => `${p.place}: ${j}` === s.job)));
  let jobFree = $state(false);

  function setEc(i: number, v: string) {
    const list = [...s.extracurriculars];
    list[i] = v;
    store.c.strixhaven.extracurriculars = list.filter(Boolean).filter((x, k, a) => a.indexOf(x) === k).slice(0, 2);
  }
  function setJob(v: string) {
    if (v === '__free') {
      jobFree = true;
      return;
    }
    jobFree = false;
    store.c.strixhaven.job = v;
    // Con Job solo queda un extracurricular.
    if (v) store.c.strixhaven.extracurriculars = s.extracurriculars.slice(0, 1);
  }
  const ecSkills = (name: string) => EXTRACURRICULARS.find((e) => e.name === name)?.skills.join(', ') ?? '';

  // Nombres para sugerir en Relaciones: la gente del catálogo de la campaña y los otros PJs.
  const people = $derived(catalog ? campaignPeople(catalog, store.list.filter((x) => x.campaignId && x.campaignId === store.c.campaignId && x.id !== store.currentId).map((x) => x.name)) : []);
</script>

<div class="card stack">
  <h2>{t('College y año')}</h2>
  <div class="grid2">
    <label class="field">
      <span>College</span>
      <select bind:value={store.c.strixhaven.college}>
        <option value="">{bgCollege && COLLEGES.some((x) => x.name === bgCollege) ? `${t('Según el background')} (${bgCollege})` : t('Sin elegir')}</option>
        {#each COLLEGES as k (k.name)}<option value={k.name}>{k.name}</option>{/each}
      </select>
    </label>
    <label class="field">
      <span>{t('Año')}</span>
      <select bind:value={store.c.strixhaven.year}>
        {#each [1, 2, 3, 4] as y (y)}<option value={y}>{YEAR_NAMES[y]}</option>{/each}
      </select>
    </label>
  </div>
  {#if info}
    <p class="small muted">{info.focus} · {t('Colores')}: {info.colors} · Mascot: {info.mascot}</p>
  {/if}
  <p class="small muted">{t('El background {college} Student da el feat Strixhaven Initiate de ese college y suma sus spells a tu lista de clase.', { college: college || 'Lorehold' })}</p>
</div>

{#if catalog}
<div class="card stack">
  <h2>{t('Extracurriculars y Job')}</h2>
  <p class="small muted">{t('Tu campaña tiene su propio catálogo: elige clases, clubes y trabajo en la pestaña Campaña > Mi horario.')}</p>
  {#if s.extracurriculars.length}<p class="small"><b>{t('Clubes')}:</b> {s.extracurriculars.join(', ')}</p>{/if}
  {#if s.job}<p class="small"><b>Job:</b> {s.job}</p>{/if}
</div>
{:else}
<div class="card stack">
  <h2>{t('Extracurriculars y Job')}</h2>
  <p class="small muted">{t('Cada extracurricular da un Student Die (d4) para pruebas con sus dos skills y un Relationship Point con un miembro. Con Job solo puedes estar en uno.')}</p>
  {#each Array.from({ length: maxEc }, (_, i) => i) as i (i)}
    <label class="field">
      <span>Extracurricular {i + 1}</span>
      <select value={s.extracurriculars[i] ?? ''} onchange={(e) => setEc(i, e.currentTarget.value)}>
        <option value="">{t('Ninguno')}</option>
        {#each EXTRACURRICULARS as e (e.name)}
          <option value={e.name} disabled={s.extracurriculars.includes(e.name) && s.extracurriculars[i] !== e.name}>{e.name} ({e.skills.join(', ')})</option>
        {/each}
      </select>
    </label>
  {/each}
  {#if s.extracurriculars.length > maxEc}
    <p class="warn small">{t('Con Job solo cuenta un extracurricular: {name} queda fuera.', { name: s.extracurriculars.slice(maxEc).join(', ') })}</p>
  {/if}
  <label class="field">
    <span>Job</span>
    <select value={jobFree || (s.job && !jobKnown) ? '__free' : s.job} onchange={(e) => setJob(e.currentTarget.value)}>
      <option value="">{t('Sin Job')}</option>
      {#each JOBS as p (p.place)}
        <optgroup label={p.place}>
          {#each p.jobs as j (j)}<option value={`${p.place}: ${j}`}>{j}</option>{/each}
        </optgroup>
      {/each}
      <option value="__free">{t('Otro (escribir)')}</option>
    </select>
  </label>
  {#if jobFree || (s.job && !jobKnown)}
    <input bind:value={store.c.strixhaven.job} placeholder={t('Lugar y puesto')} aria-label={t('Job en texto libre')} />
  {/if}
  {#if s.job}<p class="small muted">{t('Paga {gp} gp al inicio de cada semana y da un Relationship Point con un compañero de trabajo.', { gp: JOB_PAY_GP })}</p>{/if}
  {#each s.extracurriculars.slice(0, maxEc) as e (e)}
    <p class="small"><b>{e}</b>: Student Die (d4) · {ecSkills(e)}</p>
  {/each}
</div>

{/if}

<StrixExams />

<StrixRelations people={people} />

<div class="card stack">
  <h2>{t('Notas de Strixhaven')}</h2>
  <textarea rows="4" bind:value={store.c.strixhaven.notes} placeholder={t('Clases, profesores, Mage Tower, lo que quieras recordar')}></textarea>
</div>

{#if !catalog}<StrixCourses dayNames={campaigns.get(store.c.campaignId)?.calendar.dayNames} />{/if}

<style>
  .grid2 {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
  }
  textarea {
    width: 100%;
  }
  .warn {
    color: var(--warn, var(--bad));
    margin: 0;
  }
</style>
