<script lang="ts">
  import { untrack } from 'svelte';
  import { t } from '../lib/i18n.svelte';
  import { store } from '../lib/store.svelte';
  import { campaigns, managed } from '../lib/campaigns.svelte';
  import { uid } from '../lib/model/character';
  import { assetUrl, dateOf, normalizeSourceUrl, shareLink } from '../lib/model/campaign';
  import StrixCourses from './StrixCourses.svelte';
  import ScheduleSelector from './ScheduleSelector.svelte';
  import DecenaGrid from './DecenaGrid.svelte';
  import ImageViewer from './ImageViewer.svelte';
  import DocView from './DocView.svelte';
  import StrixExams from './StrixExams.svelte';
  import StrixRelations from './StrixRelations.svelte';
  import { COLLEGE_LEGEND, campaignPeople, clashes, fmtSpan, scheduleOf, slotColor } from '../lib/rules/schedule';

  /* Pestaña Campaña (opcional): campaña del PJ abierto, sus datos y, si es Strixhaven, calendario y clases. */
  const camp = $derived(campaigns.get(store.c.campaignId));
  const members = $derived(camp ? store.list.filter((x) => x.campaignId === camp.id) : []);
  // Si la maneja un DM desde un link, lo suyo se ve pero no se edita (se pisaría en la próxima actualización).
  const isManaged = $derived(managed(camp));
  /* Sub-pestañas, como las del panel del alumno: lo de Strixhaven solo sale en campañas de Strixhaven. */
  type Tab = 'home' | 'sched' | 'cal' | 'clubs' | 'people' | 'maps' | 'set';
  let tab = $state<Tab | null>(null);
  // Documentos del DM que se leen dentro de la app, repartidos por pestaña (los PDF no).
  const docsIn = (g: string) => (camp?.catalog?.docs ?? []).filter((d) => (d.group || 'inicio') === g && !/\.pdf$/i.test(d.path));
  const tabs = $derived.by<{ id: Tab; label: string }[]>(() => {
    if (!camp) return [];
    const out: { id: Tab; label: string }[] = [{ id: 'home', label: t('Inicio') }];
    if (camp.strixhaven) out.push({ id: 'sched', label: t('Horario') }, { id: 'cal', label: t('Calendario') });
    if (docsIn('clubes').length) out.push({ id: 'clubs', label: t('Clubes') });
    if (camp.strixhaven || docsIn('gente').length) out.push({ id: 'people', label: t('Relaciones') });
    if (camp.catalog?.maps.length) out.push({ id: 'maps', label: t('Mapas') });
    out.push({ id: 'set', label: t('Ajustes') });
    return out;
  });
  const cur = $derived<Tab>(tab && tabs.some((x) => x.id === tab) ? tab : (tabs[0]?.id ?? 'set'));
  function goTab(id: Tab) {
    tab = id;
    window.scrollTo({ top: 0 });
  }

  let allNews = $state(false);

  /* Visor de mapas e imágenes de la guía. */
  let viewing = $state<{ src: string; alt: string } | null>(null);
  const img = (path: string) => (camp ? assetUrl(path, normalizeSourceUrl(camp.sourceUrl)) : '');

  /* Link para invitar a la mesa: abre la app y agrega la campaña. */
  const invite = $derived(camp?.sourceUrl ? shareLink(`${location.origin}${location.pathname}`, camp.sourceUrl) : '');
  let copied = $state(false);
  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(invite);
      copied = true;
      setTimeout(() => (copied = false), 2000);
    } catch {
      copied = false;
    }
  }
  const canShare = typeof navigator !== 'undefined' && 'share' in navigator;
  function shareInvite() {
    void navigator.share({ title: camp?.name ?? '', text: t('Campaña {name} en Hoja 5e', { name: camp?.name ?? '' }), url: invite }).catch(() => {});
  }

  /* Resumen de reglas del catálogo (lo que acordó el DM). */
  const ruleLines = $derived.by(() => {
    const r = camp?.catalog?.rules;
    if (!r) return [];
    const out: string[] = [];
    out.push(t('Optativas: de {min} a {max}.', { min: r.minElectives, max: r.maxElectives }) + (r.maxLevel2 < r.maxElectives ? ' ' + t('Como mucho {n} de Nivel 2.º año.', { n: r.maxLevel2 }) : ''));
    out.push(t('Clubes: hasta {n}.', { n: r.maxClubs }) + (r.teamCountsAsClub ? ' ' + t('El equipo de Mage Tower cuenta como uno.') : '') + (r.jobUsesClubSlot ? ' ' + t('El trabajo ocupa un lugar de club.') : ''));
    out.push(t('Trabajo: hasta {n}.', { n: r.maxJobs }) + (r.pay ? ` ${t('Paga')}: ${r.pay}.` : '') + (r.scholarshipReplacesJob ? ' ' + t('Con beca no hay trabajo.') : ''));
    if (r.classDC)
      out.push(
        r.collegeDC && r.collegeDC !== r.classDC
          ? t('Checks de clase: {dice} contra DC {dc} en Estudios Generales, {dc1} en las optativas de colegio y {dc2} en las de Nivel 2.º año.', { dice: r.checkDice || '2d6', dc: r.classDC, dc1: r.collegeDC, dc2: r.level2DC || r.classDC })
          : t('Checks de clase: {dice} contra DC {dc}; Nivel 2.º año, DC {dc2}.', { dice: r.checkDice || '2d6', dc: r.classDC, dc2: r.level2DC || r.classDC })
      );
    if (r.prepPoints) out.push(t('Cada prueba superada da 1 Punto de Preparación (PP); cada {step} PP suman +1 al examen final, hasta +{max}.', { step: r.ppStep, max: r.ppMax }));
    if (r.finalDC)
      out.push(
        r.collegeFinalDC || r.level2FinalDC
          ? t('Exámenes finales: d20 contra DC {a} en Estudios Generales, {b} en las optativas de colegio y {c} en las de Nivel 2.º año.', { a: r.finalDC, b: r.collegeFinalDC || r.finalDC, c: r.level2FinalDC || r.finalDC })
          : t('Exámenes finales: d20 contra DC {a}.', { a: r.finalDC })
      );
    if (r.studyDice.length) out.push(t('Dados de estudio: {list}.', { list: r.studyDice.join(', ') }));
    const sentence = (x: string) => x.trim().replace(/\.+$/, '').replace(/^./, (ch) => ch.toUpperCase());
    out.push(`Mage Tower: ${[r.teamScholarship, r.teamGivesDie ? t('da Student Die') : t('no da Student Die'), r.teamPerk].filter(Boolean).map(sentence).join('. ')}.`);
    if (r.otherScholarship) out.push(t('Otros deportes: {text}.', { text: r.otherScholarship }));
    return out;
  });

  // Guarda la campaña cuando cambia algo del formulario.
  let lastSaved = '';
  $effect(() => {
    if (!camp) return;
    const json = JSON.stringify(camp);
    untrack(() => {
      if (lastSaved && json !== lastSaved) campaigns.touch(camp.id);
      lastSaved = json;
    });
  });

  let creating = $state(false);
  let newName = $state('');
  let confirmDelete = $state(false);

  function pick(v: string) {
    confirmDelete = false;
    if (v === '__new') {
      creating = true;
      return;
    }
    creating = false;
    store.c.campaignId = v || null;
    const k = campaigns.get(v);
    if (k?.strixhaven) store.c.strixhaven.enabled = true;
  }
  async function create() {
    const k = await campaigns.create(newName.trim() || t('Nueva campaña'));
    store.c.campaignId = k.id;
    creating = false;
    newName = '';
  }
  function setStrix(on: boolean) {
    if (!camp) return;
    camp.strixhaven = on;
    if (on) store.c.strixhaven.enabled = true;
  }
  /* ---------- Importar / exportar el archivo de campaña ---------- */
  let fileInput: HTMLInputElement | undefined = $state();
  let importMsg = $state('');
  async function onImport(e: Event) {
    const file = (e.currentTarget as HTMLInputElement).files?.[0];
    (e.currentTarget as HTMLInputElement).value = '';
    if (!file) return;
    let raw: unknown;
    try {
      raw = JSON.parse(await file.text());
    } catch {
      importMsg = t('El archivo no es JSON válido.');
      return;
    }
    const r = await campaigns.importFile(raw);
    if (!r.ok) {
      importMsg = t('Ese archivo no es una campaña de la app.');
      return;
    }
    creating = false;
    store.c.campaignId = r.campaign.id;
    if (r.campaign.strixhaven) store.c.strixhaven.enabled = true;
    importMsg = r.updated ? t('Campaña actualizada: {name}. Tu horario, tus eventos y el día actual se mantienen.', { name: r.campaign.name }) : t('Campaña importada: {name}.', { name: r.campaign.name });
  }
  function exportCampaign() {
    if (!camp) return;
    const json = JSON.stringify({ format: 'dndsheet-campaign', version: 1, campaign: $state.snapshot(camp) }, null, 1);
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(camp.name || 'campaña').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w-]+/g, '-').toLowerCase()}.campaign.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /* ---------- Link de actualización ---------- */
  const status = $derived(camp ? campaigns.syncStatus[camp.id] : undefined);
  async function syncNow() {
    if (!camp) return;
    camp.sourceUrl = normalizeSourceUrl(camp.sourceUrl);
    await campaigns.save(camp.id);
    await campaigns.sync(camp.id, true);
  }
  const fmtDate = (iso: string) => (iso ? new Date(iso).toLocaleString() : '');

  /* ---------- Horario del catálogo en el calendario ---------- */
  const cat = $derived(camp?.catalog ?? null);
  // Nombres para sugerir en Relaciones: gente del catálogo y los otros PJs de la campaña.
  const people = $derived(cat ? campaignPeople(cat, members.filter((m) => m.id !== store.currentId).map((m) => m.name)) : []);
  const courseNames = $derived(cat ? cat.courses.map((x) => (x.code ? `${x.code} · ${x.name}` : x.name)) : []);
  /* Mapas: uno a la vez, con su lista de lugares. */
  let mapIdx = $state(0);
  const map = $derived(cat?.maps[Math.min(mapIdx, (cat?.maps.length ?? 1) - 1)] ?? null);

  const plan = $derived(cat ? scheduleOf(store.c, cat) : null);
  const clashKeys = $derived(new Set(plan ? clashes(plan.timed).flatMap(([a, b]) => [a, b]) : []));
  const timedOn = (d: number) => plan?.timed.filter((x) => x.day === d) ?? [];
  const notesOn = (d: number) => plan?.notes.filter((x) => x.day === d) ?? [];

  async function removeCampaign() {
    if (!camp) return;
    if (!confirmDelete) {
      confirmDelete = true;
      return;
    }
    const id = camp.id;
    store.c.campaignId = null;
    await campaigns.remove(id);
    confirmDelete = false;
  }

  /* ---------- Calendario de 10 días ---------- */
  let viewWeek = $state(1);
  let viewFor = '';
  $effect(() => {
    // Al abrir otra campaña, el calendario se ubica en su semana actual.
    if (camp && camp.id !== viewFor) {
      viewFor = camp.id;
      viewWeek = untrack(() => camp.calendar.week);
    }
  });
  const cal = $derived(camp?.calendar);
  function setStart(k: 'day' | 'month' | 'year', v: number) {
    if (!camp) return;
    const cur = camp.calendar.start ?? { day: 1, month: 1, year: 0 };
    camp.calendar.start = { ...cur, [k]: Number.isFinite(v) && v > 0 ? v : cur[k] };
  }
  function step(d: -1 | 1) {
    if (!camp) return;
    const k = camp.calendar;
    let day = k.day + d;
    let week = k.week;
    if (day > 10) {
      day = 1;
      week += 1;
    } else if (day < 1) {
      if (week === 1) return;
      day = 10;
      week -= 1;
    }
    k.day = day;
    k.week = week;
    viewWeek = week;
  }
  const coursesOn = (d: number) => store.c.strixhaven.courses.filter((x) => x.days.includes(d));
  const eventsOn = (w: number, d: number) => camp?.events.filter((e) => e.week === w && e.day === d) ?? [];

  let addingDay = $state<number | null>(null);
  let eventTitle = $state('');
  function addEvent(d: number, title = eventTitle) {
    if (!camp || !title.trim()) return;
    camp.events.push({ id: uid(), week: viewWeek, day: d, title: title.trim(), notes: '' });
    eventTitle = '';
    addingDay = null;
  }
  function removeEvent(id: string) {
    if (!camp) return;
    camp.events = camp.events.filter((e) => e.id !== id);
  }
  const upcoming = $derived(
    camp
      ? camp.events
          .filter((e) => e.week > camp.calendar.week || (e.week === camp.calendar.week && e.day >= camp.calendar.day))
          .sort((a, b) => a.week - b.week || a.day - b.day)
          .slice(0, 5)
      : []
  );
</script>

<section class="stack">
  {#if !camp || cur === 'set'}
    <div class="card stack">
      <h2>{camp ? t('Campaña de este PJ') : t('Campaña')}</h2>
      <label class="field">
        <span>{t('Campaña de {name}', { name: store.c.name || t('este personaje') })}</span>
        <select value={creating ? '__new' : (store.c.campaignId ?? '')} onchange={(e) => pick(e.currentTarget.value)}>
          <option value="">{t('Sin campaña')}</option>
          {#each campaigns.list as k (k.id)}<option value={k.id}>{k.name || t('Sin nombre')}</option>{/each}
          <option value="__new">+ {t('Nueva campaña')}</option>
        </select>
      </label>
      {#if creating}
        <div class="row">
          <input class="grow" bind:value={newName} placeholder={t('Nombre de la campaña')} aria-label={t('Nombre de la campaña')} onkeydown={(e) => e.key === 'Enter' && create()} />
          <button class="primary" onclick={create}>{t('Crear')}</button>
          <button class="ghost" onclick={() => (creating = false)}>{t('Cancelar')}</button>
        </div>
      {/if}
      {#if !camp && !creating}
        <p class="small muted">{t('Si tu DM te pasó un link de la campaña, ábrelo y se agrega sola. También puedes importar su archivo, o crear una campaña para anotar sus detalles.')}</p>
      {/if}
      <div class="row">
        <button onclick={() => fileInput?.click()}>{t('Importar campaña')}</button>
        {#if camp}<button class="ghost" onclick={exportCampaign}>{t('Exportar campaña')}</button>{/if}
        <input bind:this={fileInput} type="file" accept="application/json,.json,text/plain" hidden onchange={onImport} />
      </div>
      {#if importMsg}<p class="small ok">{importMsg}</p>{/if}
    </div>
  {/if}

  {#if camp}
    <div class="card head">
      <div class="head-top">
        <div class="grow">
          <h2 class="cname">{camp.name || t('Sin nombre')}</h2>
          <p class="small muted sub">{[camp.dm ? `DM: ${camp.dm}` : '', camp.calendar.term].filter(Boolean).join(' · ')}</p>
        </div>
        {#if camp.strixhaven && cal}
          <div class="today-box">
            <button class="ghost" aria-label={t('Día anterior')} onclick={() => step(-1)}>◀</button>
            <b>{t('Semana')} {cal.week} · {cal.dayNames[cal.day - 1]}{#if dateOf(cal, cal.week, cal.day)}<small class="date">{dateOf(cal, cal.week, cal.day)?.label}</small>{/if}</b>
            <button class="ghost" aria-label={t('Día siguiente')} onclick={() => step(1)}>▶</button>
          </div>
        {/if}
      </div>
      {#if members.length > 1}
        <div class="members">
          <span class="small muted">{t('PJs en esta campaña')}:</span>
          {#each members as m (m.id)}
            {#if m.id === store.currentId}
              <span class="chip on">{m.name}</span>
            {:else}
              <button class="chip" onclick={() => store.select(m.id)}>{m.name}</button>
            {/if}
          {/each}
        </div>
      {/if}
      <div class="ctabs" role="tablist">
        {#each tabs as x (x.id)}
          <button role="tab" class:on={cur === x.id} aria-selected={cur === x.id} onclick={() => goTab(x.id)}>{x.label}</button>
        {/each}
      </div>
    </div>

    {#if cur === 'cal' && cal}
      <div class="card stack">
        <div class="week-nav">
          <h2 class="grow">{t('Mi decena')}</h2>
          <button class="ghost" aria-label={t('Semana anterior')} disabled={viewWeek <= 1} onclick={() => (viewWeek = Math.max(1, viewWeek - 1))}>‹</button>
          <b>{t('Semana')} {viewWeek}</b>
          <button class="ghost" aria-label={t('Semana siguiente')} onclick={() => (viewWeek += 1)}>›</button>
          {#if viewWeek !== cal.week}<button class="ghost small" onclick={() => (viewWeek = cal.week)}>{t('Ir a hoy')}</button>{/if}
        </div>

        {#if plan}
          <div class="as-grid">
            <DecenaGrid {cal} dayTypes={cat?.dayTypes ?? []} timed={plan.timed} notes={plan.notes} {clashKeys} week={viewWeek} events={camp.events} onadd={addEvent} onremove={removeEvent} />
          </div>
        {/if}

        <ol class="days" class:as-list={!!plan}>
          {#each cal.dayNames as name, i (i)}
            {@const d = i + 1}
            {@const isToday = viewWeek === cal.week && d === cal.day}
            <li class:today={isToday}>
              <div class="d-head">
                <b>{name}</b>
                {#if dateOf(cal, viewWeek, d)}<span class="dtype">{dateOf(cal, viewWeek, d)?.label}</span>{/if}
                {#if cat?.dayTypes[i]}<span class="dtype">{cat.dayTypes[i]}</span>{/if}
                {#if isToday}<span class="tag">{t('Hoy')}</span>{/if}
                <span class="spacer"></span>
                <button class="ghost add" aria-label={t('Agregar evento el {day}', { day: name })} onclick={() => ((addingDay = addingDay === d ? null : d), (eventTitle = ''))}>+</button>
              </div>
              {#if plan}
                {#each timedOn(d) as x, k (k)}
                  <div class="item slot" class:clash={clashKeys.has(x)} style:--k={slotColor(x.kind, x.college)}>
                    <span class="time">{fmtSpan(x.start, x.end)}</span>
                    <span class="grow">{x.label}{x.kind === 'job' ? ` · ${x.detail.toLowerCase()}` : ''}</span>
                  </div>
                {/each}
                {#each notesOn(d) as x, k (k)}
                  <div class="item slot note" style:--k={slotColor(x.kind)}><span class="grow">{x.label}: {x.text}</span></div>
                {/each}
              {:else}
                {#each coursesOn(d) as x (x.id)}
                  <div class="item course" class:elective={x.kind === 'elective'}>{x.name || t('Clase sin nombre')}{x.time ? ` · ${x.time}` : ''}{x.place ? ` · ${x.place}` : ''}</div>
                {/each}
              {/if}
              {#each eventsOn(viewWeek, d) as e (e.id)}
                <div class="item event">
                  <span class="grow">★ {e.title}</span>
                  <button class="ghost x" aria-label={t('Quitar evento {name}', { name: e.title })} onclick={() => removeEvent(e.id)}>✕</button>
                </div>
              {/each}
              {#if addingDay === d}
                <div class="row">
                  <input class="grow" bind:value={eventTitle} placeholder={t('Evento (ej. examen, fiesta, partido)')} aria-label={t('Evento')} onkeydown={(e) => e.key === 'Enter' && addEvent(d)} />
                  <button class="primary" onclick={() => addEvent(d)}>{t('Agregar')}</button>
                </div>
              {/if}
            </li>
          {/each}
        </ol>

        {#if plan}
          <ul class="legend">
            <li><span class="sw" style:--k={slotColor('required')}></span><b>{t('Obligatorias')}</b></li>
            <li><span class="sw" style:--k="var(--temp)"></span><b>{t('Optativas')}</b> {t('(color del colegio)')}{#each COLLEGE_LEGEND as c (c.name)}<span class="dot" style:--k={c.color} title={c.name}></span>{/each}</li>
            <li><span class="sw" style:--k={slotColor('club')}></span><b>{t('Clubes')}</b></li>
            <li><span class="sw" style:--k={slotColor('team')}></span><b>Mage Tower</b></li>
            <li><span class="sw" style:--k={slotColor('job')}></span><b>{t('Trabajo')}</b></li>
            <li><span class="sw dash"></span>{t('Eventos y turnos sin hora fija')}</li>
            <li><span class="sw x"></span>{t('Choque de horario')}</li>
          </ul>
        {/if}

        {#if upcoming.length}
          <div class="stack tight">
            <span class="small muted">{t('Próximos eventos')}</span>
            {#each upcoming as e (e.id)}
              <span class="small">{t('Semana')} {e.week} · {cal.dayNames[e.day - 1]}{dateOf(cal, e.week, e.day) ? ` (${dateOf(cal, e.week, e.day)?.label})` : ''}: <b>{e.title}</b></span>
            {/each}
          </div>
        {/if}
      </div>
    {/if}

    {#if cur === 'home'}
      {#if cat && cat.news.length}
        <div class="card stack">
          <h2>{t('Novedades')}</h2>
          <ul class="up-list">
            {#each allNews ? cat.news : cat.news.slice(0, 4) as n, i (i)}
              <li><span class="up-when">{n.date}</span><span>{n.text}</span></li>
            {/each}
          </ul>
          {#if cat.news.length > 4}<button class="ghost small" onclick={() => (allNews = !allNews)}>{allNews ? t('Ver menos') : t('Ver todas ({n})', { n: cat.news.length })}</button>{/if}
        </div>
      {/if}
      <div class="card stack">
        <h2>{t('Detalles y house rules')}</h2>
        {#if camp.notes.trim()}
          {#each camp.notes.split('\n') as line, k (k)}
            {#if line.trim()}<p class="para">{line}</p>{/if}
          {/each}
        {:else}
          <p class="small muted">{isManaged ? t('Tu DM todavía no escribió detalles.') : t('Escríbelos en Ajustes: reglas de la mesa, level inicial, contenido permitido...')}</p>
        {/if}
      </div>


      {#if camp.strixhaven && cal && upcoming.length}
        <div class="card stack">
          <h2>{t('Próximos eventos')}</h2>
          <ul class="up-list">
            {#each upcoming as e (e.id)}
              <li><span class="up-when">{t('Semana')} {e.week} · {cal.dayNames[e.day - 1]}{dateOf(cal, e.week, e.day) ? ` · ${dateOf(cal, e.week, e.day)?.label}` : ''}</span><b>{e.title}</b></li>
            {/each}
          </ul>
        </div>
      {/if}

      {#if ruleLines.length}
        <div class="card stack">
          <h2>{t('Reglas de la campaña')}</h2>
          <ul class="rule-list">{#each ruleLines as r (r)}<li>{r}</li>{/each}</ul>
        </div>
      {/if}

      {#if cat && cat.guide.length}
        <div class="card stack">
          <h2>{t('Guía')}</h2>
          {#each cat.guide as g, i (i)}
            <details class="guide">
              <summary>{g.title}</summary>
              {#if g.image && img(g.image)}
                <button class="map-btn" aria-label={t('Ver {name} en grande', { name: g.title })} onclick={() => (viewing = { src: img(g.image), alt: g.title })}>
                  <img class="guide-img" src={img(g.image)} alt={g.title} loading="lazy" />
                </button>
              {/if}
              {#each g.text.split('\n') as line, k (k)}<p class="small">{line}</p>{/each}
            </details>
          {/each}
        </div>
      {/if}
      {#each docsIn('inicio') as d, i (d.path)}
        <DocView title={d.title} desc={d.desc} path={d.path} sourceUrl={camp.sourceUrl} />
      {/each}
    {/if}

    {#if cur === 'sched' && cal}
      {#if cat && cat.courses.length}
        <ScheduleSelector {camp} />
      {:else}
        <StrixCourses dayNames={cal.dayNames} />
      {/if}
      <StrixExams courses={courseNames} />
      {#each docsIn('horario') as d, i (d.path)}
        <DocView title={d.title} desc={d.desc} path={d.path} sourceUrl={camp.sourceUrl} />
      {/each}
    {/if}

    {#if cur === 'cal'}
      {#each docsIn('calendario') as d, i (d.path)}
        <DocView title={d.title} desc={d.desc} path={d.path} sourceUrl={camp.sourceUrl} />
      {/each}
    {/if}

    {#if cur === 'clubs'}
      {#each docsIn('clubes') as d, i (d.path)}
        <DocView title={d.title} desc={d.desc} path={d.path} sourceUrl={camp.sourceUrl} />
      {/each}
    {/if}

    {#if cur === 'people'}
      {#each docsIn('gente') as d, i (d.path)}
        <DocView title={d.title} desc={d.desc} path={d.path} sourceUrl={camp.sourceUrl} />
      {/each}
      <StrixRelations {people} />
    {/if}

    {#if cur === 'maps'}
      {#if cat && cat.maps.length && map}
        <div class="card stack">
          <h2>{t('Mapas')}</h2>
          {#if cat.maps.length > 1}
            <div class="map-tabs" role="tablist">
              {#each cat.maps as m, i (i)}
                <button role="tab" class:on={mapIdx === i} aria-selected={mapIdx === i} onclick={() => (mapIdx = i)}>{m.title || t('Mapa {n}', { n: i + 1 })}</button>
              {/each}
            </div>
            {#each docsIn('mapas') as d (d.path)}
        <DocView title={d.title} desc={d.desc} path={d.path} sourceUrl={camp.sourceUrl} />
      {/each}
    {/if}
          <div class="map-view">
            <div class="map-main">
              {#if img(map.image)}
                <button class="map-btn" aria-label={t('Ver {name} en grande', { name: map.title || t('Mapa') })} onclick={() => (viewing = { src: img(map.image), alt: map.title })}>
                  <img class="map-img" src={img(map.image)} alt={map.title} />
                  <span class="zoom-hint">{t('Toca para ampliar')}</span>
                </button>
              {:else}
                <p class="small muted">{t('La imagen no se puede mostrar: falta el link de actualización de la campaña.')}</p>
              {/if}
              {#each map.text.split('\n').filter(Boolean) as line, k (k)}<p class="small para">{line}</p>{/each}
            </div>
            {#if map.places.length}
              <ol class="places">
                {#each map.places as pl, k (k)}
                  <li><span class="pk">{pl.key}</span><span><b>{pl.name}</b>{#if pl.desc}<span class="small muted pd">{pl.desc}</span>{/if}</span></li>
                {/each}
              </ol>
            {/if}
          </div>
        </div>
      {/if}

    {/if}

    {#if cur === 'set'}
      <div class="card stack">
        <h2>{t('Detalles')}</h2>
        {#if isManaged}
          <p class="small muted">{t('Esta campaña la maneja tu DM desde un link: el nombre, las house rules, las reglas y el calendario se actualizan solos. Tu horario, tus eventos y el día actual son tuyos.')}</p>
        {:else}
          <div class="grid2">
            <label class="field"><span>{t('Nombre')}</span><input bind:value={camp.name} /></label>
            <label class="field"><span>DM</span><input bind:value={camp.dm} /></label>
          </div>
        {/if}
        <label class="field">
          <span>{t('Link de actualización')}</span>
          <input bind:value={camp.sourceUrl} placeholder="https://github.com/usuario/repo" inputmode="url" autocomplete="off" />
        </label>
        {#if camp.sourceUrl}
          <div class="row sync">
            <button onclick={syncNow} disabled={status === 'checking'}>{status === 'checking' ? t('Buscando...') : t('Buscar actualización')}</button>
            <span class="small muted">
              {#if status === 'updated'}{t('Actualizada.')}
              {:else if status === 'same'}{t('Ya tienes la última versión.')}
              {:else if status === 'error'}{t('No se pudo bajar el link; sigues con la versión que tenías.')}
              {:else if camp.lastSync}{t('Última revisión: {date}', { date: fmtDate(camp.lastSync) })}{/if}
            </span>
          </div>
          <p class="small muted">{t('Al abrir la app con internet se actualiza sola desde este link.')}</p>
          {#if invite}
            <div class="invite">
              <span class="small"><b>{t('Link para invitar a tu mesa')}</b>: {t('al abrirlo, la app agrega la campaña y la conecta al PJ.')}</span>
              <code class="small">{invite}</code>
              <div class="row">
                <button onclick={copyInvite}>{copied ? t('Copiado ✓') : t('Copiar link')}</button>
                {#if canShare}<button class="ghost" onclick={shareInvite}>{t('Compartir...')}</button>{/if}
              </div>
            </div>
          {/if}
        {/if}
        {#if !isManaged}
          <label class="check">
            <input type="checkbox" checked={camp.strixhaven} onchange={(e) => setStrix(e.currentTarget.checked)} />
            {t('Campaña de Strixhaven (calendario de 10 días y clases)')}
          </label>
          <label class="field">
            <span>{t('Detalles y house rules')}</span>
            <textarea rows="5" bind:value={camp.notes} placeholder={t('Lo que acordaste con tu DM: reglas de la mesa, level inicial, contenido permitido...')}></textarea>
          </label>
        {/if}
      </div>

      {#if camp.strixhaven && cal && !isManaged}
        <div class="card stack">
          <h2>{t('Calendario')}</h2>
          <label class="field"><span>{t('Término o período')}</span><input bind:value={camp.calendar.term} placeholder={t('Ej. Year 1, Fall')} /></label>
          <details>
            <summary class="small">{t('Fechas')}</summary>
            <p class="small muted">{t('Fecha del primer día de la semana 1. Con eso cada día del calendario muestra su fecha.')}</p>
            <div class="names">
              <label class="field"><span>{t('Día')}</span><input type="number" min="1" max={cal.monthDays} value={cal.start?.day ?? ''} onchange={(e) => setStart('day', +e.currentTarget.value)} /></label>
              <label class="field"><span>{t('Mes')}</span>
                <select value={cal.start?.month ?? ''} onchange={(e) => setStart('month', +e.currentTarget.value)}>
                  <option value="">-</option>
                  {#each cal.monthNames as m, k (k)}<option value={k + 1}>{m}</option>{/each}
                </select>
              </label>
              <label class="field"><span>{t('Año')}</span><input type="number" value={cal.start?.year ?? ''} onchange={(e) => setStart('year', +e.currentTarget.value)} /></label>
              <label class="field"><span>{t('Días por mes')}</span><input type="number" min="10" max="60" bind:value={camp.calendar.monthDays} /></label>
            </div>
          </details>
          <details>
            <summary class="small">{t('Nombres de los días')}</summary>
            <div class="names">
              {#each camp.calendar.dayNames as _, i (i)}
                <input bind:value={camp.calendar.dayNames[i]} aria-label={t('Nombre del día {n}', { n: i + 1 })} />
              {/each}
            </div>
          </details>
        </div>
      {/if}

      {#if cat && !isManaged}
        <div class="card stack">
          <details>
            <summary><b>{t('Reglas de la campaña')}</b></summary>
            <p class="small muted">{t('Vienen del DM. Si te confirma otra cosa, cámbialas aquí.')}</p>
            <div class="rules">
              <label class="field"><span>{t('Optativas mínimas')}</span><input type="number" min="0" bind:value={cat.rules.minElectives} /></label>
              <label class="field"><span>{t('Optativas máximas')}</span><input type="number" min="0" bind:value={cat.rules.maxElectives} /></label>
              <label class="field"><span>{t('Máx. de Nivel 2.º año')}</span><input type="number" min="0" bind:value={cat.rules.maxLevel2} /></label>
              <label class="field"><span>{t('Clubes máximos')}</span><input type="number" min="0" bind:value={cat.rules.maxClubs} /></label>
              <label class="field"><span>{t('Trabajos máximos')}</span><input type="number" min="0" bind:value={cat.rules.maxJobs} /></label>
              <label class="field"><span>{t('DC de clase')}</span><input type="number" min="0" bind:value={cat.rules.classDC} /></label>
              <label class="field"><span>{t('DC optativas de colegio')}</span><input type="number" min="0" bind:value={cat.rules.collegeDC} /></label>
              <label class="field"><span>{t('DC Nivel 2.º año')}</span><input type="number" min="0" bind:value={cat.rules.level2DC} /></label>
            </div>
            <label class="check small"><input type="checkbox" bind:checked={cat.rules.teamGivesDie} /> {t('El equipo de Mage Tower da Student Die')}</label>
            <label class="field"><span>{t('Qué da el equipo de Mage Tower')}</span><input bind:value={cat.rules.teamPerk} /></label>
            <label class="field"><span>{t('Beca del equipo de Mage Tower')}</span><input bind:value={cat.rules.teamScholarship} /></label>
            <label class="field"><span>{t('Beca de otros deportes')}</span><input bind:value={cat.rules.otherScholarship} /></label>
            <label class="check small"><input type="checkbox" bind:checked={cat.rules.teamCountsAsClub} /> {t('El equipo de Mage Tower cuenta como club')}</label>
            <label class="check small"><input type="checkbox" bind:checked={cat.rules.jobUsesClubSlot} /> {t('El trabajo ocupa un lugar de club (dos clubes, o un club y un trabajo)')}</label>
            <label class="check small"><input type="checkbox" bind:checked={cat.rules.scholarshipReplacesJob} /> {t('La beca sustituye al trabajo')}</label>
          </details>
        </div>
      {/if}

      <div class="card stack">
        <div class="row">
          <button onclick={() => (store.c.campaignId = null)}>{t('Quitar a este PJ de la campaña')}</button>
          <button class="danger" onclick={removeCampaign}>{confirmDelete ? t('¿Seguro? Toca otra vez para borrar') : t('Borrar campaña')}</button>
        </div>
        <p class="small muted">{t('Borrar la campaña no borra a tus PJs, solo los desvincula.')}</p>
      </div>
    {/if}
  {/if}
</section>

{#if viewing}<ImageViewer src={viewing.src} alt={viewing.alt} onclose={() => (viewing = null)} />{/if}

<style>
  .grid2 {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  .grow {
    flex: 1;
    min-width: 0;
  }
  .check {
    display: flex;
    gap: 8px;
    align-items: center;
  }
  .check input {
    width: 20px;
    height: 20px;
    min-height: 0;
    flex: none;
    margin: 0;
  }
  .members {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    align-items: center;
  }
  .chip {
    padding: 4px 10px;
    border: 1px solid var(--line);
    border-radius: 999px;
    min-height: 0;
    font-size: 0.85rem;
  }
  .chip.on {
    border-color: var(--accent);
    color: var(--accent);
  }
  .head {
    display: grid;
    gap: 10px;
  }
  .head-top {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
  }
  .head-top > .grow {
    flex: 1 1 240px;
  }
  .cname {
    margin: 0;
  }
  .sub {
    margin: 2px 0 0;
  }
  .today-box {
    flex: 1 1 auto;
    justify-content: space-between;
    display: flex;
    align-items: center;
    gap: 4px;
    border: 1px solid var(--line);
    border-radius: 12px;
    padding: 2px 4px;
  }
  .today-box b {
    text-align: center;
    min-width: 150px;
    font-size: 0.9rem;
  }
  .today-box button {
    min-height: 40px;
    padding: 0 10px;
  }
  .ctabs {
    display: flex;
    gap: 4px;
  }
  .ctabs button {
    flex: 1;
    min-width: 0;
    padding: 8px 2px;
    font-size: 0.88rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  @container (max-width: 440px) {
    .ctabs {
      gap: 3px;
    }
    .ctabs button {
      font-size: 0.74rem;
      letter-spacing: -0.01em;
      padding: 8px 0;
    }
  }
  .ctabs button.on {
    background: var(--accent);
    color: var(--accent-ink);
    border-color: var(--accent);
  }
  /* Cuadrícula en pantallas anchas (laptop, tablet horizontal); lista en el teléfono. */
  .as-grid {
    display: none;
  }
  @container (min-width: 900px) {
    .as-grid {
      display: block;
    }
    .days.as-list {
      display: none;
    }
  }
  .legend {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 4px 14px;
    font-size: 0.78rem;
    color: var(--muted);
  }
  .legend li {
    display: flex;
    align-items: center;
    gap: 5px;
  }
  .legend b {
    color: var(--text);
    font-weight: 600;
  }
  .sw {
    --k: var(--line);
    width: 12px;
    height: 12px;
    border-radius: 3px;
    background: var(--k);
    flex: none;
  }
  .sw.dash {
    background: transparent;
    border: 1.5px dashed var(--muted);
  }
  .sw.x {
    background: color-mix(in srgb, var(--bad) 18%, transparent);
    border: 1.5px solid var(--bad);
  }
  .dot {
    --k: var(--line);
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--k);
  }
  .para {
    margin: 0;
    line-height: 1.45;
  }
  .rule-list {
    margin: 0;
    padding-left: 18px;
    display: grid;
    gap: 4px;
    font-size: 0.9rem;
  }
  .map-btn {
    display: block;
    position: relative;
    width: 100%;
    padding: 0;
    border: 0;
    background: none;
    min-height: 0;
    cursor: zoom-in;
  }
  .map-img {
    display: block;
    width: 100%;
    max-height: 70vh;
    object-fit: contain;
    border-radius: 10px;
    border: 1px solid var(--line);
  }
  .zoom-hint {
    position: absolute;
    right: 8px;
    bottom: 8px;
    font-size: 0.72rem;
    padding: 2px 8px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--bg) 80%, transparent);
    color: var(--text);
  }
  .map-tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }
  .map-tabs button {
    min-height: 36px;
    padding: 0 10px;
    font-size: 0.82rem;
    border-radius: 999px;
  }
  .map-tabs button.on {
    background: var(--accent);
    color: var(--accent-ink);
    border-color: var(--accent);
  }
  .map-view {
    display: grid;
    gap: 10px;
  }
  .map-main {
    display: grid;
    gap: 6px;
    align-content: start;
  }
  @container (min-width: 900px) {
    .map-view {
      grid-template-columns: minmax(0, 2fr) minmax(260px, 1fr);
    }
    .places {
      max-height: 70vh;
      overflow-y: auto;
    }
  }
  .places {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 8px;
  }
  .places li {
    display: grid;
    grid-template-columns: 26px minmax(0, 1fr);
    gap: 8px;
    font-size: 0.9rem;
  }
  .pk {
    width: 24px;
    height: 24px;
    border-radius: 50%;
    background: var(--surface-2);
    border: 1px solid var(--accent);
    color: var(--accent);
    display: grid;
    place-items: center;
    font-size: 0.75rem;
    font-weight: 700;
  }
  .pd {
    display: block;
    margin-top: 2px;
  }
  .ctabs {
    display: grid !important;
    grid-template-columns: repeat(auto-fit, minmax(84px, 1fr));
  }
  .up-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 6px;
  }
  .up-list li {
    display: grid;
    gap: 1px;
    border-left: 3px solid var(--accent);
    padding-left: 8px;
  }
  .up-when {
    font-size: 0.78rem;
    color: var(--muted);
  }
  .invite {
    display: grid;
    gap: 6px;
    border: 1px dashed var(--accent);
    border-radius: 10px;
    padding: 8px 10px;
  }
  .invite code {
    overflow-wrap: anywhere;
    color: var(--accent);
  }
  .week-nav {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .days {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 6px;
  }
  .days li {
    border: 1px solid var(--line);
    border-radius: 10px;
    padding: 6px 10px;
    display: grid;
    gap: 4px;
  }
  .days li.today {
    border-color: var(--accent);
  }
  .d-head {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .tag {
    font-size: 0.7rem;
    color: var(--accent);
    border: 1px solid var(--accent);
    border-radius: 999px;
    padding: 0 6px;
  }
  .spacer {
    flex: 1;
  }
  .add,
  .x {
    min-height: 0;
    padding: 2px 8px;
  }
  .item {
    font-size: 0.85rem;
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .item.course {
    color: var(--muted);
  }
  .item.course::before {
    content: '▸ ';
  }
  .item.course.elective {
    font-style: italic;
  }
  .date {
    display: block;
    font-weight: 400;
    font-size: 0.75rem;
    color: var(--muted);
  }
  .dtype {
    font-size: 0.7rem;
    color: var(--muted);
  }
  .slot {
    --k: var(--line);
    border-left: 3px solid var(--k);
    padding-left: 6px;
  }
  .slot .time {
    color: var(--muted);
    font-variant-numeric: tabular-nums;
    min-width: 86px;
    font-size: 0.78rem;
  }
  .slot.note {
    border-left-style: dashed;
    color: var(--muted);
  }
  .slot.clash {
    background: color-mix(in srgb, var(--bad) 18%, transparent);
    border-left-color: var(--bad);
  }
  .guide summary {
    cursor: pointer;
    font-weight: 600;
  }
  .guide-img {
    display: block;
    max-width: 100%;
    border-radius: 8px;
    margin: 6px 0;
  }
  .sync {
    align-items: center;
    gap: 8px;
  }
  .guide p {
    margin: 4px 0;
  }
  .rules {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
    gap: 8px;
    margin: 8px 0;
  }
  .ok {
    color: var(--good);
  }
  .names {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 6px;
    margin-top: 6px;
  }
  .tight {
    gap: 2px;
  }
</style>
