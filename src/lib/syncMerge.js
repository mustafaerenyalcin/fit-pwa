/**
 * Eşitlemenin saf kısmı: yerel depo ile fit_data satırlarını karşılaştırır.
 * Aynı kayıt iki yerde de varsa son değişen kazanır; silinen kayıt geri gelmez.
 */
const time = (iso) => Date.parse(iso) || 0;
const DELETED = 'del:';

export function storeToRows(store) {
  return [
    ...store.records.map((r) => ({ id: r.id, data: { kind: 'record', value: r }, updated_at: r.modified || r.created })),
    ...store.deleted.map((d) => ({ id: DELETED + d.id, data: { kind: 'deletion', value: d }, updated_at: d.modified })),
    ...Object.entries(store.settings).map(([key, v]) => ({
      id: 'setting:' + key,
      data: { kind: 'setting', key, value: v.value },
      updated_at: v.modified
    }))
  ];
}

function newestById(localRows, remoteRows) {
  const rows = new Map(localRows.map((row) => [row.id, row]));
  for (const remote of remoteRows) {
    const local = rows.get(remote.id);
    if (!local || time(remote.updated_at) > time(local.updated_at)) rows.set(remote.id, remote);
  }
  return rows;
}

/** Buluta yazılacak ve buluttan silinecek satırlar */
export function planUpload(store, remoteRows) {
  const remote = new Map(remoteRows.map((row) => [row.id, row]));
  const rows = newestById(storeToRows(store), remoteRows);
  const isDeleted = (id) => rows.has(DELETED + id);
  const isNewer = (row) => !remote.has(row.id) || time(row.updated_at) > time(remote.get(row.id).updated_at);
  return {
    upload: [...rows.values()].filter((row) => isNewer(row) && !isDeleted(row.id)),
    remove: remoteRows.filter((row) => isDeleted(row.id)).map((row) => row.id)
  };
}

/** Yerel depo ile bulut satırlarının birleşmiş hali */
export function mergeStore(store, remoteRows) {
  const merged = { settings: {}, records: [], deleted: [] };
  for (const { data, updated_at } of newestById(storeToRows(store), remoteRows).values()) {
    if (data?.kind === 'record') merged.records.push(data.value);
    else if (data?.kind === 'deletion') merged.deleted.push(data.value);
    else if (data?.kind === 'setting') merged.settings[data.key] = { value: data.value, modified: updated_at };
  }
  const gone = new Set(merged.deleted.map((d) => d.id));
  merged.records = merged.records.filter((r) => !gone.has(r.id));
  return merged;
}
