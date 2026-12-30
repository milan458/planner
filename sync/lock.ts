import { DatabaseSync } from "node:sqlite";
import { inHome } from "@/lib/db/paths";

/**
 * Only one sync at a time. The lock is held on a small file by the operating
 * system, which lets go of it even if this program is killed.
 */
export async function lock(waitMs = 0): Promise<(() => void) | null> {
  const db = new DatabaseSync(inHome("sync.lock"));
  const until = Date.now() + waitMs;
  for (;;) {
    try {
      db.exec("BEGIN EXCLUSIVE");
      return () => db.close();
    } catch {
      if (Date.now() >= until) {
        db.close();
        return null;
      }
      await new Promise((done) => setTimeout(done, 250));
    }
  }
}
