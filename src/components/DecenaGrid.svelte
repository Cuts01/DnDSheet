<script lang="ts">
  import { t } from '../lib/i18n.svelte';
  import { dateOf, gridBands, type Campaign, type CampaignEvent } from '../lib/model/campaign';
  import { dayTone, fmtSpan, slotColor, type DayNote, type TimedEntry } from '../lib/rules/schedule';

  /* Mi decena en cuadrícula: días en columnas y franjas horarias en filas (pantallas anchas). */
  let {
    cal,
    dayTypes,
    timed,
    notes,
    clashKeys,
    week,
    events,
    onadd,
    onremove
  }: {
    cal: Campaign['calendar'];
    dayTypes: string[];
    timed: TimedEntry[];
    notes: DayNote[];
    clashKeys: Set<TimedEntry>;
    week: number;
    events: CampaignEvent[];
    onadd: (day: number, title: string) => void;
    onremove: (id: string) => void;
  } = $props();

  const bands = $derived(gridBands(cal, timed));
  // Lo que pasa dentro de la franja (aunque empiece antes) sale en ella; lo de antes o después cae en la primera o la última.
  function inBand(d: number, i: number) {
    const b = bands[i];
    return timed.filter((x) => {
      if (x.day !== d) return false;
      if (x.start < b.end && x.end > b.start) return true;
      if (i === 0 && x.end <= b.start) return true;
      return i === bands.length - 1 && x.start >= b.end;
    });
  }
  const weekEvents = (d: number) => events.filter((e) => e.week === week && e.day === d);
  const isToday = (d: number) => week === cal.week && d === cal.day;

  let adding = $state<number | null>(null);
  let title = $state('');
  function add(d: number) {
    if (!title.trim()) return;
    onadd(d, title.trim());
    title = '';
    adding = null;
  }
</script>

<div class="wrap">
  <table class="decena">
    <colgroup><col class="c-hour" />{#each cal.dayNames as _, i (i)}<col />{/each}</colgroup>
    <thead>
      <tr>
        <th class="corner">{t('Hora')}</th>
        {#each cal.dayNames as name, i (i)}
          {@const d = i + 1}
          <th class="day tone-{dayTone(dayTypes[i] ?? '')}" class:today={isToday(d)}>
            <span class="num">{d}</span>
            <span class="dname">{name}</span>
            {#if dateOf(cal, week, d)}<span class="date">{dateOf(cal, week, d)?.label}</span>{/if}
            {#if dayTypes[i]}<span class="badge">{dayTypes[i]}</span>{/if}
            {#if isToday(d)}<span class="hoy">{t('Hoy')}</span>{/if}
          </th>
        {/each}
      </tr>
    </thead>
    <tbody>
      {#each bands as b, bi (bi)}
        <tr>
          <th scope="row" class="band">
            <span class="bl">{b.label}</span>
            <span class="bh">{b.hint || fmtSpan(b.start, b.end)}</span>
          </th>
          {#each cal.dayNames as _, i (i)}
            {@const d = i + 1}
            <td class="tone-{dayTone(dayTypes[i] ?? '')}" class:today={isToday(d)}>
              {#each inBand(d, bi) as x, k (k)}
                <span class="chip" class:clash={clashKeys.has(x)} style:--k={slotColor(x.kind, x.college)} title={`${x.detail} · ${fmtSpan(x.start, x.end)}`}>
                  <b>{x.label}{x.kind === 'job' ? ` · ${x.detail.toLowerCase()}` : ''}</b>
                  <small>{fmtSpan(x.start, x.end)}</small>
                </span>
              {/each}
            </td>
          {/each}
        </tr>
      {/each}
      <tr class="ev-row">
        <th scope="row" class="band"><span class="bl">{t('Eventos')}</span><span class="bh">{t('y sin hora fija')}</span></th>
        {#each cal.dayNames as name, i (i)}
          {@const d = i + 1}
          <td class="tone-{dayTone(dayTypes[i] ?? '')}" class:today={isToday(d)}>
            {#each notes.filter((x) => x.day === d) as x, k (k)}
              <span class="chip note" style:--k={slotColor(x.kind)}><b>{x.label}</b><small>{x.text}</small></span>
            {/each}
            {#each weekEvents(d) as e (e.id)}
              <span class="chip event">
                <b>★ {e.title}</b>
                <button class="ghost x" aria-label={t('Quitar evento {name}', { name: e.title })} onclick={() => onremove(e.id)}>✕</button>
              </span>
            {/each}
            {#if adding === d}
              <input class="ev-in" bind:value={title} placeholder={t('Evento')} aria-label={t('Evento del {day}', { day: name })} onkeydown={(e) => (e.key === 'Enter' ? add(d) : e.key === 'Escape' && (adding = null))} />
            {:else}
              <button class="ghost add" aria-label={t('Agregar evento el {day}', { day: name })} onclick={() => ((adding = d), (title = ''))}>+</button>
            {/if}
          </td>
        {/each}
      </tr>
    </tbody>
  </table>
</div>

<style>
  .wrap {
    overflow-x: auto;
  }
  .decena {
    width: 100%;
    min-width: 860px;
    table-layout: fixed;
    border-collapse: separate;
    border-spacing: 0;
    font-size: 0.8rem;
  }
  .c-hour {
    width: 96px;
  }
  th,
  td {
    border-right: 1px solid var(--line);
    border-bottom: 1px solid var(--line);
    vertical-align: top;
  }
  tr > :first-child {
    border-left: 1px solid var(--line);
  }
  thead th {
    border-top: 1px solid var(--line);
  }
  .corner {
    vertical-align: bottom;
    text-align: left;
    padding: 6px 8px;
    font-size: 0.7rem;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--muted);
    font-weight: 600;
  }
  .day {
    --tone: var(--line);
    border-top: 3px solid var(--tone);
    padding: 6px 4px 8px;
    text-align: center;
    font-weight: 400;
  }
  .day > span {
    display: block;
  }
  .num {
    font-size: 1.15rem;
    font-weight: 700;
    line-height: 1.1;
  }
  .dname {
    font-size: 0.72rem;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
  .date {
    font-size: 0.68rem;
    color: var(--muted);
  }
  .badge {
    display: inline-block !important;
    margin-top: 4px;
    padding: 1px 6px;
    border-radius: 4px;
    font-size: 0.64rem;
    font-weight: 700;
    letter-spacing: 0.04em;
    background: color-mix(in srgb, var(--tone) 85%, transparent);
    color: var(--accent-ink);
  }
  .hoy {
    margin-top: 3px;
    font-size: 0.64rem;
    color: var(--accent);
    font-weight: 700;
  }
  .tone-class {
    --tone: var(--temp);
  }
  .tone-off {
    --tone: var(--accent);
  }
  .tone-free {
    --tone: var(--good);
  }
  td {
    --tone: transparent;
    background: color-mix(in srgb, var(--tone) 7%, transparent);
    padding: 3px;
    height: 44px;
  }
  .day.today,
  td.today {
    background: color-mix(in srgb, var(--accent) 12%, transparent);
  }
  .day.today {
    box-shadow: inset 0 0 0 1px var(--accent);
  }
  .band {
    text-align: left;
    padding: 5px 8px;
    font-weight: 400;
  }
  .band span {
    display: block;
  }
  .bl {
    font-size: 0.7rem;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--accent);
  }
  .bh {
    font-size: 0.72rem;
    color: var(--muted);
  }
  .chip {
    --k: var(--line);
    display: block;
    position: relative;
    border-left: 3px solid var(--k);
    background: var(--surface-2);
    border-radius: 5px;
    padding: 3px 5px;
    margin-bottom: 3px;
    line-height: 1.2;
    overflow-wrap: anywhere;
  }
  .chip b {
    display: block;
    font-size: 0.74rem;
    color: color-mix(in srgb, var(--k) 70%, var(--text));
  }
  .chip small {
    display: block;
    font-size: 0.66rem;
    color: var(--muted);
  }
  .chip.note {
    border-left-style: dashed;
    background: transparent;
    border-top: 1px dashed var(--line);
    border-right: 1px dashed var(--line);
    border-bottom: 1px dashed var(--line);
  }
  .chip.event {
    --k: var(--accent);
    padding-right: 22px;
  }
  .chip.clash {
    box-shadow: 0 0 0 1.5px var(--bad);
    background: color-mix(in srgb, var(--bad) 16%, var(--surface-2));
  }
  .x {
    position: absolute;
    top: 1px;
    right: 1px;
    min-height: 0;
    padding: 0 5px;
    font-size: 0.7rem;
  }
  .add {
    min-height: 0;
    width: 100%;
    padding: 2px;
    color: var(--muted);
    border-style: dashed;
  }
  .ev-in {
    width: 100%;
    min-height: 32px;
    font-size: 0.75rem;
    padding: 4px 6px;
  }
  .ev-row td {
    height: auto;
  }
</style>
