import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { schema, SCHEMA_VERSION, upgrades } from "./schema";

export type Row = Record<string, SQLInputValue>;

export class Db {
  readonly raw: DatabaseSync;

  constructor(readonly path: string) {
    this.raw = new DatabaseSync(path);
    this.raw.exec("PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
    if (this.version() === 0) {
      this.transaction(() => {
        // Checked again inside the lock: the dashboard and a sync can both be first.
        if (this.version() === 0) this.raw.exec(`${schema} PRAGMA user_version = ${SCHEMA_VERSION};`);
      });
    }
    if (this.version() < SCHEMA_VERSION)
      this.transaction(() => {
        for (let v = this.version(); v < SCHEMA_VERSION; v++) this.raw.exec(`${upgrades[v]} PRAGMA user_version = ${v + 1};`);
      });
    if (this.version() > SCHEMA_VERSION) throw new Error("This database was made by a newer version of Dayline.");
  }

  version() {
    return this.get<{ user_version: number }>("PRAGMA user_version")!.user_version;
  }
  all<T>(sql: string, ...params: SQLInputValue[]) {
    return this.raw.prepare(sql).all(...params).map((row) => ({ ...row })) as T[];
  }
  get<T>(sql: string, ...params: SQLInputValue[]) {
    const row = this.raw.prepare(sql).get(...params);
    return row && ({ ...row } as T);
  }
  run(sql: string, ...params: SQLInputValue[]) {
    return this.raw.prepare(sql).run(...params);
  }

  /**
   * Insert or update by primary key. With `keep`, an incoming null never
   * overwrites a value already stored: a late or partial upload cannot erase data.
   */
  upsert(table: string, keys: string[], row: Row, { keep = false } = {}) {
    const cols = Object.keys(row);
    const set = cols
      .filter((c) => !keys.includes(c))
      .map((c) => (keep ? `${c} = coalesce(excluded.${c}, ${table}.${c})` : `${c} = excluded.${c}`));
    this.run(
      `INSERT INTO ${table} (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})
       ON CONFLICT (${keys.join(", ")}) DO ${set.length ? `UPDATE SET ${set.join(", ")}` : "NOTHING"}`,
      ...Object.values(row),
    );
  }

  transaction<T>(work: () => T): T {
    this.raw.exec("BEGIN IMMEDIATE");
    try {
      const result = work();
      this.raw.exec("COMMIT");
      return result;
    } catch (error) {
      this.raw.exec("ROLLBACK");
      throw error;
    }
  }
  close() {
    this.raw.close();
  }
}
