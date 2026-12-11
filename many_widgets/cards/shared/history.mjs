export function parseHistory(groups, metrics, start, end) {
  if (!Array.isArray(groups) || groups.some((group) => !Array.isArray(group))) {
    throw new Error("Invalid Home Assistant history response.");
  }
  const ids = [...new Set(metrics.map(([, id]) => id))];
  const byId = Object.fromEntries(ids.map((id) => [id, []]));
  for (const group of groups) {
    for (const item of group) {
      if (!item || !Object.hasOwn(byId, item.entity_id)) continue;
      const time = Date.parse(item.last_updated || item.last_changed);
      if (!Number.isFinite(time)) throw new Error(`Invalid history timestamp for ${item.entity_id}.`);
      byId[item.entity_id].push({ time, state: item });
    }
  }
  for (const id of ids) {
    const points = byId[id].sort((a, b) => a.time - b.time);
    const initial = points.filter((point) => point.time <= start).at(-1);
    const visible = points.filter((point) => point.time > start && point.time <= end);
    if (initial) visible.unshift({ ...initial, time: start });
    if (visible.length) visible.push({ ...visible[visible.length - 1], time: end });
    byId[id] = visible;
  }
  return Object.fromEntries(metrics.map(([key, id, read]) => [key,
    byId[id].map(({ time, state }) => ({ time, value: read(state) })),
  ]));
}

export function chartPath(points, start, end, verticalPosition, width = 200) {
  let path = "", open = false;
  for (const point of points) {
    if (point.value === null) { open = false; continue; }
    const x = (point.time - start) / Math.max(1, end - start) * width;
    const y = verticalPosition(point.value);
    path += `${open ? "L" : "M"}${x.toFixed(2)},${y.toFixed(2)}`;
    open = true;
  }
  return path;
}

export function chartExtremes(points) {
  let min = Infinity, max = -Infinity;
  for (const {value} of points) {
    if (!Number.isFinite(value)) continue;
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  return Number.isFinite(min) ? {min,max} : null;
}
