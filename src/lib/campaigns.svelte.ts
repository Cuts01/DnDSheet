import { db } from './db';
import { CampaignFileSchema, CampaignSchema, blankCampaign, normalizeSourceUrl, type Campaign } from './model/campaign';
import { uid } from './model/character';

const ENABLED_KEY = 'hoja5e:campaigns';

/* Huella del archivo bajado (FNV-1a): detecta cambios aunque nadie actualice updatedAt. */
function hashText(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16);
}
const appVersion = () => (typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '');

/* Baja y valida un campaign.json publicado (sin caché, para ver siempre lo último). */
async function fetchCampaign(link: string): Promise<{ incoming: Campaign; version: string }> {
  const url = normalizeSourceUrl(link);
  const res = await fetch(`${url}${url.includes('?') ? '&' : '?'}t=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(String(res.status));
  const text = await res.text();
  const raw = JSON.parse(text);
  const file = CampaignFileSchema.safeParse(raw);
  const incoming = file.success ? file.data.campaign : CampaignSchema.parse((raw as { campaign?: unknown })?.campaign ?? raw);
  // La versión de la app entra en la huella: si la app se actualiza (y entiende campos nuevos), vuelve a aplicar el archivo.
  return { incoming, version: `${hashText(text)}|${appVersion()}` };
}

/* Campaña que maneja un DM desde un link: sus datos se actualizan solos y no se editan en la app. */
export const managed = (c: Campaign | null | undefined) => !!c?.sourceUrl;

const readEnabled = () => {
  try {
    return localStorage.getItem(ENABLED_KEY) === '1';
  } catch {
    return false;
  }
};

/*
 * Campañas guardadas en IndexedDB (tabla campaigns). Son opcionales: la pestaña aparece solo si se activan en Datos.
 * Los formularios editan `list` directo; `touch` programa el guardado de esa campaña.
 */
class CampaignStore {
  list = $state<Campaign[]>([]);
  loaded = $state(false);
  enabled = $state(readEnabled());

  #timers = new Map<string, ReturnType<typeof setTimeout>>();

  async load() {
    try {
      const rows = await db.campaigns.toArray();
      this.list = rows
        .map((r) => CampaignSchema.safeParse(r.data))
        .filter((r) => r.success)
        .map((r) => r.data!)
        .sort((a, b) => a.name.localeCompare(b.name));
    } catch {
      this.list = [];
    }
    this.loaded = true;
  }

  setEnabled(on: boolean) {
    this.enabled = on;
    try {
      localStorage.setItem(ENABLED_KEY, on ? '1' : '0');
    } catch {
      /* sin storage: dura hasta recargar */
    }
  }

  get(id: string | null | undefined): Campaign | null {
    return id ? (this.list.find((x) => x.id === id) ?? null) : null;
  }

  async create(name: string): Promise<Campaign> {
    const c = blankCampaign(uid(), name);
    c.updatedAt = new Date().toISOString();
    await db.campaigns.put({ id: c.id, data: c });
    this.list = [...this.list, c].sort((a, b) => a.name.localeCompare(b.name));
    return this.get(c.id)!;
  }

  /* Agrega (o actualiza) una campaña que viene en un respaldo. */
  async upsert(raw: unknown): Promise<Campaign | null> {
    const r = CampaignSchema.safeParse(raw);
    if (!r.success) return null;
    await db.campaigns.put({ id: r.data.id, data: r.data });
    this.list = [...this.list.filter((x) => x.id !== r.data.id), r.data].sort((a, b) => a.name.localeCompare(b.name));
    return this.get(r.data.id);
  }

  /*
   * Importa un archivo de campaña. Si ya existe (mismo id), actualiza lo que viene del DM
   * (catálogo, nombres de días, término, reglas y eventos nuevos) sin tocar tus notas ni el día actual.
   */
  async importFile(raw: unknown): Promise<{ ok: true; campaign: Campaign; updated: boolean } | { ok: false; error: string }> {
    const f = CampaignFileSchema.safeParse(raw);
    const r = f.success ? { success: true as const, data: f.data.campaign } : CampaignSchema.safeParse((raw as { campaign?: unknown })?.campaign ?? raw);
    if (!r.success) return { ok: false, error: 'invalid' };
    const incoming = r.data;
    // Con una campaña en la app, la pestaña Campaña aparece sola.
    this.setEnabled(true);
    const have = this.get(incoming.id);
    if (!have) {
      const c = await this.upsert({ ...incoming, updatedAt: new Date().toISOString() });
      return c ? { ok: true, campaign: c, updated: false } : { ok: false, error: 'invalid' };
    }
    const merged: Campaign = {
      ...$state.snapshot(have),
      // Lo que escribe el DM (nombre, house rules, catálogo, calendario) manda; lo tuyo (día actual, eventos propios) se queda.
      name: incoming.name || have.name,
      dm: incoming.dm || have.dm,
      notes: incoming.notes || have.notes,
      sourceUrl: have.sourceUrl || incoming.sourceUrl,
      catalog: incoming.catalog,
      strixhaven: incoming.strixhaven || have.strixhaven,
      calendar: {
        ...have.calendar,
        dayNames: incoming.calendar.dayNames,
        term: incoming.calendar.term || have.calendar.term,
        start: incoming.calendar.start ?? have.calendar.start,
        monthDays: incoming.calendar.monthDays,
        monthNames: incoming.calendar.monthNames,
        bands: incoming.calendar.bands
      },
      // Los eventos del DM se actualizan por id; los que agregaste tú se quedan.
      events: [...have.events.filter((x) => !incoming.events.some((e) => e.id === x.id)), ...incoming.events],
      updatedAt: new Date().toISOString()
    };
    const c = await this.upsert(merged);
    return c ? { ok: true, campaign: c, updated: true } : { ok: false, error: 'invalid' };
  }

  /* Estado de la última revisión del link, por campaña (solo en memoria). */
  syncStatus = $state<Record<string, string>>({});

  /*
   * Baja la campaña de su link de actualización y la aplica si cambió.
   * Si el archivo no se puede bajar o viene roto, se queda con la versión que ya tenías.
   */
  async sync(id: string, force = false): Promise<'updated' | 'same' | 'error' | 'none'> {
    const have = this.get(id);
    if (!have?.sourceUrl) return 'none';
    this.syncStatus = { ...this.syncStatus, [id]: 'checking' };
    try {
      const { incoming, version } = await fetchCampaign(have.sourceUrl);
      if (incoming.id !== id) throw new Error('id');
      if (!force && version === have.sourceVersion) {
        have.lastSync = new Date().toISOString();
        await this.save(id);
        this.syncStatus = { ...this.syncStatus, [id]: 'same' };
        return 'same';
      }
      const r = await this.importFile({ format: 'dndsheet-campaign', version: 1, campaign: incoming });
      if (!r.ok) throw new Error('invalid');
      const now = this.get(id)!;
      now.sourceVersion = version;
      now.lastSync = new Date().toISOString();
      await this.save(id);
      this.syncStatus = { ...this.syncStatus, [id]: 'updated' };
      return 'updated';
    } catch {
      this.syncStatus = { ...this.syncStatus, [id]: 'error' };
      return 'error';
    }
  }

  /* Agrega (o actualiza) la campaña publicada en un link y lo deja como su link de actualización. */
  async importFromUrl(url: string): Promise<Campaign | null> {
    try {
      const { incoming, version } = await fetchCampaign(url);
      const r = await this.importFile({ format: 'dndsheet-campaign', version: 1, campaign: { ...incoming, sourceUrl: incoming.sourceUrl || normalizeSourceUrl(url) } });
      if (!r.ok) return null;
      const c = this.get(r.campaign.id)!;
      if (!c.sourceUrl) c.sourceUrl = normalizeSourceUrl(url);
      c.sourceVersion = version;
      c.lastSync = new Date().toISOString();
      await this.save(c.id);
      return c;
    } catch {
      return null;
    }
  }

  /* Revisa todas las campañas con link (al abrir la app y al volver la conexión). */
  async syncAll() {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    await Promise.all(this.list.filter((x) => x.sourceUrl).map((x) => this.sync(x.id)));
  }

  /* Programa el guardado de una campaña editada en el formulario. */
  touch(id: string) {
    clearTimeout(this.#timers.get(id));
    this.#timers.set(
      id,
      setTimeout(() => void this.save(id), 300)
    );
  }

  async save(id: string) {
    clearTimeout(this.#timers.get(id));
    this.#timers.delete(id);
    const c = this.get(id);
    if (!c) return;
    c.updatedAt = new Date().toISOString();
    await db.campaigns.put({ id, data: $state.snapshot(c) });
  }

  async flush() {
    await Promise.all([...this.#timers.keys()].map((id) => this.save(id)));
  }

  async remove(id: string) {
    clearTimeout(this.#timers.get(id));
    this.#timers.delete(id);
    await db.campaigns.delete(id);
    this.list = this.list.filter((x) => x.id !== id);
  }
}

export const campaigns = new CampaignStore();
