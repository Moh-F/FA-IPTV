// A small Cloudflare D1 stand-in on node:sqlite (Node 22+) with the real schema, for the tests.
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";

export function memD1() {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("../schema.sql", import.meta.url), "utf8"));
  const stmt = (sql, args = []) => ({
    sql, args,
    bind: (...a) => stmt(sql, a),
    // D1 numbers ?1 ?2 …; node:sqlite takes the same positional values
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => { const r = db.prepare(sql).run(...args); return { meta: { changes: Number(r.changes) } }; },
  });
  return {
    prepare: (sql) => stmt(sql),
    // like D1: a SELECT in a batch answers its rows
    batch: async (list) => {
      const out = [];
      for (const s of list) out.push(/^\s*(SELECT|WITH)\b/i.test(s.sql) ? { results: db.prepare(s.sql).all(...s.args), meta: {} } : await s.run());
      return out;
    },
    raw: db,
  };
}
