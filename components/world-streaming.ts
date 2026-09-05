export type WorldChunkCoordinate = {
  cx: number;
  cz: number;
};

export type WorldChunkFocus = WorldChunkCoordinate & {
  buildRadius: number;
  priority?: number;
  retainRadius: number;
};

export type WorldChunkStreamPlan = {
  desiredKeys: Set<string>;
  retainedKeys: Set<string>;
  toBuild: WorldChunkCoordinate[];
  toUnload: string[];
};

export function worldChunkKey(cx: number, cz: number) {
  return `${cx},${cz}`;
}

export function worldToChunkCoordinate(value: number, chunkSize: number) {
  return Math.round(value / chunkSize);
}

function boundedRadius(value: number) {
  return Math.max(0, Math.floor(value));
}

function addFocusArea(
  target: Set<string>,
  focus: WorldChunkFocus,
  radius: number,
  mapRadius: number,
) {
  for (let cz = focus.cz - radius; cz <= focus.cz + radius; cz += 1) {
    if (cz < -mapRadius || cz > mapRadius) continue;
    for (let cx = focus.cx - radius; cx <= focus.cx + radius; cx += 1) {
      if (cx < -mapRadius || cx > mapRadius) continue;
      target.add(worldChunkKey(cx, cz));
    }
  }
}

function parseChunkKey(key: string): WorldChunkCoordinate {
  const [cx, cz] = key.split(',').map(Number);
  return { cx, cz };
}

/**
 * Produces a deterministic, bounded streaming plan for the finite continent.
 * Build and retain radii use square rings so diagonal camera views cannot expose
 * triangular gaps between neighboring terrain chunks.
 */
export function planWorldChunkStream({
  focuses,
  loadedKeys,
  mapRadius,
}: {
  focuses: readonly WorldChunkFocus[];
  loadedKeys: Iterable<string>;
  mapRadius: number;
}): WorldChunkStreamPlan {
  const safeMapRadius = boundedRadius(mapRadius);
  const desiredKeys = new Set<string>();
  const retainedKeys = new Set<string>();

  for (const focus of focuses) {
    const buildRadius = boundedRadius(focus.buildRadius);
    const retainRadius = Math.max(
      buildRadius,
      boundedRadius(focus.retainRadius),
    );
    addFocusArea(desiredKeys, focus, buildRadius, safeMapRadius);
    addFocusArea(retainedKeys, focus, retainRadius, safeMapRadius);
  }

  const loaded = new Set(loadedKeys);
  const score = ({ cx, cz }: WorldChunkCoordinate) => {
    let best = Number.POSITIVE_INFINITY;
    for (const focus of focuses) {
      const distance = Math.max(
        Math.abs(cx - focus.cx),
        Math.abs(cz - focus.cz),
      );
      best = Math.min(best, distance + (focus.priority ?? 0));
    }
    return best;
  };
  const toBuild = [...desiredKeys]
    .filter((key) => !loaded.has(key))
    .map(parseChunkKey)
    .sort((first, second) => {
      const scoreDifference = score(first) - score(second);
      if (scoreDifference !== 0) return scoreDifference;
      if (first.cz !== second.cz) return first.cz - second.cz;
      return first.cx - second.cx;
    });
  const toUnload = [...loaded]
    .filter((key) => !retainedKeys.has(key))
    .sort((first, second) => first.localeCompare(second));

  return { desiredKeys, retainedKeys, toBuild, toUnload };
}
