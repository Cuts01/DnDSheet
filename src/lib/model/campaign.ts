import { z } from 'zod';

/* Arcavios tiene semanas de 10 días; los nombres son editables (el libro no los nombra). */
export const DEFAULT_DAY_NAMES = Array.from({ length: 10 }, (_, i) => `Día ${i + 1}`);

export const CampaignEventSchema = z.object({
  id: z.string(),
  week: z.number().int().min(1),
  day: z.number().int().min(1).max(10),
  title: z.string().max(200).default(''),
  notes: z.string().max(2000).default('')
});
export type CampaignEvent = z.infer<typeof CampaignEventSchema>;

/* ---------- Catálogo de la campaña (lo que reparte el DM: cursos, clubes, equipos, trabajos) ---------- */
const str = (max = 2000) => z.string().max(max).default('');
/* Bloque de horario: día 1-10 y minutos desde las 0:00 (end puede pasar de 1440: madrugada). */
export const BlockSchema = z.object({ day: z.number().int().min(1).max(10), start: z.number().int().min(0), end: z.number().int().min(0) });
export type Block = z.infer<typeof BlockSchema>;
/* Fila de la cuadrícula: lo que empieza o pasa entre start y end (minutos) cae en ella. */
export const BandSchema = z.object({
  label: str(40),
  hint: str(40).describe('Texto bajo el nombre, ej. 9:00–10:30'),
  start: z.number().int().min(0),
  end: z.number().int().min(0)
});
export type Band = z.infer<typeof BandSchema>;
const DayEventSchema = z.object({ day: z.number().int().min(1).max(10), text: str(200) });

export const CatalogCourseSchema = z.object({
  id: z.string(),
  code: str(20),
  name: str(200),
  college: str(60),
  required: z.boolean().default(false),
  level2: z.boolean().default(false).describe('Nivel 2.º año: cuenta para el límite maxLevel2'),
  desc: str(),
  room: str(200),
  prof: str(200),
  blocks: z.array(BlockSchema).default([])
});
export const CatalogClubSchema = z.object({
  id: z.string(),
  name: str(200),
  category: str(80),
  when: str(300),
  where: str(300),
  sponsor: str(300),
  skills: z.array(z.string().max(80)).default([]).describe('Habilidades del Student Die'),
  desc: str(),
  president: str(200),
  vice: str(200),
  yearEvent: str(500),
  blocks: z.array(BlockSchema).default([]),
  events: z.array(DayEventSchema).default([])
});
export const CatalogTeamSchema = z.object({
  id: z.string(),
  name: str(200),
  college: str(60),
  when: str(300),
  coach: str(300),
  mascot: str(200),
  captain: str(200),
  vice: str(200),
  desc: str(),
  blocks: z.array(BlockSchema).default([]),
  events: z.array(DayEventSchema).default([])
});
export const ShiftSchema = z.object({
  id: z.string(),
  label: str(80),
  day: z.number().int().min(1).max(10),
  start: z.number().int().min(0).nullable().default(null).describe('null: hora a convenir'),
  end: z.number().int().min(0).nullable().default(null)
});
export const CatalogJobSchema = z.object({
  id: z.string(),
  name: str(200),
  desc: str(),
  positions: z.array(z.string().max(120)).default([]),
  boss: str(300),
  when: str(300),
  shifts: z.array(ShiftSchema).default([])
});
export const CatalogRulesSchema = z.object({
  minElectives: z.number().int().min(0).default(1),
  maxElectives: z.number().int().min(0).default(3),
  maxLevel2: z.number().int().min(0).default(1),
  maxClubs: z.number().int().min(0).default(2),
  maxJobs: z.number().int().min(0).default(1),
  teamCountsAsClub: z.boolean().default(true),
  jobUsesClubSlot: z.boolean().default(false).describe('Regla del libro: dos clubes, o un club y un trabajo'),
  scholarshipReplacesJob: z.boolean().default(true),
  teamGivesDie: z.boolean().default(false).describe('El equipo de Mage Tower da Student Die'),
  teamScholarship: str(120).describe('Beca del equipo de Mage Tower, ej. Beca completa'),
  otherScholarship: str(120).describe('Beca de otros deportes, ej. Media beca: 2 gp por semana'),
  teamPerk: str(300).describe('Lo que da el equipo en lugar del dado (ej. un favor)'),
  classDC: z.number().int().min(0).default(0).describe('DC de los checks de clase (2d6); 0: sin checks'),
  level2DC: z.number().int().min(0).default(0),
  collegeDC: z.number().int().min(0).default(0).describe('DC de las optativas de un colegio (no de Estudios Generales); 0: igual que classDC'),
  checkDice: str(40).describe('Dados del check de clase, ej. 2d6'),
  prepPoints: z.boolean().default(false).describe('Cada prueba superada da Puntos de Preparación (PP) para el examen final'),
  ppStep: z.number().int().min(1).default(3).describe('PP por cada +1 en el examen final'),
  ppMax: z.number().int().min(0).default(3).describe('Bonus máximo de PP en el examen final'),
  finalDC: z.number().int().min(0).default(0).describe('DC del examen final en Estudios Generales; 0: no se muestra'),
  collegeFinalDC: z.number().int().min(0).default(0),
  level2FinalDC: z.number().int().min(0).default(0),
  studyDice: z.array(z.string().max(10)).default(['d4', 'd6', 'd8']).describe('Dados que se ganan estudiando'),
  pay: str(80)
});
export type CatalogRules = z.infer<typeof CatalogRulesSchema>;
export const MapSchema = z.object({
  title: str(120),
  image: str(500).describe('Ruta en el repo (images/mapas/campus.jpg) o URL'),
  text: str(3000),
  places: z.array(z.object({ key: str(8).describe('Número o letra en el mapa'), name: str(200), desc: str(1500) })).default([])
});
export type CampaignMap = z.infer<typeof MapSchema>;
export const DocSchema = z.object({
  title: str(120),
  desc: str(500),
  path: str(500).describe('Ruta en el repo (documentos/.../x.html) o URL'),
  group: str(20).describe('Pestaña de Campaña donde sale: inicio, horario, calendario, clubes o gente')
});
export const CatalogSchema = z.object({
  dayTypes: z.array(z.string().max(30)).length(10).default(['', '', '', '', '', '', '', '', '', '']),
  rules: CatalogRulesSchema.default(() => CatalogRulesSchema.parse({})),
  courses: z.array(CatalogCourseSchema).default([]),
  clubs: z.array(CatalogClubSchema).default([]),
  teams: z.array(CatalogTeamSchema).default([]),
  jobs: z.array(CatalogJobSchema).default([]),
  guide: z.array(z.object({ title: str(120), text: str(6000), image: str(500).describe('Ruta en el repo (images/mapa.png) o URL') })).default([]),
  /* Mapas (campus, colegios...): se ven en Info, con zoom y la lista de lugares numerados. */
  maps: z.array(MapSchema).default([]),
  /* Panel del alumno: una página HTML del repo que la app muestra dentro, en su propia pestaña. */
  panel: str(500).describe('Ruta en el repo del HTML del panel (documentos/panel-del-alumno/panel-del-alumno.html)'),
  /* Novedades del DM, la más reciente primero. */
  news: z.array(z.object({ date: str(40), text: str(1000) })).default([]),
  /* Documentos del DM (HTML del repo): la app los muestra dentro, en la pestaña de su `group`. */
  docs: z.array(DocSchema).default([])
});
export type Catalog = z.infer<typeof CatalogSchema>;
export type CatalogCourse = z.infer<typeof CatalogCourseSchema>;
export type CatalogClub = z.infer<typeof CatalogClubSchema>;
export type CatalogTeam = z.infer<typeof CatalogTeamSchema>;
export type CatalogJob = z.infer<typeof CatalogJobSchema>;
export type Shift = z.infer<typeof ShiftSchema>;

/*
 * Campaña: datos compartidos por los PJs que juegan en ella.
 * Lo personal del PJ (college, relationships, sus clases de Strixhaven) sigue en el personaje.
 */
export const CampaignSchema = z.object({
  id: z.string(),
  name: z.string().max(120).default(''),
  dm: z.string().max(120).default(''),
  notes: z.string().max(8000).default('').describe('Detalles y house rules'),
  strixhaven: z.boolean().default(false),
  calendar: z
    .object({
      dayNames: z.array(z.string().max(40)).length(10).default(DEFAULT_DAY_NAMES),
      term: z.string().max(80).default('').describe('Ej. Year 1, Fall term'),
      /* Fecha del día 1 de la semana 1 (meses de monthDays días). Null: sin fechas. */
      start: z
        .object({ day: z.number().int().min(1).max(60), month: z.number().int().min(1).max(20), year: z.number().int().default(0) })
        .nullable()
        .default(null),
      monthDays: z.number().int().min(10).max(60).default(30),
      monthNames: z.array(z.string().max(30)).default(['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']),
      week: z.number().int().min(1).default(1),
      day: z.number().int().min(1).max(10).default(1),
      /* Filas de la cuadrícula semanal (Mi decena). Vacío: una fila por hora. */
      bands: z.array(BandSchema).default([])
    })
    .default(() => ({ dayNames: DEFAULT_DAY_NAMES, term: '', start: null, monthDays: 30, monthNames: [], week: 1, day: 1, bands: [] })),
  events: z.array(CampaignEventSchema).default([]),
  catalog: CatalogSchema.nullable().default(null),
  /* Link al campaign.json publicado (ej. raw de GitHub): la app lo revisa al abrirse y se actualiza sola. */
  sourceUrl: z.string().max(500).default(''),
  /* updatedAt de la última versión bajada del link, y cuándo se revisó. */
  sourceVersion: z.string().default(''),
  lastSync: z.string().default(''),
  updatedAt: z.string().default('')
});
export type Campaign = z.infer<typeof CampaignSchema>;

export const blankCampaign = (id: string, name = ''): Campaign => CampaignSchema.parse({ id, name });

/* Archivo para compartir una campaña (con su catálogo) e importarla en otra app. */
export const CampaignFileSchema = z.object({
  format: z.literal('dndsheet-campaign'),
  version: z.number().int(),
  campaign: CampaignSchema
});

/* Fecha de un día del calendario: "11 de septiembre" (o null si la campaña no tiene fecha de inicio). */
export function dateOf(cal: Campaign['calendar'], week: number, day: number): { day: number; month: number; year: number; label: string } | null {
  if (!cal.start) return null;
  const months = Math.max(1, cal.monthNames.length || 12);
  const idx = cal.start.day - 1 + (week - 1) * 10 + (day - 1);
  let month = cal.start.month - 1 + Math.floor(idx / cal.monthDays);
  const d = (idx % cal.monthDays) + 1;
  const year = cal.start.year + Math.floor(month / months);
  month = month % months;
  const name = cal.monthNames[month] ?? String(month + 1);
  return { day: d, month: month + 1, year, label: `${d} de ${name}` };
}

/* Convierte una ruta del repo (images/mapa.png) en URL usando la carpeta del link de actualización. */
export function assetUrl(path: string, sourceUrl: string): string {
  if (!path) return '';
  if (/^(https?:|data:)/.test(path)) return path;
  if (!sourceUrl) return '';
  try {
    return new URL(path, sourceUrl).href;
  } catch {
    return '';
  }
}

/* Acepta el link del repo, de la página del archivo o el raw, y devuelve el raw. */
export function normalizeSourceUrl(url: string): string {
  const u = url.trim();
  const blob = u.match(/^https:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/([^/]+)\/(.+)$/);
  if (blob) return `https://raw.githubusercontent.com/${blob[1]}/${blob[2]}/${blob[3]}/${blob[4]}`;
  const repo = u.match(/^https:\/\/github\.com\/([^/]+)\/([^/#?]+?)(?:\.git)?\/?$/);
  if (repo) return `https://raw.githubusercontent.com/${repo[1]}/${repo[2]}/main/campaign.json`;
  return u;
}

/* Filas de la cuadrícula: las de la campaña o, si no tiene, una por hora alrededor de lo que hay. */
export function gridBands(cal: Campaign['calendar'], blocks: Block[]): Band[] {
  if (cal.bands.length) return cal.bands;
  const lo = blocks.length ? Math.min(...blocks.map((b) => Math.floor(b.start / 60))) : 8;
  const hi = blocks.length ? Math.max(...blocks.map((b) => Math.ceil(b.end / 60))) : 20;
  const out: Band[] = [];
  const first = Math.min(lo, 8);
  const last = Math.max(hi, 20);
  for (let h = first; h < last; h++) out.push({ label: `${h}:00`, hint: '', start: h * 60, end: (h + 1) * 60 });
  return out;
}

/* El link al revés: del raw de GitHub (main/campaign.json) al link del repo, más corto para compartir. */
export function shortSourceUrl(url: string): string {
  const u = url.trim();
  const raw = u.match(/^https:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\/main\/campaign\.json$/);
  return raw ? `https://github.com/${raw[1]}/${raw[2]}` : u;
}

/* Link de la app que agrega la campaña al abrirlo: base + ?campaign=<link>. */
export function shareLink(base: string, sourceUrl: string): string {
  const src = shortSourceUrl(sourceUrl);
  if (!src) return '';
  return `${base}?campaign=${/[?&#\s]/.test(src) ? encodeURIComponent(src) : src}`;
}

/*
 * Link para abrir un documento del repo en el navegador. GitHub sirve los .html del raw como texto,
 * así que en repos de GitHub se usa su página (GitHub Pages: usuario.github.io/repo/...).
 */
export function docUrl(path: string, sourceUrl: string): string {
  if (!path) return '';
  if (/^https?:/.test(path)) return path;
  const raw = normalizeSourceUrl(sourceUrl).match(/^https:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\//);
  if (raw) return `https://${raw[1].toLowerCase()}.github.io/${raw[2]}/${path.replace(/^\.?\//, '')}`;
  return assetUrl(path, normalizeSourceUrl(sourceUrl));
}
