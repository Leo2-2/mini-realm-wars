import type { GameEngine } from './engine';
import { ALL_SPELL_IDS } from './spells';
import {
  AltarBuffType,
  BossId,
  FactionId,
  NodeType,
  SceneryKind,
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

function isBossTerrainTheme(theme: TerrainTheme): theme is BossAssetKey {
  return theme === 'boss_frost' || theme === 'boss_void' || theme === 'boss_obsidian';
}

function spriteUrl(pathWithoutExt: string): string {
  return `sprites/${pathWithoutExt}.webp`;
}

export function normalizeSpritePath(p: string): string {
  return p
    .trim()
    .split(/[?#]/)[0]
    .replace(/^\.?\//, '')
    .replace(/^sprites\//, '')
    .replace(/\.(webp|png)$/i, '');
}

export class SpriteStore {
  private images = new Map<string, HTMLImageElement>();
  private pathImages = new Map<string, HTMLImageElement>();
  private pending = new Map<string, Promise<void>>();
  public ready = false;
  /** Incremented after a battle asset batch completes so offscreen terrain caches can re-bake */
  public version = 0;

  private loadOne(key: string, url: string): Promise<void> {
    const normPath = normalizeSpritePath(url);
    const existing = this.images.get(key);
    if (existing?.complete && existing.naturalWidth > 0) {
      this.pathImages.set(normPath, existing);
      return Promise.resolve();
    }
    const existingByPath = this.pathImages.get(normPath);
    if (existingByPath?.complete && existingByPath.naturalWidth > 0) {
      this.images.set(key, existingByPath);
      return Promise.resolve();
    }
    const inflight = this.pending.get(key);
    if (inflight) return inflight;

    const task = new Promise<void>((resolve) => {
      let retried = false;
      const img = new Image();
      img.decoding = 'async';
      const finish = () => {
        this.pending.delete(key);
        resolve();
      };
      img.onload = () => {
        if (img.naturalWidth > 0) {
          this.images.set(key, img);
          this.pathImages.set(normPath, img);
        }
        finish();
      };
      img.onerror = () => {
        if (!retried) {
          retried = true;
          img.src = `${url}?retry=${Date.now()}`;
          return;
        }
        console.warn(`[sprites] failed to load ${url}`);
        finish();
      };
      img.src = url;
    });
    this.pending.set(key, task);
    return task;
  }

  /**
   * Load only the assets required by the current battle configuration.
   * Hero/title assets are handled by the browser, and HTML UI icons load when rendered.
   */
  public async preloadForBattle(engine: GameEngine): Promise<void> {
    const requests = new Map<string, string>();
    const add = (key: string, pathWithoutExt: string) => {
      if (!requests.has(key)) requests.set(key, spriteUrl(pathWithoutExt));
    };

    const theme = engine.map.theme;
    add(`t_grass_${theme}`, `terrain/grass_${theme}`);
    if (theme !== 'meadow') {
      // Keep a lightweight fallback if a theme tile fails or arrives late.
      add('t_grass_meadow', 'terrain/grass_meadow');
    }

    const sceneryKinds = new Set<SceneryKind>();
    for (const prop of engine.scenery) sceneryKinds.add(prop.kind);
    for (const kind of sceneryKinds) {
      const themed =
        THEMED_SCENERY.has(kind) || (BOSS_SCENERY.has(kind) && isBossTerrainTheme(theme));
      const assetTheme: TerrainTheme = themed ? theme : 'meadow';
      const file = assetTheme === 'meadow' ? kind : `${kind}_${assetTheme}`;
      add(`s_${kind}_${assetTheme}`, `scenery/${file}`);
    }

    const presentTypes = new Set<NodeType>();
    for (const node of engine.nodes) presentTypes.add(node.type);

    const activeTeams: Array<'player' | 'enemy1' | 'enemy2'> = ['player'];
    for (const enemy of engine.map.enemies) activeTeams.push(enemy.team);

    const bossAssetKey = getBossAssetKey(engine.bossId);
    const activeFactions = new Set<FactionId>();
    for (const team of activeTeams) {
      const faction = engine.getTeamFaction(team);
      if (faction) activeFactions.add(faction);
    }

    for (const type of ['camp', 'fortress'] as const) {
      if (!presentTypes.has(type)) continue;
      for (const faction of activeFactions) {
        const keyPart = faction === 'human' ? 'player' : `fac_${faction}`;
        const filePart = faction === 'human' ? 'player' : faction;
        for (const lv of [1, 2, 3] as const) {
          add(`b_${type}_${keyPart}_lv${lv}`, `buildings/${type}_${filePart}_lv${lv}`);
        }
      }
      for (const lv of [1, 2, 3] as const) {
        add(`b_${type}_neutral_lv${lv}`, `buildings/${type}_neutral_lv${lv}`);
      }
      if (bossAssetKey) {
        add(`b_${type}_${bossAssetKey}`, `buildings/${type}_${bossAssetKey}`);
      }
    }

    for (const type of ['tower', 'spire'] as const) {
      if (!presentTypes.has(type)) continue;
      for (const lv of [1, 2, 3] as const) {
        add(`b_${type}_base_lv${lv}`, `buildings/${type}_base_lv${lv}`);
      }
      if (bossAssetKey) {
        add(`b_${type}_${bossAssetKey}`, `buildings/${type}_${bossAssetKey}`);
      }
    }

    if (presentTypes.has('altar')) {
      add('b_altar_base', 'buildings/altar_base');
      for (const node of engine.nodes) {
        if (node.type === 'altar' && node.altarBuff) {
          add(`b_altar_${node.altarBuff}`, `buildings/altar_${node.altarBuff}`);
        }
      }
    }

    if (bossAssetKey) {
      add(`b_${bossAssetKey}`, `buildings/${bossAssetKey}`);
    }

    const addUnitPack = (faction: UnitFactionKey) => {
      for (let frame = 0; frame < 3; frame++) {
        add(`u_${faction}_${frame}`, `units/${faction}_${frame}`);
      }
    };

    addUnitPack(engine.playerFaction);
    for (const enemy of engine.map.enemies) {
      if (engine.bossId && enemy.team === 'enemy1' && bossAssetKey) {
        for (let frame = 0; frame < 3; frame++) {
          add(`u_${bossAssetKey}_${frame}`, `units/${bossAssetKey}_${frame}`);
        }
        // Matches getUnitSpriteFactionForTeam fallback when a boss sprite is unavailable.
        addUnitPack(engine.playerFaction === 'orc' ? 'human' : 'orc');
      } else {
        const faction = engine.getTeamFaction(enemy.team);
        if (faction) addUnitPack(faction);
      }
    }

    const battleCanvasIcons: ReadonlyArray<[string, string]> = [
      ['ui_icon_shield', 'ui/icon_shield'],
      ['ui_icon_unlock', 'ui/icon_unlock'],
      ['ui_icon_close', 'ui/icon_close'],
      ['ui_icon_arcane', 'ui/icon_arcane'],
      ['ui_icon_banner', 'ui/icon_banner'],
      ['ui_icon_trophy', 'ui/icon_trophy'],
      ['ui_icon_skull', 'ui/icon_skull'],
      ['ui_icon_flame', 'ui/icon_flame'],
      ['ui_crown_hard', 'ui/crown_hard'],
      ['ui_node_battle', 'ui/node_battle'],
      ['b_altar_attack', 'buildings/altar_attack'],
      ['b_altar_speed', 'buildings/altar_speed'],
      ['b_altar_production', 'buildings/altar_production'],
      ['b_boss_frost', 'buildings/boss_frost'],
      ['b_boss_void', 'buildings/boss_void'],
      ['b_boss_obsidian', 'buildings/boss_obsidian'],
      ['af_shadow_mage', 'affixes/shadow_mage'],
      ['v_ice_cluster', 'vfx/ice_cluster'],
      ['v_void_rift_gate', 'vfx/void_rift_gate'],
      ['v_meteor_rock', 'vfx/meteor_rock'],
      ['v_blast_cloud', 'vfx/blast_cloud'],
      ['r_siege_ram', 'relics/siege_ram'],
      ['r_chronicle_grimoire', 'relics/chronicle_grimoire'],
    ];
    for (const [key, iconPath] of battleCanvasIcons) {
      add(key, iconPath);
    }
    for (const spellId of ALL_SPELL_IDS) {
      add(`sp_${spellId}`, `spells/${spellId}`);
    }

    await Promise.all([...requests].map(([key, url]) => this.loadOne(key, url)));
    this.ready = true;
    this.version += 1;
  }

  public getByPath(urlOrPathWithoutExt: string): HTMLImageElement | null {
    const norm = normalizeSpritePath(urlOrPathWithoutExt);
    if (!norm) return null;
    return this.pathImages.get(norm) ?? null;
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

  public getScenery(kind: SceneryKind, theme: TerrainTheme): HTMLImageElement | null {
    if (THEMED_SCENERY.has(kind) || (BOSS_SCENERY.has(kind) && isBossTerrainTheme(theme))) {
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
