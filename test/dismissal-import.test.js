import test from "node:test";
import assert from "node:assert/strict";
import {
  extractDatesFromText,
  parseDismissalMessages,
  formatDismissalNote,
  matchAttendanceNames,
} from "../attendance-import.js";
import { fieldState, makeIntent } from "../sync-engine.js";

const sampleRoster = [
  { team: "A", id: "A_3信_1_陳大文", class: "三信", number: "1", name: "陳大文" },
  { team: "C", id: "C_4望_12_林小明", class: "四望", number: "12", name: "林小明" },
  { team: "B", id: "B_5愛_7_張小美", class: "五愛", number: "7", name: "張小美" },
  { team: "A", id: "A_2信_9_黃小華", class: "二信", number: "9", name: "黃小華" },
  // Duplicate names across classes/teams
  { team: "A", id: "A_1信_3_陳小明", class: "一信", number: "3", name: "陳小明" },
  { team: "B", id: "B_3望_8_陳小明", class: "三望", number: "8", name: "陳小明" },
];

test("extracts relative, explicit, HK slash, and multi-weekday dates", () => {
  // 2026-12-08 is a Tuesday (ISO dow = 2)
  const today = "2026-12-08";

  assert.deepEqual(extractDatesFromText("今日家長接", today).dates, ["2026-12-08"]);
  assert.deepEqual(extractDatesFromText("聽日有課託", today).dates, ["2026-12-09"]);
  assert.deepEqual(extractDatesFromText("後日早退", today).dates, ["2026-12-10"]);
  assert.deepEqual(extractDatesFromText("星期三、星期四留校課託", today).dates, ["2026-12-09", "2026-12-10"]);
  assert.deepEqual(extractDatesFromText("12月10、11日唔跟隊", today).dates, ["2026-12-10", "2026-12-11"]);
  assert.deepEqual(extractDatesFromText("14/12改跟B隊", today).dates, ["2026-12-14"]);
  assert.deepEqual(extractDatesFromText("下星期一請假", today).dates, ["2026-12-14"]);
});

test("parses messy WhatsApp & eClass messages across teams, actions, and dates", () => {
  const input = `
[10:15, 8/12/2026] 陳老師: 3信陳大文今日家長接，唔跟隊
[10:28, 8/12/2026] 4望(12)林小明家長: 老師你好，小明今日唔舒服要12:30早退，唔該晒
[11:05, 8/12/2026] 李老師: 5愛張小美聽日有課託唔跟B隊；2信黃小華今日活動取消，照跟隊
[11:20, 8/12/2026] 王老師: 3信陳大文星期三、星期四臨時改跟B隊
[11:30, 8/12/2026] 校務處: 1信新同學今日臨時跟C隊
[11:31, 8/12/2026] 黃老師: 收到，唔該晒！
  `;

  const parsed = parseDismissalMessages(input, sampleRoster, {
    today: "2026-12-08",
    defaultDates: ["2026-12-08"],
    defaultAction: "auto",
  });

  assert.equal(parsed.unmatched.length, 0);
  // 1: 陳大文 today parent_pickup
  // 2: 林小明 today early_leave 12:30
  // 3: 張小美 tomorrow activity (課託) — NOT transfer B despite "唔跟B隊"
  // 4: 黃小華 today cancel_activity
  // 5 & 6: 陳大文 Wed & Thu transfer:B
  // 7: 新同學 today temp_join:C
  assert.equal(parsed.records.length, 7);

  const r0 = parsed.records[0];
  assert.equal(r0.name, "陳大文");
  assert.equal(r0.team, "A");
  assert.equal(r0.date, "2026-12-08");
  assert.equal(r0.action, "skip:parent_pickup");

  const r1 = parsed.records[1];
  assert.equal(r1.name, "林小明");
  assert.equal(r1.team, "C");
  assert.equal(r1.action, "skip:early_leave");
  assert.match(r1.note, /12:30/);

  const r2 = parsed.records[2];
  assert.equal(r2.name, "張小美");
  assert.equal(r2.team, "B");
  assert.equal(r2.date, "2026-12-09");
  assert.equal(r2.action, "skip:activity");
  assert.match(r2.note, /課託/);

  const r3 = parsed.records[3];
  assert.equal(r3.name, "黃小華");
  assert.equal(r3.team, "A");
  assert.equal(r3.action, "cancel_activity");

  const r4 = parsed.records[4];
  const r5 = parsed.records[5];
  assert.equal(r4.name, "陳大文");
  assert.equal(r4.date, "2026-12-09");
  assert.equal(r4.action, "transfer:B");
  assert.equal(r5.date, "2026-12-10");
  assert.equal(r5.action, "transfer:B");

  const r6 = parsed.records[6];
  assert.equal(r6.name, "新同學");
  assert.equal(r6.class, "一信");
  assert.equal(r6.team, "C");
  assert.equal(r6.action, "temp_join:C");
  assert.equal(r6.isNewTemp, true);
});

test("handles shared headers, per-student parenthetical overrides, and duplicate name disambiguation", () => {
  const input = `
今日以下同學家長接：陳大文、林小明(早退)、張小美
3望陳小明今日病假
陳小明今日校車
  `;

  const parsed = parseDismissalMessages(input, sampleRoster, {
    today: "2026-12-08",
    defaultDates: ["2026-12-08"],
    defaultAction: "auto",
  });

  assert.equal(parsed.records.length, 5);
  assert.equal(parsed.records[0].action, "skip:parent_pickup");
  assert.equal(parsed.records[1].action, "skip:early_leave");
  assert.equal(parsed.records[2].action, "skip:parent_pickup");

  // 3望陳小明 disambiguated automatically to B team
  assert.equal(parsed.records[3].name, "陳小明");
  assert.equal(parsed.records[3].team, "B");
  assert.equal(parsed.records[3].ambiguous, false);
  assert.equal(parsed.records[3].action, "skip:absent");

  // Bare 陳小明 flagged as ambiguous with inline candidates instead of being dropped
  assert.equal(parsed.records[4].name, "陳小明");
  assert.equal(parsed.records[4].ambiguous, true);
  assert.equal(parsed.records[4].candidates.length, 2);
  assert.equal(parsed.records[4].action, "skip:school_bus");
});

test("matches student by class + number when parent omits full name", () => {
  const parsed = parseDismissalMessages("4望12號今日媽媽接", sampleRoster, {
    today: "2026-12-08",
    defaultDates: ["2026-12-08"],
  });
  assert.equal(parsed.records.length, 1);
  assert.equal(parsed.records[0].name, "林小明");
  assert.equal(parsed.records[0].matchMethod, "class_number");
  assert.equal(parsed.records[0].action, "skip:parent_pickup");
});

test("sync-engine tracks activity and temp field groups cleanly", () => {
  const state = fieldState({ activityException: true, temporaryMember: true, temporaryFromTeam: "A" }, ["activity", "temp"]);
  assert.equal(state.activity.activityException, true);
  assert.equal(state.temp.temporaryMember, true);
  assert.equal(state.temp.temporaryRemoved, false);
  assert.equal(state.temp.temporaryFromTeam, "A");

  const intent = makeIntent({
    team: "B",
    date: "2026-12-10",
    student: { id: "A_3信_1_陳大文", name: "陳大文", class: "三信", number: "1" },
    patch: { temporaryMember: true, temporaryRemoved: false, temporaryFromTeam: "A", status: "absent", time: null },
    groups: ["temp", "status"],
    record: {},
    actor: { id: "dev1", label: "裝置 dev1" },
  });
  assert.equal(intent.target, "B/2026-12-10/A_3信_1_陳大文");
  assert.equal(intent.expected.temp.temporaryMember, false);
  assert.match(formatDismissalNote("temp_join:B", { fromTeam: "A", targetTeam: "B" }), /由A隊臨時轉入/);
});

test("matchAttendanceNames matches both plain name lists and paragraph text", () => {
  const plain = matchAttendanceNames("陳大文\n林小明", sampleRoster, "absent");
  assert.equal(plain.records.length, 2);
  assert.equal(plain.unmatched.length, 0);

  const paragraph = matchAttendanceNames("今日缺席名單：3信陳大文、4望林小明及3望陳小明，請老師留意。", sampleRoster, "absent");
  assert.equal(paragraph.records.length, 3);
  assert.deepEqual(paragraph.records.map(r => r.name), ["陳大文", "林小明", "陳小明"]);
  assert.equal(paragraph.records[2].team, "B");
});
