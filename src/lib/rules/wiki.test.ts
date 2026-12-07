import { describe, expect, it } from 'vitest';
import { CLASS_PRESETS, ItemEntrySchema, blankCharacter, classFromPreset, type Character } from '../model/character';
import { parsePack, type Pack } from '../model/pack';
import { asiSlots, passive } from './derive';
import { allGrantedEffects, applyBackground, characterFeatures, featByName, findRef } from './features';
import { featPrereqFails, resistances } from './grants';
import { longRest } from './rests';
import { belovedCount, collegeOf, relStatus, studentDice } from '../strixhaven';
import { spellAttacks, spellEntryFrom, spellList, subclassSpells } from './spells';

/* Pruebas con los packs reales de public/packs (se saltan si no están). */
const fsName = 'node:fs';
const { readFileSync, existsSync } = await import(/* @vite-ignore */ fsName);
const load = (r: string): Pack | null => {
  const f = `public/packs/wiki-${r}.json`;
  if (!existsSync(f)) return null;
  const p = parsePack(JSON.parse(readFileSync(f, 'utf8')));
  return p.ok ? p.pack : null;
};
const p14 = load('2014');
const p24 = load('2024');
const cls = (name: string, level: number) => classFromPreset(CLASS_PRESETS.find((p) => p.name === name)!, level);

describe.skipIf(!p14 || !p24)('packs de la wiki', () => {
  it('Observant como ASI de Warlock 4 suma +5 a passive Perception', () => {
    const c: Character = { ...blankCharacter(), classes: [cls('Warlock', 4)] };
    const slot = asiSlots(c)[0];
    c.advancements[slot.key] = { kind: 'feat', asi: [], featRef: 'wiki-2014:observant', featName: 'Observant', featAbility: 'wis' } as Character['advancements'][string];
    expect(passive(c, 'perception', allGrantedEffects(c, [p14!]))).toBe(passive(c, 'perception') + 5);
  });

  it('Backgrounds post-PHB 2024: feat fijo, feat a elegir y Spells of the Mark', () => {
    const w = cls('Wizard', 3);
    let c: Character = { ...blankCharacter(), ruleset: '2024', classes: [w] };
    c = applyBackground(c, findRef([p24!], 'wiki-2024:house-cannith-heir', (p) => p.backgrounds), [p24!]);
    expect(c.feats.map((f) => f.name)).toEqual(['Mark of Making']);
    const exp = [...(subclassSpells(c, [p24!]).expanded.get(w.id) ?? [])];
    expect(exp).toContain('spiritualweapon');
    let h: Character = { ...blankCharacter(), ruleset: '2024', classes: [cls('Fighter', 1)] };
    h = applyBackground(h, findRef([p24!], 'wiki-2024:haunted-one', (p) => p.backgrounds), [p24!]);
    expect(h.feats).toHaveLength(1);
    expect(h.feats[0].ref).toBeNull();
  });

  it('Strixhaven: background con su Initiate, college spells en la lista y datos de campaña', () => {
    const w = cls('Wizard', 3);
    let c: Character = { ...blankCharacter(), ruleset: '2024', classes: [w] };
    const bg = findRef(p24 ? [p24] : [], 'wiki-2024:quandrix-student', (p) => p.backgrounds);
    expect(bg?.item.name).toBe('Quandrix Student');
    c = applyBackground(c, bg, [p24!]);
    expect(c.feats.map((f) => f.name)).toContain('Strixhaven Initiate (Quandrix)');
    const exp = [...(subclassSpells(c, [p24!]).expanded.get(w.id) ?? [])];
    expect(exp).toContain('vortexwarp');
    expect(exp).not.toContain('haste'); // 3rd level: aún no
    expect(collegeOf(c)).toBe('Quandrix');
    // Strixhaven Mascot pide nivel 4 y el Initiate.
    const mascot = featByName([p24!], 'Strixhaven Mascot', '2024')!.item;
    expect(featPrereqFails({ ...c, classes: [cls('Wizard', 4)] }, mascot, [p24!])).toEqual([]);
    expect(featPrereqFails({ ...blankCharacter(), ruleset: '2024', classes: [cls('Fighter', 4)] }, mascot, [p24!])).toContain('Strixhaven Initiate feat');
    // Student dice, relaciones y Long Rest.
    c.strixhaven = { ...c.strixhaven, enabled: true, year: 1, extracurriculars: ['Dragonchess Club'], exams: [{ id: 'e1', year: 1, name: 'Magical Physiologies', skills: 'Arcana, Medicine', result: 'aced' }, { id: 'e0', year: 2, name: 'Old', skills: 'History', result: 'aced' }] };
    const dice = studentDice(c);
    expect(dice.map((d) => d.source)).toEqual(['Dragonchess Club', 'Magical Physiologies', 'Magical Physiologies']);
    expect(dice[0].skills).toEqual(['Deception', 'Investigation']);
    c.strixhaven.relationships = [{ id: 'r', name: 'Rubina', points: 2, beloved: true, boon: '', bane: '', notes: '' }, { id: 'q', name: 'Quentin', points: -2, beloved: false, boon: '', bane: '', notes: '' }];
    expect(c.strixhaven.relationships.map(relStatus)).toEqual(['beloved', 'rival']);
    expect(belovedCount(c)).toBe(1);
    c.strixhaven.diceUsed = [dice[0].id];
    c.strixhaven.belovedUsed = 1;
    const rested = longRest(c);
    expect(rested.strixhaven.diceUsed).toEqual([]);
    expect(rested.strixhaven.belovedUsed).toBe(0);
  });

  it('Genie: el tipo de genie cambia los spells extra, Genie\'s Wrath y la resistance de Elemental Gift', () => {
    const k = cls('Warlock', 6);
    k.subclassId = 'wiki-2014:warlock/the-genie';
    const c: Character = { ...blankCharacter(), classes: [k], spellVariants: { [k.id]: 'Efreeti (Fire)' } };
    const info = subclassSpells(c, [p14!]);
    expect(info.variants[0]).toMatchObject({ label: 'Genie kind', value: 'Efreeti (Fire)' });
    const exp = [...(info.expanded.get(k.id) ?? [])];
    expect(exp).toContain('fireball');
    expect(exp).toContain('detectevilandgood');
    expect(exp).not.toContain('sanctuary');
    const names = characterFeatures(c, [p14!])[0].features.map((f) => f.feature.name);
    expect(names).toContain("Genie's Wrath (Efreeti)");
    expect(names).not.toContain("Genie's Wrath (Dao)");
    expect(resistances(c, [p14!])).toEqual(['fire']);
    const marid = { ...c, spellVariants: { [k.id]: 'Marid (Water)' } };
    expect(resistances(marid, [p14!])).toEqual(['cold']);
  });

  it('Life Domain 2014 da sus spells según nivel, y Land druid según terreno', () => {
    const k = cls('Cleric', 3);
    k.subclassId = 'wiki-2014:cleric/life-domain';
    const c: Character = { ...blankCharacter(), classes: [k] };
    const names = subclassSpells(c, [p14!]).always.map((g) => g.name).sort();
    expect(names).toEqual(['Bless', 'Cure Wounds', 'Lesser Restoration', 'Spiritual Weapon']);
    const d = cls('Druid', 5);
    d.subclassId = 'wiki-2014:druid/circle-of-the-land';
    const cd: Character = { ...blankCharacter(), classes: [d], spellVariants: { [d.id]: 'Coast' } };
    const info = subclassSpells(cd, [p14!]);
    expect(info.variants[0].options).toContain('Underdark');
    expect(info.always.map((g) => g.name).sort()).toEqual(['Mirror Image', 'Misty Step', 'Water Breathing', 'Water Walk']);
  });

  it('Warlock 2014 Fiend expande la lista; 2024 Fiend las prepara', () => {
    const k = cls('Warlock', 3);
    k.subclassId = 'wiki-2014:warlock/fiend';
    const c: Character = { ...blankCharacter(), classes: [k] };
    const info = subclassSpells(c, [p14!]);
    expect(info.always).toHaveLength(0);
    expect(info.expanded.get(k.id)?.has('scorchingray')).toBe(true);
    expect(info.expanded.get(k.id)?.has('fireball')).toBe(false);
    const k2 = cls('Warlock', 3);
    k2.subclassId = 'wiki-2024:warlock/fiend-patron';
    const c2: Character = { ...blankCharacter(), ruleset: '2024', classes: [k2] };
    expect(subclassSpells(c2, [p24!]).always.map((g) => g.name)).toContain('Scorching Ray');
  });

  it('Eldritch Blast escala por nivel y suma CHA con Agonizing Blast', () => {
    const c: Character = { ...blankCharacter(), classes: [cls('Warlock', 5)], abilities: { str: 8, dex: 14, con: 14, int: 10, wis: 10, cha: 18 } };
    const eb = spellList([p14!], '2014').find((r) => r.item.name === 'Eldritch Blast')!;
    const fb = spellList([p14!], '2014').find((r) => r.item.name === 'Fire Bolt')!;
    c.spells = [spellEntryFrom(eb, c.classes[0].id), spellEntryFrom(fb, c.classes[0].id)];
    c.invocations = [{ id: 'i', ref: 'wiki-2014:agonizing-blast', name: 'Agonizing Blast' }];
    const a = spellAttacks(c, [p14!]);
    expect(a.find((x) => x.name === 'Eldritch Blast')).toMatchObject({ kind: 'attack', toHit: 7, damage: '1d10 + 4 force', note: '2 rayos' });
    expect(a.find((x) => x.name === 'Fire Bolt')?.damage).toBe('2d10 fire');
  });
});

describe.skipIf(!p14)('spells de feats', () => {
  it('Fey Touched da Misty Step gratis y una spell elegida de nivel 1', async () => {
    const { featSpells, spellAttacks } = await import('./spells');
    const c: Character = { ...blankCharacter(), classes: [cls('Warlock', 4)] };
    c.feats = [{ id: 'f', ref: 'wiki-2014:fey-touched', name: 'Fey Touched', source: 'other', ability: 'cha' }];
    let r = featSpells(c, [p14!]);
    expect(r.granted.map((g) => g.name)).toEqual(['Misty Step']);
    expect(r.slots[0].picks[0].options.every((o) => o.item.level === 1 && ['Divination', 'Enchantment'].includes(o.item.school))).toBe(true);
    c.featSpells['f|wiki-2014:fey-touched'] = { list: '', ability: null, picks: { 1: ['Dissonant Whispers'] } };
    r = featSpells(c, [p14!]);
    expect(r.granted.map((g) => g.name)).toEqual(['Misty Step', 'Dissonant Whispers']);
    expect(r.granted[1].ability).toBe('cha');
    expect(r.granted[1].freeKey?.startsWith('L:')).toBe(true);
    const atk = spellAttacks(c, [p14!], r.granted);
    expect(atk.map((a) => a.name)).toContain('Dissonant Whispers');
  });

  it('Magic Initiate pide lista y usa su ability', async () => {
    const { featSpells } = await import('./spells');
    const c: Character = { ...blankCharacter(), classes: [cls('Fighter', 1)] };
    c.feats = [{ id: 'm', ref: 'wiki-2014:magic-initiate', name: 'Magic Initiate', source: 'other', ability: null }];
    let r = featSpells(c, [p14!]);
    expect(r.slots[0].lists).toContain('Wizard');
    expect(r.slots[0].picks[0].options).toHaveLength(0);
    c.featSpells['m|wiki-2014:magic-initiate'] = { list: 'Wizard', ability: null, picks: { 0: ['Fire Bolt', 'Mage Hand'], 1: ['Shield'] } };
    r = featSpells(c, [p14!]);
    expect(r.slots[0].ability).toBe('int');
    expect(r.granted.map((g) => g.name)).toEqual(['Fire Bolt', 'Mage Hand', 'Shield']);
  });
});

describe.skipIf(!p14)('feats sin referencia', () => {
  it('un feat escrito a mano (sin ref) se reconoce por nombre', async () => {
    const { featSpells } = await import('./spells');
    const c: Character = { ...blankCharacter(), classes: [cls('Warlock', 4)] };
    const slot = asiSlots(c)[0];
    c.advancements[slot.key] = { kind: 'feat', asi: [], featRef: null, featName: 'Fey Touched', featAbility: 'cha' } as Character['advancements'][string];
    expect(featSpells(c, [p14!]).granted.map((g) => g.name)).toEqual(['Misty Step']);
  });
});

describe.skipIf(!p14 || !p24)('pact boons e invocations', () => {
  it('Pact of the Chain 2014 da Find Familiar; Armor of Shadows da Mage Armor a voluntad', async () => {
    const { featSpells } = await import('./spells');
    const c: Character = { ...blankCharacter(), classes: [cls('Warlock', 4)], pactBoon: 'chain' };
    c.invocations = [{ id: 'a', ref: 'wiki-2014:armor-of-shadows', name: 'Armor of Shadows' }];
    const g = featSpells(c, [p14!]).granted;
    expect(g.map((x) => [x.name, x.uses])).toEqual([
      ['Mage Armor', 'will'],
      ['Find Familiar', 'none']
    ]);
  });
  it('Pact of the Chain 2024 es una invocation con Find Familiar sin slot', async () => {
    const { featSpells } = await import('./spells');
    const c: Character = { ...blankCharacter(), ruleset: '2024', classes: [cls('Warlock', 1)] };
    c.invocations = [{ id: 'p', ref: 'wiki-2024:pact-of-the-chain', name: 'Pact of the Chain' }];
    expect(featSpells(c, [p24!]).granted.map((x) => [x.name, x.uses])).toEqual([['Find Familiar', 'will']]);
  });
});

describe.skipIf(!p14 || !p24)('class features con proficiencies, recursos y elecciones', () => {
  it('Scout 2014 da expertise en Nature y Survival', async () => {
    const { syncGrants } = await import('./grants');
    const { skillLevel } = await import('./derive');
    const { SKILLS } = await import('./tables');
    const k = cls('Rogue', 3);
    k.subclassId = 'wiki-2014:rogue/scout';
    const c: Character = { ...blankCharacter(), classes: [k] };
    const next = syncGrants(c, [p14!])!;
    const n: Character = { ...c, skillPicks: next.skillPicks };
    expect(skillLevel(n, SKILLS.find((s) => s.id === 'nature')!)).toBe('expertise');
    expect(skillLevel(n, SKILLS.find((s) => s.id === 'survival')!)).toBe('expertise');
    // Al bajar a nivel 2 deja de valer.
    n.classes = [{ ...k, level: 2 }];
    expect(skillLevel(n, SKILLS.find((s) => s.id === 'nature')!)).toBe('none');
  });

  it('Battle Master tiene Superiority Dice y elige maneuvers según nivel', async () => {
    const { featureResources, featureChoiceSlots, extraChoices } = await import('./grants');
    const k = cls('Fighter', 7);
    k.subclassId = 'wiki-2014:fighter/battle-master';
    const c: Character = { ...blankCharacter(), classes: [k] };
    const dice = featureResources(c, [p14!]).find((r) => r.name === 'Superiority Dice')!;
    expect(dice).toMatchObject({ max: 5, die: 'd8', recharge: 'short' });
    const man = featureChoiceSlots(c, [p14!]).find((s) => s.label === 'Maneuvers')!;
    expect(man.count).toBe(5);
    expect(man.options.map((o) => o.name)).toContain('Riposte');
    expect(extraChoices(c, [p14!]).some((x) => x.kind === 'tool' && x.options.includes("Smith's Tools"))).toBe(true);
    const ac = featureResources(c, [p14!]).find((r) => r.name === 'Action Surge')!;
    expect(ac.max).toBe(1);
  });

  it('Monk 14 2014 es proficient en todos los saves; 2024 Protector da Heavy armor', async () => {
    const { syncGrants } = await import('./grants');
    const { proficiencies } = await import('./features');
    const m: Character = { ...blankCharacter(), classes: [cls('Monk', 14)] };
    expect(syncGrants(m, [p14!])!.autoSaves).toEqual(['str', 'dex', 'con', 'int', 'wis', 'cha']);
    const k = cls('Cleric', 1);
    const c: Character = { ...blankCharacter(), ruleset: '2024', classes: [k] };
    const fid = 'wiki-2024/cleric/1-divine-order';
    c.featureChoices = { [fid]: ['Protector'] };
    expect(proficiencies(c, [p24!]).armor).toContain('heavy');
  });

  it('las rests recuperan los recursos de features', async () => {
    const { shortRest, longRest } = await import('./rests');
    const c: Character = { ...blankCharacter(), featureUsed: { 'S:a': 2, 'L:b': 1, 'O:c': 3 } };
    const s = shortRest(c, { hitDice: [], arcane: [] });
    expect(s.featureUsed).toEqual({ 'L:b': 1, 'O:c': 2 });
    expect(longRest(s).featureUsed).toEqual({});
  });
});

describe.skipIf(!p14)('Expertise de Rogue', () => {
  it('solo sube skills que ya tienes y no da proficiency por sí sola', async () => {
    const { featureSkillSlots, syncGrants } = await import('./grants');
    const { skillLevel } = await import('./derive');
    const { SKILLS } = await import('./tables');
    const sk = (id: string) => SKILLS.find((s) => s.id === id)!;
    const k = cls('Rogue', 3);
    k.subclassId = 'wiki-2014:rogue/scout';
    let c: Character = { ...blankCharacter(), classes: [k], skillPicks: { class: ['stealth', 'acrobatics', 'insight', 'sleight-of-hand'] } };
    c = { ...c, skillPicks: syncGrants(c, [p14!])!.skillPicks };
    const slot = featureSkillSlots(c, [p14!]).find((s) => s.label.startsWith('Expertise'))!;
    expect(slot.count).toBe(2);
    expect(slot.from).toContain('stealth');
    expect(slot.from).not.toContain('athletics'); // no es proficient
    expect(slot.from).not.toContain('nature'); // ya tiene expertise por Survivalist
    // Aunque una elección vieja apunte a una skill sin proficiency, no la vuelve proficient.
    c.skillPicks[slot.source] = ['stealth', 'athletics'];
    expect(skillLevel(c, sk('stealth'))).toBe('expertise');
    expect(skillLevel(c, sk('athletics'))).toBe('none');
    // Las elecciones guardadas con la clave anterior (ftrx) se conservan.
    const old = slot.source.replace(/^ftru:/, 'ftrx:');
    const legacy: Character = { ...c, skillPicks: { ...c.skillPicks, [old]: ['insight'] } };
    delete legacy.skillPicks[slot.source];
    expect(syncGrants(legacy, [p14!])!.skillPicks[slot.source]).toEqual(['insight']);
  });
});

describe.skipIf(!p14 || !p24)('Expertise con Thieves Tools', () => {
  it('Rogue 2014 puede elegir Thieves\' Tools; 2024 no', async () => {
    const { featureSkillSlots } = await import('./grants');
    const { toolExpertise } = await import('./derive');
    const c: Character = { ...blankCharacter(), classes: [cls('Rogue', 1)], skillPicks: { class: ['stealth'] } };
    const slot = featureSkillSlots(c, [p14!]).find((s) => s.label.startsWith('Expertise'))!;
    expect(slot.from).toEqual(['stealth', 'tool:thieves-tools']);
    c.skillPicks[slot.source] = ['tool:thieves-tools'];
    expect(toolExpertise(c).has('tool:thieves-tools')).toBe(true);
    const c24: Character = { ...blankCharacter(), ruleset: '2024', classes: [cls('Rogue', 1)], skillPicks: { class: ['stealth'] } };
    expect(featureSkillSlots(c24, [p24!]).find((s) => s.label.startsWith('Expertise'))!.from).toEqual(['stealth']);
  });
});

describe.skipIf(!p14 || !p24)('feats y fighting styles con números', () => {
  it('Tough suma 2 HP por nivel y Resilient da el save', async () => {
    const { syncGrants } = await import('./grants');
    const { maxHp } = await import('./derive');
    const c: Character = { ...blankCharacter(), classes: [cls('Fighter', 4)] };
    const slot = asiSlots(c)[0];
    c.advancements[slot.key] = { kind: 'feat', asi: [], featRef: 'wiki-2014:tough', featName: 'Tough', featAbility: null } as Character['advancements'][string];
    c.hp.max = 36;
    const s = syncGrants(c, [p14!])!;
    expect(s.hpBonus).toBe(8);
    expect(maxHp({ ...c, hpBonus: s.hpBonus })).toBe(44);
    c.advancements[slot.key] = { kind: 'feat', asi: [], featRef: 'wiki-2014:resilient', featName: 'Resilient', featAbility: 'wis' } as Character['advancements'][string];
    expect(syncGrants(c, [p14!])!.autoSaves).toContain('wis');
  });

  it('Fighting Style Defense suma AC con armadura; Archery y Dueling ajustan ataques', async () => {
    const { armorClassInfo, attacks } = await import('./derive');
    const { itemList } = await import('./features');
    const item = (n: string) => {
      const r = itemList([p14!], '2014').find((x) => x.item.name === n)!;
      return { id: n, ref: r.value, name: n, kind: r.item.kind, qty: 1, equipped: true, attuned: false, bonus: 0, attackAbility: null, weight: 0, notes: '', weapon: r.item.weapon, armor: r.item.armor } as Character['inventory'][number];
    };
    const c: Character = { ...blankCharacter(), classes: [cls('Fighter', 1)], abilities: { str: 16, dex: 14, con: 14, int: 10, wis: 10, cha: 10 } };
    const fs = 'wiki-2014/fighter/1-fighting-style';
    c.inventory = [item('Chain Mail')];
    const before = armorClassInfo(c, allGrantedEffects(c, [p14!])).total;
    c.featureChoices = { [fs]: ['Defense'] };
    expect(armorClassInfo(c, allGrantedEffects(c, [p14!])).total).toBe(before + 1);
    c.inventory = [item('Longbow')];
    c.featureChoices = { [fs]: ['Archery'] };
    const bow = attacks(c, ['simple', 'martial'], allGrantedEffects(c, [p14!])).find((a) => a.name === 'Longbow')!;
    expect(bow.toHit).toBe(2 + 2 + 2);
    c.inventory = [item('Longsword')];
    c.featureChoices = { [fs]: ['Dueling'] };
    const ls = attacks(c, ['simple', 'martial'], allGrantedEffects(c, [p14!])).find((a) => a.name === 'Longsword')!;
    expect(ls.damage).toBe('1d8 + 5');
    expect(ls.versatile).toBe('1d10 + 3');
    // 2024: el Fighting Style se elige como feat.
    const c24: Character = { ...c, ruleset: '2024', featureChoices: { 'wiki-2024/fighter/1-fighting-style': ['Dueling'] } };
    c24.inventory = [{ ...item('Longsword') }];
    const ls24 = attacks(c24, ['simple', 'martial'], allGrantedEffects(c24, [p24!])).find((a) => a.name === 'Longsword')!;
    expect(ls24.damage).toBe('1d8 + 5');
  });
});

describe.skipIf(!p14 || !p24)('recursos de feats', () => {
  it('Lucky da Luck Points (3 en 2014, PB en 2024) y Martial Adept da su dado y maneuvers', async () => {
    const { featureResources, featureChoiceSlots } = await import('./grants');
    const c: Character = { ...blankCharacter(), classes: [cls('Fighter', 4)] };
    const slot = asiSlots(c)[0];
    c.advancements[slot.key] = { kind: 'feat', asi: [], featRef: 'wiki-2014:lucky', featName: 'Lucky', featAbility: null } as Character['advancements'][string];
    expect(featureResources(c, [p14!]).find((r) => r.name === 'Luck Points')).toMatchObject({ max: 3, recharge: 'long' });
    c.feats = [{ id: 'x', ref: 'wiki-2014:martial-adept', name: 'Martial Adept', source: 'other', ability: null }];
    expect(featureResources(c, [p14!]).find((r) => r.name === 'Superiority Die')).toMatchObject({ max: 1, die: 'd6', recharge: 'short' });
    expect(featureChoiceSlots(c, [p14!]).find((s) => s.featureId === 'feat:x')?.count).toBe(2);
    const c24: Character = { ...blankCharacter(), ruleset: '2024', classes: [cls('Fighter', 5)], feats: [{ id: 'y', ref: 'wiki-2024:lucky', name: 'Lucky', source: 'background', ability: null }] };
    expect(featureResources(c24, [p24!]).find((r) => r.name === 'Luck Points')?.max).toBe(3);
  });
});

describe.skipIf(!p14)('feats raciales', () => {
  it('solo los permite a su raza', async () => {
    const { racialFeatAllowed, featList } = await import('./features');
    const f = (n: string) => featList([p14!], '2014').find((x) => x.item.name === n)!.item;
    const as = (name: string, size = 'Medium'): Character => ({ ...blankCharacter(), species: { ...blankCharacter().species, name, size } });
    expect(racialFeatAllowed(f('Drow High Magic'), as('Drow'))).toBe(true);
    expect(racialFeatAllowed(f('Drow High Magic'), as('Wood Elf'))).toBe(false);
    expect(racialFeatAllowed(f('Elven Accuracy'), as('Half-Elf'))).toBe(true);
    expect(racialFeatAllowed(f('Dwarven Fortitude'), as('Duergar'))).toBe(true);
    expect(racialFeatAllowed(f('Fade Away'), as('Autognome', 'Small'))).toBe(false);
    expect(racialFeatAllowed(f('Squat Nimbleness'), as('Lightfoot Halfling', 'Small'))).toBe(true);
    expect(racialFeatAllowed(f('Prodigy'), as('Variant Human'))).toBe(true);
    expect(racialFeatAllowed(f('Orcish Fury'), as('Human'))).toBe(false);
    expect(racialFeatAllowed(f('Svirfneblin Magic'), as('Deep Gnome'))).toBe(true);
    expect(racialFeatAllowed(f('Lucky'), as('Human'))).toBe(true);
  });
});

describe.skipIf(!p14 || !p24)('rasgos de raza', () => {
  it('Aasimar da resistencias, Healing Hands, Light y Celestial Revelation desde nivel 3', async () => {
    const { featureResources, resistances } = await import('./grants');
    const { featSpells } = await import('./spells');
    const { speciesList, applySpecies } = await import('./features');
    for (const [p, rs] of [[p14!, '2014'], [p24!, '2024']] as const) {
      const ref = speciesList([p], rs).find((x) => x.item.name === 'Aasimar')!;
      let c: Character = { ...blankCharacter(), ruleset: rs, classes: [cls('Cleric', 2)] };
      c = applySpecies(c, ref);
      expect(resistances(c, [p])).toEqual(['necrotic', 'radiant']);
      expect(featureResources(c, [p]).map((r) => r.name)).toContain('Healing Hands');
      expect(featureResources(c, [p]).map((r) => r.name)).not.toContain('Celestial Revelation');
      expect(featSpells(c, [p]).granted.map((g) => g.name)).toContain('Light');
      c.classes = [cls('Cleric', 3)];
      expect(featureResources(c, [p]).map((r) => r.name)).toContain('Celestial Revelation');
    }
  });

  it('Tiefling 2014 suma Hellish Rebuke en nivel 3 y Darkness en 5', async () => {
    const { featSpells } = await import('./spells');
    const { speciesList, applySpecies } = await import('./features');
    const ref = speciesList([p14!], '2014').find((x) => x.item.name === 'Tiefling')!;
    let c: Character = applySpecies({ ...blankCharacter(), classes: [cls('Fighter', 3)] }, ref);
    expect(featSpells(c, [p14!]).granted.map((g) => g.name).sort()).toEqual(['Hellish Rebuke', 'Thaumaturgy']);
    c = { ...c, classes: [cls('Fighter', 5)] };
    expect(featSpells(c, [p14!]).granted.map((g) => g.name)).toContain('Darkness');
  });
});

describe.skipIf(!p14)('Primal Champion', () => {
  it('Barbarian 20 sube STR y CON 4, hasta 24', async () => {
    const { syncGrants } = await import('./grants');
    const { scoreBreakdown } = await import('./derive');
    const c: Character = { ...blankCharacter(), classes: [cls('Barbarian', 20)], abilities: { str: 20, dex: 10, con: 18, int: 10, wis: 10, cha: 10 } };
    const s = syncGrants(c, [p14!])!;
    const n: Character = { ...c, scoreBonus: s.scoreBonus };
    expect(scoreBreakdown(n, 'str').total).toBe(24);
    expect(scoreBreakdown(n, 'con').total).toBe(22);
  });
});

describe.skipIf(!p14 || !p24)('prerequisites de feats', () => {
  it('Fighter 20 sin spells: Shadow Touched sí, Metamagic Adept y War Caster no', async () => {
    const { featPrereqFails } = await import('./grants');
    const { featList, speciesList, applySpecies } = await import('./features');
    const f = (n: string, p = p14!, rs = '2014') => featList([p], rs).find((x) => x.item.name === n)!.item;
    const c: Character = { ...blankCharacter(), classes: [cls('Fighter', 20)], abilities: { str: 16, dex: 12, con: 14, int: 8, wis: 10, cha: 10 } };
    expect(featPrereqFails(c, f('Shadow Touched'), [p14!])).toEqual([]);
    expect(featPrereqFails(c, f('Metamagic Adept'), [p14!]).length).toBeGreaterThan(0);
    expect(featPrereqFails(c, f('War Caster'), [p14!]).length).toBeGreaterThan(0);
    // Un Aasimar sabe Light: ya puede lanzar al menos una spell.
    const aas = applySpecies(c, speciesList([p14!], '2014').find((x) => x.item.name === 'Aasimar')!);
    expect(featPrereqFails(aas, f('War Caster'), [p14!])).toEqual([]);
    // 2024: Level 4+ y abilities mínimas.
    const c24: Character = { ...c, ruleset: '2024', classes: [cls('Fighter', 3)] };
    expect(featPrereqFails(c24, f('Shadow Touched', p24!, '2024'), [p24!])).toEqual(['Level 4+']);
    const k = { ...c24, classes: [cls('Fighter', 4)] };
    expect(featPrereqFails(k, f('Keen Mind', p24!, '2024'), [p24!]).length).toBe(1);
    expect(featPrereqFails(k, f('Archery', p24!, '2024'), [p24!])).toEqual([]);
  });
});

describe.skipIf(!p24)('Weapon Mastery (2024)', () => {
  it('el Paladin elige dos tipos de arma y la mastery solo sale en esas', async () => {
    const { featureChoiceSlots, masteredWeapons } = await import('./grants');
    const { attacks } = await import('./derive');
    const c: Character = { ...blankCharacter(), ruleset: '2024', classes: [cls('Paladin', 1)] };
    const slot = featureChoiceSlots(c, [p24!]).find((s) => s.featureName === 'Weapon Mastery')!;
    expect(slot.count).toBe(2);
    expect(slot.options.map((o) => o.name)).toContain('Longsword');
    expect(slot.options.find((o) => o.name === 'Longsword')?.text).toMatch(/^Sap: /);
    c.featureChoices[slot.featureId] = ['Longsword'];
    const sword = (n: string) => ({ ...ItemEntrySchema.parse({ id: n, name: n, kind: 'weapon' }), equipped: true, weapon: { category: 'martial' as const, range: 'melee' as const, damage: '1d8', damageType: 'slashing', versatile: '1d10', properties: ['versatile'], normalRange: null, longRange: null, mastery: n.includes('Long') ? 'Sap' : 'Topple' } });
    c.inventory.push(sword('Longsword +1'), sword('Battleaxe'));
    const atk = attacks(c, ['simple', 'martial'], [], masteredWeapons(c, [p24!]));
    expect(atk.find((a) => a.name === 'Longsword +1')?.notes).toContain('Mastery: Sap');
    expect(atk.find((a) => a.name === 'Battleaxe')?.notes.some((n: string) => n.startsWith('Mastery'))).toBe(false);
  });
  it('Barbarian solo puede elegir armas cuerpo a cuerpo', async () => {
    const { optionList } = await import('./grants');
    const names = optionList([p24!], '2024', 'weapon-mastery:melee').options.map((o) => o.name);
    expect(names).toContain('Greataxe');
    expect(names).not.toContain('Longbow');
  });
});

describe('Revisión de subclases: lo que la app automatiza', () => {
  const sub = (cl: string, level: number, id: string, ruleset: Character['ruleset'] = '2024'): Character => {
    const k = cls(cl, level);
    k.subclassId = id;
    return { ...blankCharacter(), ruleset, classes: [k] };
  };
  it('Draconic Sorcery: AC sin armadura 10 + DEX + CHA', async () => {
    const { grantedEffects } = await import('./features');
    const { armorClassInfo } = await import('./derive');
    const c = sub('Sorcerer', 3, 'wiki-2024:sorcerer/draconic-sorcery');
    c.abilities = { ...c.abilities, dex: 14, cha: 18 };
    const info = armorClassInfo(c, grantedEffects(c, [p24!]));
    expect(info.total).toBe(16);
    expect(info.label).toContain('Draconic Resilience');
  });
  it('2014 Draconic Bloodline: 13 + DEX', async () => {
    const { grantedEffects } = await import('./features');
    const { armorClassInfo } = await import('./derive');
    const c = sub('Sorcerer', 1, 'wiki-2014:sorcerer/draconic-bloodline', '2014');
    c.abilities = { ...c.abilities, dex: 16 };
    expect(armorClassInfo(c, grantedEffects(c, [p14!])).total).toBe(16);
  });
  it('Gloom Stalker suma WIS a la iniciativa', async () => {
    const { grantedEffects } = await import('./features');
    const { initiative } = await import('./derive');
    const c = sub('Ranger', 3, 'wiki-2024:ranger/gloom-stalker');
    c.abilities = { ...c.abilities, dex: 14, wis: 16 };
    expect(initiative(c, grantedEffects(c, [p24!]))).toBe(2 + 3);
  });
  it('College of the Moon da un cantrip de Druid para elegir', async () => {
    const { featSpells } = await import('./spells');
    const c = sub('Bard', 3, 'wiki-2024:bard/college-of-the-moon');
    const slot = featSpells(c, [p24!]).slots.find((s) => s.name === 'Primal Lore');
    expect(slot?.lists).toEqual(['Druid']);
    expect(slot?.ability).toBe('cha');
    expect(slot?.picks.length).toBe(1);
  });
  it('Fiendish Resilience: la resistencia elegida se aplica', async () => {
    const { featureChoiceSlots, resistances } = await import('./grants');
    const c = sub('Warlock', 10, 'wiki-2024:warlock/fiend-patron');
    const slot = featureChoiceSlots(c, [p24!]).find((s) => s.featureName === 'Fiendish Resilience')!;
    expect(slot.options.map((o) => o.name)).not.toContain('Force');
    c.featureChoices[slot.featureId] = ['Fire'];
    expect(resistances(c, [p24!])).toContain('fire');
  });
  it('War Domain 17: resistencias fijas', async () => {
    const { resistances } = await import('./grants');
    expect(resistances(sub('Cleric', 17, 'wiki-2024:cleric/war-domain'), [p24!])).toEqual(expect.arrayContaining(['bludgeoning', 'piercing', 'slashing']));
  });
});
