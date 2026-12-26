import { ALL_ELITE_AFFIX_IDS } from './affixes';
import { RELIC_LIST } from './relics';
import { ALL_SPELL_IDS } from './spells';
import {
  AltarBuffType,
  BossId,
  EliteAffixId,
  FactionId,
  NodeType,
  RelicId,
  SceneryKind,
  SpellId,
  TeamId,
  TerrainTheme,
} from './types';

export type UnitFactionKey = 'human' | 'elf' | 'orc' | 'undead';

type BossAssetKey = 'boss_frost' | 'boss_void' | 'boss_obsidian';

function getBossAssetKey(bossId: BossId | null | undefined): BossAssetKey | null {
  if (bossId === 'frost_queen') return 'boss_frost';
  if (bossId === 'void_lord') return 'boss_void';
  if (bossId === 'obsidian_tyrant') return 'boss_obsidian';
  return null;
}

const THEMED_SCENERY: ReadonlySet<SceneryKind> = new Set([
  'tree_oak',
  'tree_cluster',
  'pine',
  'bush',
]);

const BOSS_SCENERY: ReadonlySet<SceneryKind> = new Set([
  'rock_large',
  'rock_pair',
  'fence',
]);

class SpriteStore {
  private images = new Map<string, HTMLImageElement>();
  public ready = false;
  /** Incremented whenever asset loading completes so offscreen terrain caches can re-bake */
  public version = 0;

  private loadOne(key: string, url: string): Promise<void> {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        this.images.set(key, img);
        resolve();
      };
      img.onerror = () => resolve();
      img.src = url;
    });
  }

  public async loadAll(): Promise<void> {
    const tasks: Promise<void>[] = [];
    const teams: TeamId[] = ['player', 'enemy1', 'enemy2', 'neutral'];

    const levels: readonly (1 | 2 | 3)[] = [1, 2, 3];

    for (const t of teams) {
      tasks.push(this.loadOne(`b_camp_${t}`, `/sprites/buildings/camp_${t}.png`));
      tasks.push(this.loadOne(`b_fortress_${t}`, `/sprites/buildings/fortress_${t}.png`));
      for (const lv of levels) {
        tasks.push(this.loadOne(`b_camp_${t}_lv${lv}`, `/sprites/buildings/camp_${t}_lv${lv}.png`));
        tasks.push(
          this.loadOne(`b_fortress_${t}_lv${lv}`, `/sprites/buildings/fortress_${t}_lv${lv}.png`)
        );
      }
    }
    for (const fac of ['elf', 'orc', 'undead'] as const) {
      tasks.push(this.loadOne(`b_camp_fac_${fac}`, `/sprites/buildings/camp_${fac}.png`));
      tasks.push(this.loadOne(`b_fortress_fac_${fac}`, `/sprites/buildings/fortress_${fac}.png`));
      for (const lv of levels) {
        tasks.push(
          this.loadOne(`b_camp_fac_${fac}_lv${lv}`, `/sprites/buildings/camp_${fac}_lv${lv}.png`)
        );
        tasks.push(
          this.loadOne(
            `b_fortress_fac_${fac}_lv${lv}`,
            `/sprites/buildings/fortress_${fac}_lv${lv}.png`
          )
        );
      }
    }
    tasks.push(this.loadOne('b_tower_base', '/sprites/buildings/tower_base.png'));
    tasks.push(this.loadOne('b_spire_base', '/sprites/buildings/spire_base.png'));
    for (const lv of levels) {
      tasks.push(this.loadOne(`b_tower_base_lv${lv}`, `/sprites/buildings/tower_base_lv${lv}.png`));
      tasks.push(this.loadOne(`b_spire_base_lv${lv}`, `/sprites/buildings/spire_base_lv${lv}.png`));
    }
    tasks.push(this.loadOne('b_altar_base', '/sprites/buildings/altar_base.png'));
    for (const buff of ['attack', 'speed', 'production'] as const) {
      tasks.push(this.loadOne(`b_altar_${buff}`, `/sprites/buildings/altar_${buff}.png`));
    }
    tasks.push(this.loadOne('b_boss_obsidian', '/sprites/buildings/boss_obsidian.png'));
    tasks.push(this.loadOne('b_boss_frost', '/sprites/buildings/boss_frost.png'));
    tasks.push(this.loadOne('b_boss_void', '/sprites/buildings/boss_void.png'));

    const bossKeys: readonly BossAssetKey[] = ['boss_frost', 'boss_void', 'boss_obsidian'];
    for (const bk of bossKeys) {
      for (const btype of ['camp', 'fortress', 'tower', 'spire'] as const) {
        tasks.push(this.loadOne(`b_${btype}_${bk}`, `/sprites/buildings/${btype}_${bk}.png`));
      }
      for (let i = 0; i < 3; i++) {
        tasks.push(this.loadOne(`u_${bk}_${i}`, `/sprites/units/${bk}_${i}.png`));
      }
    }

    const factions: UnitFactionKey[] = ['human', 'elf', 'orc', 'undead'];
    for (const fac of factions) {
      for (let i = 0; i < 3; i++) {
        tasks.push(this.loadOne(`u_${fac}_${i}`, `/sprites/units/${fac}_${i}.png`));
      }
    }

    // Seamless hand-drawn terrain tiles for all normal & Boss themes
    const themes: TerrainTheme[] = [
      'meadow',
      'autumn',
      'highland',
      'boss_frost',
      'boss_void',
      'boss_obsidian',
    ];
    for (const th of themes) {
      tasks.push(this.loadOne(`t_grass_${th}`, `/sprites/terrain/grass_${th}.png`));
    }

    // Matching hand-drawn scenery props
    const allScenery: SceneryKind[] = [
      'tree_oak',
      'tree_cluster',
      'pine',
      'bush',
      'rock_large',
      'rock_pair',
      'fence',
      'flowers',
    ];
    for (const kind of allScenery) {
      tasks.push(this.loadOne(`s_${kind}_meadow`, `/sprites/scenery/${kind}.png`));
      if (THEMED_SCENERY.has(kind)) {
        tasks.push(this.loadOne(`s_${kind}_autumn`, `/sprites/scenery/${kind}_autumn.png`));
        tasks.push(this.loadOne(`s_${kind}_highland`, `/sprites/scenery/${kind}_highland.png`));
        for (const bk of bossKeys) {
          tasks.push(this.loadOne(`s_${kind}_${bk}`, `/sprites/scenery/${kind}_${bk}.png`));
        }
      } else if (BOSS_SCENERY.has(kind)) {
        for (const bk of bossKeys) {
          tasks.push(this.loadOne(`s_${kind}_${bk}`, `/sprites/scenery/${kind}_${bk}.png`));
        }
      }
    }

    // Hand-drawn 2D spell icons, relic icons, faction emblems, elite affixes, UI icons & act map backgrounds
    for (const spId of ALL_SPELL_IDS) {
      tasks.push(this.loadOne(`sp_${spId}`, `/sprites/spells/${spId}.png`));
    }
    for (const rel of RELIC_LIST) {
      tasks.push(this.loadOne(`rel_${rel.id}`, `/sprites/relics/${rel.id}.png`));
    }
    for (const fac of factions) {
      tasks.push(this.loadOne(`fac_${fac}`, `/sprites/factions/${fac}.png`));
    }
    for (const af of ALL_ELITE_AFFIX_IDS) {
      tasks.push(this.loadOne(`aff_${af}`, `/sprites/affixes/${af}.png`));
    }
    for (const nt of ['battle', 'elite', 'event', 'camp', 'shop', 'boss'] as const) {
      tasks.push(this.loadOne(`ui_node_${nt}`, `/sprites/ui/node_${nt}.png`));
    }
    for (const cr of ['casual', 'standard', 'hard', 'master'] as const) {
      tasks.push(this.loadOne(`ui_crown_${cr}`, `/sprites/ui/crown_${cr}.png`));
    }
    for (const md of [
      'blitzkrieg',
      'total_domination',
      'iron_intercept',
      'flawless_run',
      'master_strategist',
      'four_kings',
      'boss_slayer',
      'relic_collector',
    ] as const) {
      tasks.push(this.loadOne(`ui_medal_${md}`, `/sprites/ui/medal_${md}.png`));
    }
    for (const act of [1, 2, 3] as const) {
      tasks.push(this.loadOne(`ui_map_act${act}`, `/sprites/ui/map_act${act}.jpg`));
    }

    await Promise.all(tasks);
    this.ready = true;
    this.version += 1;
  }

  public getBuilding(
    type: NodeType,
    team: TeamId,
    teamFaction?: UnitFactionKey | null,
    level: 1 | 2 | 3 = 1,
    bossId?: BossId | null,
    altarBuff?: AltarBuffType
  ): HTMLImageElement | null {
    const lv: 1 | 2 | 3 = level === 3 ? 3 : level === 2 ? 2 : 1;
    // Boss-controlled buildings (camp / fortress / tower / spire) use that Boss's exclusive theme set
    if (team === 'enemy1' && bossId && type !== 'altar') {
      const bk = getBossAssetKey(bossId);
      if (bk) {
        const bossBld = this.images.get(`b_${type}_${bk}`);
        if (bossBld) return bossBld;
      }
    }
    if (type === 'camp' || type === 'fortress') {
      if (team !== 'neutral' && teamFaction) {
        if (teamFaction === 'human') {
          const humanImg =
            this.images.get(`b_${type}_player_lv${lv}`) ??
            this.images.get(`b_${type}_player`);
          if (humanImg) return humanImg;
        } else {
          const facImg =
            this.images.get(`b_${type}_fac_${teamFaction}_lv${lv}`) ??
            this.images.get(`b_${type}_fac_${teamFaction}`);
          if (facImg) return facImg;
        }
      }
      return (
        this.images.get(`b_${type}_${team}_lv${lv}`) ??
        this.images.get(`b_${type}_${team}`) ??
        this.images.get(`b_${type}_player_lv${lv}`) ??
        this.images.get(`b_${type}_player`) ??
        null
      );
    }
    if (type === 'tower' || type === 'spire') {
      return (
        this.images.get(`b_${type}_base_lv${lv}`) ??
        this.images.get(`b_${type}_base`) ??
        null
      );
    }
    if (type === 'altar' && altarBuff) {
      return this.images.get(`b_altar_${altarBuff}`) ?? this.images.get('b_altar_base') ?? null;
    }
    return this.images.get(`b_${type}_base`) ?? null;
  }

  public getBossSprite(bossId: BossId | null): HTMLImageElement | null {
    const bk = getBossAssetKey(bossId);
    return bk ? (this.images.get(`b_${bk}`) ?? null) : null;
  }

  public getBossUnit(bossId: BossId | null, frame: 0 | 1 | 2): HTMLImageElement | null {
    const bk = getBossAssetKey(bossId);
    return bk ? (this.images.get(`u_${bk}_${frame}`) ?? null) : null;
  }

  public getBossObsidian(): HTMLImageElement | null {
    return this.images.get('b_boss_obsidian') ?? null;
  }

  public getUnitByFaction(fac: UnitFactionKey, frame: 0 | 1 | 2): HTMLImageElement | null {
    return this.images.get(`u_${fac}_${frame}`) ?? null;
  }

  public getUnit(team: Exclude<TeamId, 'neutral'>, frame: 0 | 1 | 2): HTMLImageElement | null {
    const fac: UnitFactionKey = team === 'player' ? 'human' : team === 'enemy1' ? 'orc' : 'undead';
    return this.images.get(`u_${fac}_${frame}`) ?? null;
  }

  public getTerrain(theme: TerrainTheme): HTMLImageElement | null {
    return this.images.get(`t_grass_${theme}`) ?? this.images.get('t_grass_meadow') ?? null;
  }

  public getSpellIcon(id: SpellId): HTMLImageElement | null {
    return this.images.get(`sp_${id}`) ?? null;
  }

  public getRelicIcon(id: RelicId): HTMLImageElement | null {
    return this.images.get(`rel_${id}`) ?? null;
  }

  public getFactionIcon(id: FactionId): HTMLImageElement | null {
    return this.images.get(`fac_${id}`) ?? null;
  }

  public getAffixIcon(id: EliteAffixId): HTMLImageElement | null {
    return this.images.get(`aff_${id}`) ?? null;
  }

  public getScenery(kind: SceneryKind, theme: TerrainTheme): HTMLImageElement | null {
    if (THEMED_SCENERY.has(kind) || BOSS_SCENERY.has(kind)) {
      return (
        this.images.get(`s_${kind}_${theme}`) ??
        this.images.get(`s_${kind}_meadow`) ??
        null
      );
    }
    return this.images.get(`s_${kind}_meadow`) ?? null;
  }
}

export const sprites = new SpriteStore();
