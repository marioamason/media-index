/* Local replacements for the hosted runtime this page was first built on.
   - store: a small document store with a Firestore-shaped API. It starts from data/snapshot.json
     (my saved state at build time) and keeps a visitor's changes in memory only, so nothing a
     visitor clicks is ever written back to the published data.
   - downloads: saves a file with a normal browser download.
   Anything else the page asks for resolves to null, and the page already handles that. */
window.localCaps = (() => {
  const SNAPSHOT_URL = 'data/snapshot.json';

  /** @type {Map<string, Map<string, object>>} collection name -> (doc id -> data) */
  const collections = new Map();
  /** @type {Map<string, Set<Function>>} listener key -> callbacks */
  const listeners = new Map();

  const clone = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
  const collectionOf = (name) => {
    if (!collections.has(name)) collections.set(name, new Map());
    return collections.get(name);
  };

  const docSnapshot = (name, id) => {
    const data = collectionOf(name).get(id);
    return { id, exists: data !== undefined, data: () => clone(data) };
  };
  const collectionSnapshot = (name) => ({
    docs: [...collectionOf(name).keys()].map((id) => docSnapshot(name, id)),
  });

  const subscribe = (key, callback, read) => {
    if (!listeners.has(key)) listeners.set(key, new Set());
    listeners.get(key).add(callback);
    queueMicrotask(() => callback(read()));
    return () => listeners.get(key).delete(callback);
  };
  const notify = (name, id) => {
    (listeners.get(`c:${name}`) || []).forEach((callback) => callback(collectionSnapshot(name)));
    (listeners.get(`d:${name}/${id}`) || []).forEach((callback) => callback(docSnapshot(name, id)));
  };

  const docRef = (name, id) => ({
    id,
    get: async () => docSnapshot(name, id),
    set: async (data) => { collectionOf(name).set(id, clone(data)); notify(name, id); },
    update: async (patch) => {
      const current = collectionOf(name).get(id);
      if (current === undefined) throw new Error(`No document at ${name}/${id}`);
      collectionOf(name).set(id, { ...current, ...clone(patch) });
      notify(name, id);
    },
    delete: async () => { collectionOf(name).delete(id); notify(name, id); },
    onSnapshot: (callback) => subscribe(`d:${name}/${id}`, callback, () => docSnapshot(name, id)),
  });

  const splitPath = (path) => {
    const [name, ...rest] = String(path).split('/');
    return [name, rest.join('/')];
  };

  const store = {
    collection: (name) => ({
      doc: (id) => docRef(name, String(id)),
      onSnapshot: (callback) => subscribe(`c:${name}`, callback, () => collectionSnapshot(name)),
    }),
    doc: (path) => docRef(...splitPath(path)),
  };

  const downloads = {
    async save({ filename, data }) {
      const blob = data instanceof Blob ? data : new Blob([data], { type: 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      const link = Object.assign(document.createElement('a'), { href: url, download: filename });
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    },
  };

  const loaded = fetch(SNAPSHOT_URL)
    .then((response) => (response.ok ? response.json() : {}))
    .catch(() => ({}))
    .then((snapshot) => {
      for (const [name, docs] of Object.entries(snapshot.collections || {})) {
        const target = collectionOf(name);
        for (const [id, data] of Object.entries(docs)) target.set(id, data);
      }
    });

  const providers = { db: store, downloads };
  return { use: (name) => loaded.then(() => providers[name] || null) };
})();
