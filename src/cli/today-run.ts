/* Look at, clear, or bring back Today's run (the starred companies).
 *
 *   node dist/cli/today-run.js list
 *   node dist/cli/today-run.js clear [--apply]
 *   node dist/cli/today-run.js restore <id,id,...> [--apply]
 *
 * Same effect as "Start fresh" in Plan a route. Only the star and the saved
 * order change: visits, results, notes, follow-ups and orders are untouched.
 * `clear` prints the ids it clears, so `restore` can bring the run back.
 */

import { prisma } from "../config/prisma.js";
import { applyMark } from "../controllers/routeBook.controller.js";

const starredNow = () => prisma.routeBookMark.findMany({
  where: { starred: true },
  select: { stopId: true, stop: { select: { name: true, deletedAt: true } }, updatedBy: { select: { name: true } } },
  orderBy: { updatedAt: "asc" },
});

async function setStars(ids: string[], starred: boolean) {
  const actor = await prisma.user.findFirst({
    where: { role: "SUPER_ADMIN" }, orderBy: { createdAt: "asc" }, select: { id: true, name: true },
  });
  if (!actor) throw new Error("No SUPER_ADMIN to attribute the change to");
  const day = new Date().toISOString().slice(0, 10);
  await prisma.$transaction(async (tx) => {
    // The portal's own path: journal line, and the pipeline priority that
    // depends on the star. It refuses a deleted company, so those lose only
    // the star.
    const live = new Set((await tx.routeBookStop.findMany({ where: { id: { in: ids }, deletedAt: null }, select: { id: true } })).map((s) => s.id));
    for (const id of ids) if (live.has(id)) await applyMark(tx, id, { starred }, day, actor.id);
    const gone = ids.filter((id) => !live.has(id));
    if (gone.length && !starred) await tx.routeBookMark.updateMany({ where: { stopId: { in: gone } }, data: { starred: false, updatedById: actor.id } });
    if (starred) return;
    for (const p of await tx.routeBookPref.findMany()) {
      const data = p.data as Record<string, unknown>;
      if (data?.order) await tx.routeBookPref.update({ where: { userId: p.userId }, data: { data: { ...data, order: "" } as object } });
    }
  }, { timeout: 60_000 });
  return actor.name;
}

async function main() {
  const args = process.argv.slice(2), apply = args.includes("--apply");
  const [cmd = "list", idList = ""] = args.filter((a) => !a.startsWith("--"));

  if (cmd === "restore") {
    const want = idList.split(",").filter(Boolean);
    const known = (await prisma.routeBookMark.findMany({ where: { stopId: { in: want }, stop: { deletedAt: null } }, select: { stopId: true } })).map((m) => m.stopId);
    if (!known.length) throw new Error("Give the ids that `clear` printed, separated by commas");
    console.log(`${known.length} of ${want.length} companies found.`);
    if (!apply) { console.log("DRY RUN: nothing was written. Pass --apply to star them again."); return; }
    console.log(`Done. ${known.length} back in the run, attributed to ${await setStars(known, true)}.`);
    return;
  }
  if (cmd !== "list" && cmd !== "clear") throw new Error(`Unknown command "${cmd}". Use: list | clear [--apply] | restore <ids> [--apply]`);

  const rows = await starredNow();
  console.log(`${rows.length} companies in Today's run.`);
  if (!rows.length) return;
  const by = new Map<string, number>();
  for (const r of rows) { const n = r.updatedBy?.name ?? "unknown"; by.set(n, (by.get(n) ?? 0) + 1); }
  console.log(`Last changed by: ${[...by].map(([n, c]) => `${n} ${c}`).join(", ")}`);
  console.log(`ids: ${rows.map((r) => r.stopId).join(",")}`);
  if (cmd === "list") return;
  if (!apply) { console.log("DRY RUN: nothing was written. Pass --apply to clear the run."); return; }
  const who = await setStars(rows.map((r) => r.stopId), false);
  console.log(`Done. Run cleared, attributed to ${who}. ${(await starredNow()).length} left.`);
}

main()
  .catch((e) => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
