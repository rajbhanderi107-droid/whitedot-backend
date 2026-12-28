import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { hasOtherMatch } from "../src/services/registerRecheck.js";

const data = JSON.parse(readFileSync("prisma/data/route-book.json", "utf8"));
const checked = data.stops.filter((r: any) => r.recheck);
test("each rechecked company has one register identity and is no longer retired", () => {
  assert.ok(checked.length >= 2);
  for (const r of checked) {
    assert.equal(data.stops.filter((s: any) => s.id === r.id).length, 1);
    assert.equal(data.retired.some((s: any) => s.id === r.id), false);
    assert.equal(hasOtherMatch(r.id, r.recheck, data.stops), false);
  }
});
test("aliases, website, phone and plant identify alternate records", () => {
  const a = checked.find((r: any) => r.id.startsWith("N3-"));
  // The Tata entry left the register in the 28/12/2026 milky-white cleanup;
  // its recheck record is kept here so the alias matching stays covered.
  const t = { id: "N4-tata-autocomp-systems-ltd-interiors-plastics-div", recheck: { keys: ["tataautocomp", "tataautokomp", "tataipd", "tacoipd", "tacointerior", "tataautoplastic", "autocompsystems"], siteKey: "tataautocompcomipd" } };
  for (const row of [{ name: "Acura Multi-Plast" }, { tel: "+91 81404 30440" },
    { addr: "Shed No. 5, Sanket Industrial Estate" }, { link: a.link }]) {
    assert.ok(hasOtherMatch(a.id, a.recheck, [{ id: "field", name: "", ...row }]));
  }
  for (const name of ["TACO IPD", "Tata Auto Comp Systems Ltd", "Tata IPD Sanand"]) {
    assert.ok(hasOtherMatch(t.id, t.recheck, [{ id: "manual", name }]));
  }
});
