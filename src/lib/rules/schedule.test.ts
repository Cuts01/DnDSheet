import { describe, expect, it } from 'vitest';
import { blankCharacter, type Character } from '../model/character';
import { CatalogSchema } from '../model/campaign';
import { clashes, scheduleOf, scheduleRows, syncFromSchedule, tally, whenText } from './schedule';
import { studentDice } from '../strixhaven';

const days = ['Lunes', 'Martes', 'Arcanes', 'Astres', 'Miércoles', 'Jueves', 'Viernes', 'Dracones', 'Sábado', 'Domingo'];
const cat = CatalogSchema.parse({
  rules: { minElectives: 1, maxElectives: 3, maxLevel2: 1, maxClubs: 3, maxJobs: 1 },
  courses: [
    { id: 'R1', code: 'GEN 101', name: 'Fisiologías', required: true, blocks: [{ day: 1, start: 540, end: 630 }, { day: 3, start: 540, end: 630 }] },
    { id: 'E1', code: 'LOR 105', name: 'Cartografía', blocks: [{ day: 1, start: 600, end: 690 }] },
    { id: 'E2', code: 'WIT 125', name: 'Plaga', level2: true, blocks: [{ day: 4, start: 840, end: 930 }] }
  ],
  clubs: [{ id: 'C1', name: 'Horticultura', skills: ['Nature', 'Survival'], blocks: [{ day: 7, start: 540, end: 720 }], events: [{ day: 9, text: 'Excursiones' }] }],
  teams: [{ id: 'T1', name: 'Mage Tower · Witherbloom', blocks: [{ day: 7, start: 1080, end: 1230 }] }],
  jobs: [{ id: 'J1', name: 'Biblioplex', shifts: [{ id: 's1', label: 'Tarde', day: 2, start: 1080, end: 1170 }, { id: 's2', label: 'Guardia', day: 9 }] }]
});
const pc = (): Character => {
  const c = { ...blankCharacter(), ruleset: '2024' as const };
  c.strixhaven = { ...c.strixhaven, enabled: true };
  return c;
};

describe('horario de Strixhaven con catálogo', () => {
  it('suma las obligatorias, detecta choques y arma el texto del horario', () => {
    const c = pc();
    c.strixhaven.schedule.electives = ['E1'];
    const { timed } = scheduleOf(c, cat);
    expect(timed.map((x) => x.label)).toEqual(['GEN 101', 'LOR 105', 'GEN 101']);
    expect(clashes(timed)).toHaveLength(1);
    expect(whenText(cat.courses[0].blocks, days)).toBe('Lunes y Arcanes · 9:00–10:30');
    expect(tally(c, cat, days).warnings[0]).toContain('Choque el Lunes');
  });
  it('clubes, equipo y trabajo: Student Dice, turnos sin hora y beca', () => {
    const c = pc();
    c.strixhaven.schedule = { ...c.strixhaven.schedule, electives: ['E2'], clubs: ['C1'], team: 'T1', job: 'J1', shifts: ['s1', 's2'] };
    syncFromSchedule(c, cat);
    expect(c.strixhaven.extracurriculars).toEqual(['Horticultura', 'Mage Tower · Witherbloom']);
    expect(studentDice(c, cat).map((d) => d.skills.join(','))).toEqual(['Nature,Survival']);
    const { notes } = scheduleOf(c, cat);
    expect(notes.map((n) => n.text)).toEqual(['Excursiones', 'Guardia (hora a convenir)']);
    const tl = tally(c, cat, days);
    expect(tl.clubs).toBe(2);
    expect(tl.warnings.some((w) => w.includes('beca'))).toBe(true);
    expect(scheduleRows(c, cat, days).map((r) => r.kind)).toEqual(['Obligatoria', 'Optativa', 'Club', 'Mage Tower', 'Trabajo']);
  });
});

describe('fechas del calendario (meses de 30 días)', () => {
  it('11 de septiembre es la semana 1, día 1; el cierre de altas cae el 8 de octubre', async () => {
    const { CampaignSchema, dateOf } = await import('../model/campaign');
    const k = CampaignSchema.parse({ id: 'x', calendar: { start: { day: 11, month: 9, year: 4565 } } });
    expect(dateOf(k.calendar, 1, 1)?.label).toBe('11 de septiembre');
    expect(dateOf(k.calendar, 1, 4)?.label).toBe('14 de septiembre');
    expect(dateOf(k.calendar, 3, 8)?.label).toBe('8 de octubre');
    expect(dateOf(k.calendar, 8, 10)?.label).toBe('30 de noviembre');
  });
});

describe('media proficiency', () => {
  it('suma la mitad del PB (hacia abajo) solo si no eres proficient', async () => {
    const { skillBonus, abilityMod } = await import('./derive');
    const { SKILLS } = await import('./tables');
    const c = pc();
    c.classes = [{ ...blankCharacter().classes[0], id: 'w', name: 'Wizard', level: 5 } as Character['classes'][number]];
    const arcana = SKILLS.find((s) => s.id === 'arcana')!;
    const base = abilityMod(c, 'int');
    c.strixhaven.schedule.halfProf = { E1: 'arcana' };
    expect(skillBonus(c, arcana)).toBe(base + 1); // PB +3 a level 5
    c.skills.arcana = 'prof';
    expect(skillBonus(c, arcana)).toBe(base + 3);
  });
});

describe('link de actualización', () => {
  it('acepta el link del repo o del archivo y devuelve el raw; resuelve imágenes relativas', async () => {
    const { normalizeSourceUrl, assetUrl } = await import('../model/campaign');
    expect(normalizeSourceUrl('https://github.com/Cuts01/strixhaven-campaign')).toBe('https://raw.githubusercontent.com/Cuts01/strixhaven-campaign/main/campaign.json');
    expect(normalizeSourceUrl('https://github.com/a/b/blob/main/x/campaign.json')).toBe('https://raw.githubusercontent.com/a/b/main/x/campaign.json');
    expect(assetUrl('images/mapa.png', 'https://raw.githubusercontent.com/a/b/main/campaign.json')).toBe('https://raw.githubusercontent.com/a/b/main/images/mapa.png');
  });
});

describe('Mi decena y links', () => {
  it('usa las franjas de la campaña o arma una por hora', async () => {
    const { gridBands, blankCampaign } = await import('../model/campaign');
    const k = blankCampaign('x');
    const hourly = gridBands(k.calendar, [{ day: 1, start: 540, end: 630 }, { day: 2, start: 1260, end: 1350 }]);
    expect(hourly[0]).toMatchObject({ label: '8:00', start: 480, end: 540 });
    expect(hourly.at(-1)).toMatchObject({ start: 1320, end: 1380 });
    k.calendar.bands = [{ label: 'Mañana', hint: '9:00–10:30', start: 525, end: 645 }];
    expect(gridBands(k.calendar, [])).toEqual(k.calendar.bands);
  });
  it('arma el link para invitar con el link corto del repo', async () => {
    const { shareLink, shortSourceUrl } = await import('../model/campaign');
    expect(shortSourceUrl('https://raw.githubusercontent.com/Cuts01/strixhaven-campaign/main/campaign.json')).toBe('https://github.com/Cuts01/strixhaven-campaign');
    expect(shareLink('https://cuts01.github.io/DnDSheet/', 'https://raw.githubusercontent.com/Cuts01/strixhaven-campaign/main/campaign.json')).toBe(
      'https://cuts01.github.io/DnDSheet/?campaign=https://github.com/Cuts01/strixhaven-campaign'
    );
    expect(new URL(shareLink('https://a.io/', 'https://x.io/c.json?v=2')).searchParams.get('campaign')).toBe('https://x.io/c.json?v=2');
  });
  it('colorea por tipo de día y por colegio', async () => {
    const { dayTone, slotColor } = await import('./schedule');
    expect(['Clases', 'Sin clase', 'Libre', ''].map(dayTone)).toEqual(['class', 'off', 'free', '']);
    expect(slotColor('elective', 'Quandrix')).toBe('#4fc3a1');
    expect(slotColor('elective', 'Otra')).toBe('var(--temp)');
  });
});

describe('DC de clase', () => {
  it('Estudios Generales, optativa de colegio y Nivel 2.º año', async () => {
    const { classDC } = await import('./schedule');
    const k = CatalogSchema.parse({ rules: { classDC: 3, collegeDC: 5, level2DC: 7 } });
    const c = (x: object) => ({ id: 'x', code: '', name: '', college: '', required: false, level2: false, desc: '', room: '', prof: '', blocks: [], ...x });
    expect(classDC(k, c({ college: 'Estudios Generales' }))).toBe(3);
    expect(classDC(k, c({ college: 'Quandrix' }))).toBe(5);
    expect(classDC(k, c({ college: 'Quandrix', level2: true }))).toBe(7);
    k.rules.collegeDC = 0;
    expect(classDC(k, c({ college: 'Quandrix' }))).toBe(3);
  });
});

describe('Evaluación y gente', () => {
  it('bonus de PP y DC del final', async () => {
    const { ppBonus, finalDC } = await import('./schedule');
    const k = CatalogSchema.parse({ rules: { ppStep: 3, ppMax: 3, finalDC: 12, collegeFinalDC: 15, level2FinalDC: 17 } });
    expect([0, 2, 3, 7, 9, 20].map((n) => ppBonus(k, n))).toEqual([0, 0, 1, 2, 3, 3]);
    const c = (x: object) => ({ id: 'x', code: '', name: '', college: '', required: false, level2: false, desc: '', room: '', prof: '', blocks: [], ...x });
    expect([finalDC(k, c({ college: 'Estudios Generales' })), finalDC(k, c({ college: 'Lorehold' })), finalDC(k, c({ level2: true }))]).toEqual([12, 15, 17]);
  });
  it('saca nombres del catálogo para Relaciones', async () => {
    const { campaignPeople } = await import('./schedule');
    const k = CatalogSchema.parse({
      courses: [{ id: 'a', code: 'SIL 110', prof: 'Profesora Breena · ayudante: Xyla Langnig' }],
      clubs: [{ id: 'c', name: 'Debate', president: 'Mila Rook (Silverquill · 3.º)', sponsor: 'Breena, la Demagoga' }],
      jobs: [{ id: 'j', name: 'Biblioplex', boss: 'Isabough, bibliotecaria jefa' }]
    });
    const p = campaignPeople(k, ['Fern Berry']);
    expect(p.map((x) => x.name)).toEqual(['Breena', 'Fern Berry', 'Isabough', 'Mila Rook', 'Xyla Langnig']);
    expect(p.find((x) => x.name === 'Breena')?.tag).toBe('Profesorado · SIL 110 / Patrocina · Debate');
  });
});
