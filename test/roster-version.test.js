import { test } from "node:test";
import { strict as assert } from "node:assert";
import { rosterCollection } from "../roster-version.js";

test("current and October 16 onwards use the updated roster for each team", () => {
  for (const team of ["A", "B", "C"]) {
    assert.equal(rosterCollection(team), `students_${team}_20261016`);
    assert.equal(rosterCollection(team, "2026-10-16"), `students_${team}_20261016`);
    assert.equal(rosterCollection(team, "2026-10-17"), `students_${team}_20261016`);
    assert.equal(rosterCollection(team, "2026-10-15"), `students_${team}_20260924`);
  }
});

test("September dates keep their original roster versions", () => {
  assert.equal(rosterCollection("B", "2026-09-23"), "students_B_20260923");
  assert.equal(rosterCollection("C", "2026-09-24"), "students_C_20260924");
  assert.equal(rosterCollection("C", "2026-09-25"), "students_C_20260924");
});

test("older dates keep their original roster versions", () => {
  assert.equal(rosterCollection("B", "2026-09-22"), "students_B_20260910");
  assert.equal(rosterCollection("B", "2026-09-09"), "students_B_20260909");
  assert.equal(rosterCollection("B", "2026-09-08"), "students_B");
});

test("invalid team and date cannot select a collection", () => {
  assert.throws(() => rosterCollection("D"));
  assert.throws(() => rosterCollection("A", "23/09/2026"));
});
