import { NodeType, SceneryKind, TeamId, TerrainTheme } from './types';

export type UnitFactionKey = 'human' | 'elf' | 'orc' | 'undead';

const THEMED_SCENERY: ReadonlySet<SceneryKind> = new Set([
  'tree_oak',
  'tree_cluster',
  'pine',
  'bush',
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

    for (const t of teams) {
      tasks.push(this.loadOne(`b_camp_${t}`, `/sprites/buildings/camp_${t}.png`));
      tasks.push(this.loadOne(`b_fortress_${t}`, `/sprites/buildings/fortress_${t}.png`));
    }
    tasks.push(this.loadOne('b_tower_base', '/sprites/buildings/tower_base.png'));
    tasks.push(this.loadOne('b_spire_base', '/sprites/buildings/spire_base.png'));
    tasks.push(this.loadOne('b_altar_base', '/sprites/buildings/altar_base.png'));
    tasks.push(this.loadOne('b_boss_obsidian', '/sprites/buildings/boss_obsidian.png'));

    const factions: UnitFactionKey[] = ['human', 'elf', 'orc', 'undead'];
    for (const fac of factions) {
      for (let i = 0; i < 3; i++) {
        tasks.push(this.loadOne(`u_${fac}_${i}`, `/sprites/units/${fac}_${i}.png`));
      }
    }

    // Seamless hand-drawn grass terrain tiles for all themes
    const themes: TerrainTheme[] = ['meadow', 'autumn', 'highland'];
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
      }
    }

    await Promise.all(tasks);
    this.ready = true;
    this.version += 1;
  }

  public getBuilding(type: NodeType, team: TeamId): HTMLImageElement | null {
    if (type === 'camp' || type === 'fortress') {
      return this.images.get(`b_${type}_${team}`) ?? this.images.get(`b_${type}_player`) ?? null;
    }
    return this.images.get(`b_${type}_base`) ?? null;
  }

  public getBossObsidian(): HTMLImageElement | null {
    return this.images.get('b_boss_obsidian') ?? null;
  }

  public getUnit(team: Exclude<TeamId, 'neutral'>, frame: 0 | 1 | 2): HTMLImageElement | null {
    const fac: UnitFactionKey = team === 'player' ? 'human' : team === 'enemy1' ? 'orc' : 'undead';
    return this.images.get(`u_${fac}_${frame}`) ?? null;
  }

  public getTerrain(theme: TerrainTheme): HTMLImageElement | null {
    return this.images.get(`t_grass_${theme}`) ?? this.images.get('t_grass_meadow') ?? null;
  }

  public getScenery(kind: SceneryKind, theme: TerrainTheme): HTMLImageElement | null {
    if (THEMED_SCENERY.has(kind)) {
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
