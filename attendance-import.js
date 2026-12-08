function clean(value) {
  return String(value ?? "").trim();
}

function normalizeText(value) {
  return clean(value).normalize("NFKC").replace(/\s+/g, "").toLowerCase();
}

function normalizeNumber(value) {
  const normalized = normalizeText(value);
  return normalized.replace(/^0+(?=\d)/, "");
}

const GRADE_TO_DIGIT = { "一": "1", "二": "2", "三": "3", "四": "4", "五": "5", "六": "6" };
const DIGIT_TO_GRADE = { "1": "一", "2": "二", "3": "三", "4": "四", "5": "五", "6": "六" };
const WEEKDAY_CHAR_TO_ISO = { "一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "六": 6, "日": 7, "天": 7 };

export function normalizeClassKey(value) {
  const raw = clean(value).normalize("NFKC").replace(/班$/, "").replace(/\s+/g, "");
  if (!raw) return "";
  const first = GRADE_TO_DIGIT[raw[0]] || raw[0];
  return (first + raw.slice(1)).toLowerCase();
}

export function formatSchoolClass(value) {
  const raw = clean(value).normalize("NFKC").replace(/班$/, "").replace(/\s+/g, "");
  if (!raw) return "";
  if (/^[1-6][信望愛智]$/.test(raw)) return `${DIGIT_TO_GRADE[raw[0]]}${raw[1]}`;
  return raw;
}

export function tempStudentId({ class: className = "", number = "", name = "" }) {
  const safe = value => clean(value).normalize("NFKC").replace(/[\s/]+/g, "").replace(/[.#$[\]]/g, "");
  return `TEMP_${safe(formatSchoolClass(className))}_${safe(normalizeNumber(number))}_${safe(name)}`;
}

export const DISMISSAL_ACTIONS = [
  { key: "skip:parent_pickup", label: "不跟：家長接回", shortLabel: "家長接回", category: "skip" },
  { key: "skip:early_leave", label: "不跟：早退", shortLabel: "早退", category: "skip" },
  { key: "skip:absent", label: "不跟：缺席／請假", shortLabel: "缺席", category: "skip" },
  { key: "skip:activity", label: "不跟：課託／活動", shortLabel: "課託／活動", category: "skip" },
  { key: "skip:self_home", label: "不跟：自行回家", shortLabel: "自行回家", category: "skip" },
  { key: "skip:school_bus", label: "不跟：改乘校車", shortLabel: "校車", category: "skip" },
  { key: "skip:other", label: "不跟：其他原因", shortLabel: "不跟隊", category: "skip" },
  { key: "cancel_activity", label: "照常跟隊（取消今日活動）", shortLabel: "取消活動照跟", category: "activity" },
  { key: "transfer:A", label: "臨時轉跟 A 隊", shortLabel: "轉跟A隊", category: "transfer", targetTeam: "A" },
  { key: "transfer:B", label: "臨時轉跟 B 隊", shortLabel: "轉跟B隊", category: "transfer", targetTeam: "B" },
  { key: "transfer:C", label: "臨時轉跟 C 隊", shortLabel: "轉跟C隊", category: "transfer", targetTeam: "C" },
  { key: "temp_join:A", label: "臨時加入 A 隊", shortLabel: "臨時跟A隊", category: "temp_join", targetTeam: "A" },
  { key: "temp_join:B", label: "臨時加入 B 隊", shortLabel: "臨時跟B隊", category: "temp_join", targetTeam: "B" },
  { key: "temp_join:C", label: "臨時加入 C 隊", shortLabel: "臨時跟C隊", category: "temp_join", targetTeam: "C" },
];

const ACTION_META_MAP = new Map(DISMISSAL_ACTIONS.map(item => [item.key, item]));

export function getActionMeta(actionKey) {
  return ACTION_META_MAP.get(actionKey) || ACTION_META_MAP.get("skip:other");
}

export function formatDismissalNote(actionKey, { time = "", detail = "", fromTeam = "", targetTeam = "" } = {}) {
  const details = uniqueDetails([time, detail]);
  const suffix = details.length ? `（${details.join("；")}）` : "";
  if (actionKey === "skip:parent_pickup") return `家長接回${suffix}，不跟歸程隊放學`;
  if (actionKey === "skip:early_leave") return `早退${suffix}，不跟歸程隊放學`;
  if (actionKey === "skip:absent") return `缺席${suffix}，不跟歸程隊放學`;
  if (actionKey === "skip:activity") return `${detail || "課託／課後活動"}，不跟歸程隊放學`;
  if (actionKey === "skip:self_home") return `自行回家${suffix}，不跟歸程隊放學`;
  if (actionKey === "skip:school_bus") return `改乘校車${suffix}，不跟歸程隊放學`;
  if (actionKey === "skip:other") return `${detail ? `${detail}，` : ""}不跟歸程隊放學`;
  if (actionKey === "cancel_activity") return `${detail || "今日活動取消"}，照常跟歸程隊`;
  if (actionKey.startsWith("transfer:")) {
    const dest = targetTeam || actionKey.split(":")[1];
    return `臨時改跟${dest}隊${suffix}，不跟原隊放學`;
  }
  if (actionKey.startsWith("temp_join:")) {
    const dest = targetTeam || actionKey.split(":")[1];
    const fromPrefix = fromTeam ? `由${fromTeam}隊臨時轉入` : `今日臨時跟${dest}隊放學`;
    return `${fromPrefix}${suffix}`;
  }
  return "不跟歸程隊放學";
}

export function parseCsv(text) {
  const lines = String(text || "").replace(/^\uFEFF/, "").split(/\r?\n/);
  const result = [];
  for (const line of lines) {
    const row = [];
    let inQuotes = false;
    let field = "";
    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (inQuotes) {
        if (char === '"' && line[i + 1] === '"') {
          field += '"';
          i++;
        } else if (char === '"') {
          inQuotes = false;
        } else {
          field += char;
        }
      } else if (char === '"') {
        inQuotes = true;
      } else if (char === ",") {
        row.push(field);
        field = "";
      } else {
        field += char;
      }
    }
    row.push(field);
    result.push(row);
  }
  return result;
}

function findColumn(header, aliases) {
  const normalizedAliases = aliases.map(normalizeText);
  return header.findIndex(value => normalizedAliases.includes(normalizeText(value)));
}

function cell(row, index) {
  return index >= 0 && index < row.length ? clean(row[index]) : "";
}

function uniqueDetails(values) {
  const seen = new Set();
  return values.filter(value => {
    const text = clean(value);
    const key = normalizeText(text);
    if (!text || text === "--" || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function combineAttendanceNotes(manualNote, importedNote) {
  const manual = clean(manualNote);
  const imported = clean(importedNote);
  if (!imported || manual.includes(imported)) return manual;
  return manual ? `${manual}；${imported}` : imported;
}

export function activitiesForWeekday(student, weekday) {
  if (!Array.isArray(student?.activities) || !weekday) return [];
  return student.activities
    .map(activity => String(activity || "").trim())
    .filter(activity => activity.startsWith(weekday))
    .map(activity => activity.slice(weekday.length).replace(/^\s*[:：]?\s*/, "").trim())
    .filter(Boolean);
}

function attendanceType(title, status, reason, teacherRemark, officeRemark) {
  const signal = [title, status, reason, teacherRemark, officeRemark].join(" ");
  return /早退|提早離校|早離|家長接走/.test(signal) ? "early_leave" : "absent";
}

function makeNote(type, time, reason, teacherRemark, officeRemark) {
  const details = uniqueDetails([
    type === "early_leave" ? time : "",
    reason,
    teacherRemark,
    officeRemark,
  ]);
  const label = type === "early_leave" ? "早退" : "缺席";
  return `${label}${details.length ? `（${details.join("；")}）` : ""}，不跟歸程隊放學`;
}

export function parseAttendanceCsv(text) {
  const table = parseCsv(text);
  const headerIndex = table.findIndex(row => {
    const columns = row.map(normalizeText);
    return columns.includes("姓名") &&
      (columns.includes("班別") || columns.includes("班級")) &&
      (columns.includes("班號") || columns.includes("學號"));
  });
  if (headerIndex < 0) {
    throw new Error("找不到「姓名、班別、班號」欄位，請使用學校每日缺席名單 CSV。");
  }

  const header = table[headerIndex];
  const indexes = {
    name: findColumn(header, ["姓名", "學生姓名"]),
    className: findColumn(header, ["班別", "班級"]),
    number: findColumn(header, ["班號", "學號"]),
    scanTime: findColumn(header, ["拍咭時間", "拍卡時間", "時間"]),
    status: findColumn(header, ["出席?", "出席", "狀態", "出席狀況"]),
    reason: findColumn(header, ["原因", "缺席原因"]),
    teacherRemark: findColumn(header, ["老師備註", "教師備註"]),
    officeRemark: findColumn(header, ["校務處備註", "學校備註"]),
  };
  const title = table.slice(0, headerIndex).flat().map(clean).filter(Boolean).join(" ");

  const records = table.slice(headerIndex + 1).map(row => {
    const name = cell(row, indexes.name);
    const className = cell(row, indexes.className);
    const number = cell(row, indexes.number);
    if (!name || !className || !number) return null;
    const status = cell(row, indexes.status);
    const reason = cell(row, indexes.reason);
    const teacherRemark = cell(row, indexes.teacherRemark);
    const officeRemark = cell(row, indexes.officeRemark);
    const scanTime = cell(row, indexes.scanTime);
    const type = attendanceType(title, status, reason, teacherRemark, officeRemark);
    const timeMatch = scanTime.match(/\b(?:[01]?\d|2[0-3]):[0-5]\d\b/);
    const time = timeMatch ? timeMatch[0] : "";
    return {
      name,
      class: className,
      number,
      type,
      reason,
      remark: uniqueDetails([teacherRemark, officeRemark]).join("；"),
      time,
      confidence: "high",
      note: makeNote(type, time, reason, teacherRemark, officeRemark),
    };
  }).filter(Boolean);

  if (!records.length) throw new Error("名單內沒有可處理的學生資料。");
  return { title, records };
}

function rosterKey(student) {
  return [normalizeText(student.name), normalizeClassKey(student.class), normalizeNumber(student.number)].join("\u0000");
}

export function matchAttendanceNames(text, roster, type = "absent") {
  if (!["absent", "early_leave"].includes(type)) throw new Error("請選擇缺席或早退。");
  if (String(text || "").length > 20000) throw new Error("姓名清單過長，請分批配對。");
  const stripListMarker = value => value.replace(/^\s*(?:[-*•]\s+|\d+[.)、]\s*)/, "").trim();
  const names = String(text || "").normalize("NFKC").split(/\r?\n/)
    .flatMap(line => stripListMarker(line).split(/[,、;；\t]+/))
    .map(stripListMarker).filter(Boolean);
  if (!names.length) throw new Error("請輸入至少一個學生姓名。");
  const lookup = buildRosterLookup(roster);
  const rosterByName = lookup.byName;
  const records = [], unmatched = [], seenStudentKeys = new Set(), seenTextKeys = new Set();
  let duplicateCount = 0;

  const pushMatched = (candidates, rawText) => {
    const first = candidates[0];
    const sharedStudent = isSharedSameStudent(candidates);
    if (candidates.length !== 1 && !sharedStudent) {
      unmatched.push({ text: rawText, reason: `同名學生，請核對：${candidates.map(s => `${s.team}隊 ${s.class} ${s.number}號`).join("；")}` });
      return;
    }
    candidates.forEach(student => {
      const sk = `${student.team}\u0000${student.id}`;
      if (seenStudentKeys.has(sk)) { duplicateCount++; return; }
      seenStudentKeys.add(sk);
      records.push({
        name: student.name,
        class: student.class || "",
        number: String(student.number || ""),
        team: student.team,
        studentId: student.id,
        type,
        note: makeNote(type, "", "", "", ""),
        matchMethod: sharedStudent ? "same_student_multiple_teams" : "unique_name",
      });
    });
  };

  names.forEach(name => {
    const key = normalizeText(name);
    if (!key) return;
    if (seenTextKeys.has(key)) { duplicateCount++; return; }
    seenTextKeys.add(key);

    // 1. Exact full-name match (original behavior)
    const exactCandidates = rosterByName.get(key) || [];
    if (exactCandidates.length) {
      pushMatched(exactCandidates, name);
      return;
    }

    // 2. Paragraph / class+name substring scan against A/B/C roster
    const hits = findRosterMatchesInSegment(name, lookup);
    if (hits.length) {
      hits.forEach((hit, idx) => {
        const prevEnd = idx > 0 ? hits[idx - 1].end : 0;
        const nextStart = idx + 1 < hits.length ? hits[idx + 1].start : name.length;
        const snippet = name.slice(Math.max(prevEnd, hit.start - 10), Math.min(nextStart, hit.end + 10));
        const narrowed = narrowCandidates(hit.entry.students, snippet);
        pushMatched(narrowed, hit.entry.rawName);
      });
      return;
    }

    unmatched.push({ text: name, reason: "三隊名單找不到相符姓名，請檢查拼寫" });
  });
  return { records, unmatched, duplicateCount };
}

export function matchAttendanceRecords(records, roster) {
  const rosterByKey = new Map();
  roster.forEach(student => {
    const key = rosterKey(student);
    const candidates = rosterByKey.get(key) || [];
    candidates.push(student);
    rosterByKey.set(key, candidates);
  });

  const matched = [];
  const unmatched = [];
  const seenStudents = new Set();
  records.forEach(record => {
    const candidates = rosterByKey.get(rosterKey(record)) || [];
    if (candidates.length !== 1) {
      unmatched.push({
        text: `${record.class} ${normalizeNumber(record.number)}號 ${record.name}`,
        reason: candidates.length ? "同一學生出現在多隊" : "三隊名單找不到完全相符學生",
      });
      return;
    }
    const student = candidates[0];
    const studentKey = `${student.team}\u0000${student.id}`;
    if (seenStudents.has(studentKey)) return;
    seenStudents.add(studentKey);
    matched.push({
      ...record,
      team: student.team,
      studentId: student.id,
      name: student.name,
      class: student.class || record.class,
      number: String(student.number || record.number),
    });
  });
  return { records: matched, unmatched };
}

// ═══════════════════════════════════════════════════════════════════════════
// WhatsApp / eClass Dismissal Message Parser + Date Resolver
// ═══════════════════════════════════════════════════════════════════════════

function parseIsoDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
  if (!m) return null;
  const year = Number(m[1]), month = Number(m[2]), day = Number(m[3]);
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null;
  return d;
}

export function addDaysIso(iso, deltaDays) {
  const d = parseIsoDate(iso);
  if (!d) return iso;
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

function makeValidIso(year, month, day) {
  const iso = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return parseIsoDate(iso) ? iso : "";
}

function inferYearForMonthDay(baseDate, month, day) {
  const baseYear = baseDate.getUTCFullYear();
  const baseMonth = baseDate.getUTCMonth() + 1;
  // Handle year-end wrap (e.g., in Nov/Dec referring to Jan/Feb next year).
  if (baseMonth >= 11 && month <= 2) return baseYear + 1;
  if (baseMonth <= 2 && month >= 11) return baseYear - 1;
  return baseYear;
}

export function extractDatesFromText(text, todayIso) {
  const base = parseIsoDate(todayIso);
  if (!base) return { dates: [], explicit: false };
  const raw = String(text || "").normalize("NFKC");
  const found = new Set();

  // 1. Explicit YYYY-MM-DD or YYYY/M/D
  for (const m of raw.matchAll(/\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/g)) {
    const iso = makeValidIso(Number(m[1]), Number(m[2]), Number(m[3]));
    if (iso) found.add(iso);
  }

  // 2. Explicit M月D日 / M月D、D日 / M月D號
  for (const m of raw.matchAll(/(\d{1,2})\s*月\s*(\d{1,2}(?:\s*[、,及和]\s*\d{1,2})*)\s*[日號]/g)) {
    const month = Number(m[1]);
    const days = m[2].split(/[、,及和]/).map(s => Number(s.trim())).filter(Boolean);
    days.forEach(day => {
      const year = inferYearForMonthDay(base, month, day);
      const iso = makeValidIso(year, month, day);
      if (iso) found.add(iso);
    });
  }

  // 3. Explicit HK D/M (e.g. 10/12 = Dec 10), skipping YYYY/M/D already matched and 26/27 school years
  const withoutFullDates = raw.replace(/\b20\d{2}[-/]\d{1,2}[-/]\d{1,2}\b/g, " ");
  for (const m of withoutFullDates.matchAll(/(?<![\d/:])(\d{1,2})\/(\d{1,2})(?![\d/:])/g)) {
    const a = Number(m[1]), b = Number(m[2]);
    if (b >= 1 && b <= 12 && a >= 1 && a <= 31) {
      const year = inferYearForMonthDay(base, b, a);
      const iso = makeValidIso(year, b, a);
      if (iso) found.add(iso);
    }
  }

  // 4. Relative words
  if (/今日|今天/.test(raw)) found.add(todayIso);
  if (/聽日|明日|明天/.test(raw)) found.add(addDaysIso(todayIso, 1));
  if (/後日|後天/.test(raw)) found.add(addDaysIso(todayIso, 2));

  // 5. Weekdays (including chained e.g. 星期三、四 / 星期三及星期四 / 下星期二)
  const baseIsoDow = base.getUTCDay() === 0 ? 7 : base.getUTCDay();
  const weekdayRe = /(下)?(?:星期|週|周|禮拜)([一二三四五六日天])((?:\s*[、,及和]\s*(?:(?:星期|週|周|禮拜)?[一二三四五六日天]))*)/g;
  for (const m of raw.matchAll(weekdayRe)) {
    const isNextWeek = !!m[1];
    const chars = [m[2]];
    if (m[3]) {
      for (const extra of m[3].matchAll(/[一二三四五六日天]/g)) chars.push(extra[0]);
    }
    chars.forEach(ch => {
      const targetDow = WEEKDAY_CHAR_TO_ISO[ch];
      if (!targetDow) return;
      let delta;
      if (isNextWeek) {
        // Jump to next calendar week's Mon-Sun block
        delta = (8 - baseIsoDow) + (targetDow - 1);
      } else {
        delta = (targetDow - baseIsoDow + 7) % 7;
      }
      found.add(addDaysIso(todayIso, delta));
    });
  }

  const dates = [...found].sort();
  return { dates, explicit: dates.length > 0 };
}

function stripWhatsAppPrefix(line) {
  let text = String(line || "").normalize("NFKC").trim();
  // Strip bracketed or dashed WhatsApp timestamp headers first
  const patterns = [
    /^\[(?:\d{1,4}[/-]\d{1,2}[/-]\d{1,4}[,\s]+)?(?:上午|下午|AM|PM)?\s*\d{1,2}:\d{2}(?::\d{2})?(?:\s*(?:AM|PM))?(?:[,\s]+\d{1,4}[/-]\d{1,2}[/-]\d{1,4})?\]\s*/i,
    /^\d{1,4}[/-]\d{1,2}[/-]\d{1,4}[,\s]+(?:上午|下午|AM|PM)?\s*\d{1,2}:\d{2}(?::\d{2})?(?:\s*(?:AM|PM))?\s*[-–]\s*/i,
    /^(?:上午|下午|AM|PM)\s*\d{1,2}:\d{2}\s*/i,
  ];
  let hadTimestamp = false;
  for (const pattern of patterns) {
    const next = text.replace(pattern, "");
    if (next !== text) {
      hadTimestamp = true;
      text = next.trim();
      break;
    }
  }
  // If there's a sender prefix before ":" (like "陳老師: " or "校務處: "),
  // remove staff/system prefixes, while keeping parent sender labels that contain student info (e.g. "4望(12)林小明家長:").
  const colonMatch = /^([^:：]{1,28})[:：]\s*(.+)$/.exec(text);
  if (colonMatch) {
    const sender = colonMatch[1].trim();
    const body = colonMatch[2].trim();
    const looksLikeStaffSender = /(?:老師|主任|校長|姑娘|書記|校務處|教務處|訓輔|社工|副校|Miss|Mr\.?|Mrs\.?|Ms\.?)$/i.test(sender);
    const hasStudentHint = /家長|[1-6一二三四五六][信望愛智ABCD]/i.test(sender);
    if (looksLikeStaffSender && !hasStudentHint) {
      text = body;
    } else if (hadTimestamp && !hasStudentHint && sender.length <= 12 && !/以下|名單|同學|不跟|早退|缺席|課託|活動|歸程/.test(sender)) {
      // Plain WhatsApp contact name (e.g. "[10:15] Wing: 3信陳大文家長接")
      text = body;
    }
  }
  // Strip leading list bullets / numbering
  text = text.replace(/^(?:[-*•▪︎◦]\s+|\d{1,2}[.)、]\s*)/, "").trim();
  return text;
}

const CHATTER_RE = /^(?:收到|ok|okay|thanks|thank\s*you|thx|唔該|唔該晒|唔該哂|多謝|多謝老師|多謝主任|謝謝|謝謝老師|謝謝主任|明白|好|好的|好呀|知道|知道了|沒問題|冇問題|noted|roger|辛苦晒|辛苦了|辛苦老師|麻煩晒|麻煩了|已跟進|已處理|done|got\s*it)+$/i;

function isChatterLine(text) {
  const stripped = String(text || "")
    .replace(/[\p{Emoji_Presentation}\p{Extended_Pictographic}]/gu, "")
    .replace(/[\s!！。.,，?？~～👍👌🙏❤️]+/g, "");
  return !stripped || CHATTER_RE.test(stripped);
}

function extractTimeFromText(text) {
  const normalized = String(text || "").normalize("NFKC");
  const match = /(下午|上午)?\s*(\d{1,2})[:：]([0-5]\d)/.exec(normalized);
  if (!match) return "";
  let hour = Number(match[2]);
  const minute = match[3];
  if (match[1] === "下午" && hour >= 1 && hour <= 11) hour += 12;
  if (hour > 23) return "";
  return `${String(hour).padStart(2, "0")}:${minute}`;
}

function extractClassAndNumber(text) {
  const normalized = String(text || "").normalize("NFKC");
  const classMatch = /([1-6一二三四五六])\s*([信望愛智ABCD])(?:班)?/i.exec(normalized);
  const classRaw = classMatch ? `${classMatch[1]}${classMatch[2].toUpperCase()}` : "";
  const classKey = classRaw ? normalizeClassKey(classRaw) : "";
  const numMatch = /(?:[（(]\s*(\d{1,2})\s*[)）]|(\d{1,2})\s*號)/.exec(normalized);
  const number = numMatch ? normalizeNumber(numMatch[1] || numMatch[2]) : "";
  return { classKey, classLabel: formatSchoolClass(classRaw), number };
}

function detectTargetTeam(text) {
  const normalized = String(text || "").normalize("NFKC");
  // Avoid negated expressions like "唔跟B隊", "不跟A隊", "不用跟C隊"
  const re = /([^\n，,。；;]{0,6}?)(?:改跟|轉跟|轉去|轉入|轉到|改去|臨時跟|今日跟|聽日跟|明日跟|後日跟|加入|跟|去)\s*(?:歸程隊)?\s*([ABC])\s*隊/gi;
  for (const m of normalized.matchAll(re)) {
    const before = m[1] || "";
    const fullPrefix = normalized.slice(Math.max(0, m.index - 4), m.index) + before;
    if (/[唔不沒冇免]\s*(?:洗|使|用|要|再|須)?\s*$/.test(fullPrefix)) continue;
    return m[2].toUpperCase();
  }
  return "";
}

const ACTIVITY_KEYWORDS_RE = /(課後託管班|在校託管班|課託|託管班|託管|功課輔導班|功課輔導|功輔|STEAM|校隊|田徑|籃球|足球|羽毛球|乒乓球|合唱團|朗誦|升旗隊|童軍|泳隊|游泳|拔尖|補課|興趣班|課後班|課後活動|留校|留堂|訓練)/i;

function detectActionFromText(text) {
  const normalized = String(text || "").normalize("NFKC");
  const targetTeam = detectTargetTeam(normalized);
  const time = extractTimeFromText(normalized);

  if (targetTeam) {
    return { action: `transfer:${targetTeam}`, targetTeam, time, detail: "" };
  }
  if (/活動取消|取消活動|停課|冇課託|無課託|沒課託|唔使課託|不用課託|唔去課託|唔上課託|唔上功輔|唔使留校|不用留校|照常?跟(?:歸程)?隊|改跟歸程隊|照跟隊/.test(normalized)) {
    let detail = "今日活動取消";
    if (/停課/.test(normalized)) detail = "今日停課";
    else if (/冇課託|無課託|沒課託|唔使課託|不用課託|唔去課託|唔上課託/.test(normalized)) detail = "不用參加課託";
    else if (/唔上功輔/.test(normalized)) detail = "不用參加功課輔導";
    else if (/唔使留校|不用留校/.test(normalized)) detail = "不用留校";
    return { action: "cancel_activity", targetTeam: "", time: "", detail };
  }
  if (/早退|提早離校|提早走|早走|提早接|提早放學|中途走/.test(normalized)) {
    return { action: "skip:early_leave", targetTeam: "", time, detail: "" };
  }
  if (/缺席|病假|事假|請假|冇返|沒返|唔返|不返|發燒|唔舒服|不適|嘔吐|肚痛|看醫生|睇醫生/.test(normalized)) {
    const detailMap = [
      [/病假/, "病假"],
      [/事假/, "事假"],
      [/發燒/, "發燒"],
      [/唔舒服|不適/, "身體不適"],
      [/睇醫生|看醫生/, "求診"],
      [/請假/, "請假"],
    ];
    const matched = detailMap.find(([re]) => re.test(normalized));
    return { action: "skip:absent", targetTeam: "", time: "", detail: matched ? matched[1] : "" };
  }
  if (/家長接|自接|自行接|媽媽接|爸爸接|父母接|婆婆接|爺爺接|嫲嫲接|公公接|姐姐接|工人接|家人接|親友接|親屬接|到校接|接放學|接走|家長到校/.test(normalized)) {
    const detailMap = [
      [/媽媽接/, "母親接回"],
      [/爸爸接/, "父親接回"],
      [/工人接|姐姐接/, "家傭接回"],
      [/婆婆接|爺爺接|嫲嫲接|公公接/, "長輩接回"],
      [/親友接|親屬接|家人接/, "親友接回"],
    ];
    const matched = detailMap.find(([re]) => re.test(normalized));
    return { action: "skip:parent_pickup", targetTeam: "", time, detail: matched ? matched[1] : "" };
  }
  if (/自行放學|自行回家|自己返|自己走|自己回家|自行離校/.test(normalized)) {
    return { action: "skip:self_home", targetTeam: "", time: "", detail: "" };
  }
  if (/校車|保姆車/.test(normalized)) {
    const detailMatch = /(保姆車|校車)/.exec(normalized);
    return { action: "skip:school_bus", targetTeam: "", time: "", detail: detailMatch ? detailMatch[1] : "" };
  }
  const actMatch = ACTIVITY_KEYWORDS_RE.exec(normalized);
  if (actMatch) {
    return { action: "skip:activity", targetTeam: "", time: "", detail: actMatch[1] };
  }
  if (/唔跟|不跟|唔洗跟|不用跟|唔使跟|免跟|取消跟隊/.test(normalized)) {
    return { action: "skip:other", targetTeam: "", time, detail: "" };
  }
  return null;
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildRosterLookup(roster) {
  const byName = new Map();
  const byClassNum = new Map();
  roster.forEach(student => {
    const nameKey = normalizeText(student.name);
    if (nameKey) {
      const list = byName.get(nameKey) || [];
      list.push(student);
      byName.set(nameKey, list);
    }
    const ck = normalizeClassKey(student.class);
    const nk = normalizeNumber(student.number);
    if (ck && nk) {
      const key = `${ck}\u0000${nk}`;
      const list = byClassNum.get(key) || [];
      list.push(student);
      byClassNum.set(key, list);
    }
  });
  // Sort unique names by length descending so longer names match before substrings
  const nameEntries = [...byName.entries()]
    .map(([key, students]) => ({
      key,
      rawName: clean(students[0].name).normalize("NFKC"),
      isAscii: /^[a-z0-9\s.'-]+$/i.test(clean(students[0].name)),
      students,
    }))
    .sort((a, b) => b.rawName.length - a.rawName.length);
  return { byName, byClassNum, nameEntries };
}

function findRosterMatchesInSegment(segment, lookup) {
  const normalized = segment.normalize("NFKC");
  const lower = normalized.toLowerCase();
  const occupied = [];
  const hits = [];

  for (const entry of lookup.nameEntries) {
    const target = entry.rawName;
    if (!target || target.length < 2) continue;
    let searchFrom = 0;
    while (searchFrom < lower.length) {
      let idx = -1;
      let matchLen = target.length;
      if (entry.isAscii) {
        const re = new RegExp(`(?<![a-z])${escapeRegExp(target.toLowerCase())}(?![a-z])`, "g");
        re.lastIndex = searchFrom;
        const m = re.exec(lower);
        if (m) { idx = m.index; matchLen = m[0].length; }
      } else {
        idx = lower.indexOf(target.toLowerCase(), searchFrom);
      }
      if (idx === -1) break;
      const end = idx + matchLen;
      const overlaps = occupied.some(([s, e]) => idx < e && end > s);
      if (!overlaps) {
        occupied.push([idx, end]);
        hits.push({ start: idx, end, entry });
      }
      searchFrom = end;
    }
  }
  hits.sort((a, b) => a.start - b.start);
  return hits;
}

function isSharedSameStudent(candidates) {
  if (candidates.length <= 1) return false;
  const first = candidates[0];
  return Boolean(first.id && clean(first.class) && normalizeNumber(first.number))
    && candidates.every(student => student.id === first.id && rosterKey(student) === rosterKey(first) && /^[ABC]$/.test(student.team))
    && new Set(candidates.map(student => student.team)).size === candidates.length;
}

function narrowCandidates(candidates, snippet) {
  if (candidates.length <= 1 || isSharedSameStudent(candidates)) return candidates;
  const { classKey, number } = extractClassAndNumber(snippet);
  let filtered = candidates;
  if (classKey) {
    const byClass = filtered.filter(s => normalizeClassKey(s.class) === classKey);
    if (byClass.length) filtered = byClass;
  }
  if (number && filtered.length > 1) {
    const byNum = filtered.filter(s => normalizeNumber(s.number) === number);
    if (byNum.length) filtered = byNum;
  }
  // Check if a current team is explicitly mentioned with negation (e.g., "唔跟B隊")
  const teamMention = /(?:[唔不沒冇]\s*(?:洗|使|用)?\s*跟|原)?\s*([ABC])\s*隊/i.exec(snippet.normalize("NFKC"));
  if (teamMention && filtered.length > 1) {
    const byTeam = filtered.filter(s => s.team === teamMention[1].toUpperCase());
    if (byTeam.length) filtered = byTeam;
  }
  return filtered;
}

function extractUnknownTempJoinStudent(segment) {
  const normalized = segment.normalize("NFKC");
  const { classLabel, number } = extractClassAndNumber(normalized);
  // Remove class, number, date words, action words, and extract a likely 2-4 char Chinese name
  const cleaned = normalized
    .replace(/([1-6一二三四五六])\s*[信望愛智ABCD](?:班)?/gi, " ")
    .replace(/[（(]\s*\d{1,2}\s*[)）]|\d{1,2}\s*號/g, " ")
    .replace(/\b20\d{2}[-/]\d{1,2}[-/]\d{1,2}\b|\d{1,2}月\d{1,2}[日號]|\d{1,2}\/\d{1,2}/g, " ")
    .replace(/([\u4e00-\u9fff]{2,4})同學/g, "$1")
    .replace(/(?:今日|今天|聽日|明日|明天|後日|後天|下?(?:星期|週|周|禮拜)[一二三四五六日天]|臨時|改跟|轉跟|轉去|轉入|加入|跟|去|歸程隊|[ABC]隊|放學|學生|家長|老師|你好|唔該|謝謝|請|要|會|想|可以|幫手|麻煩|由|在|於)/gi, " ")
    .trim();
  const nameMatch = /([\u4e00-\u9fff]{2,4})/.exec(cleaned);
  if (!nameMatch) return null;
  return { name: nameMatch[1], class: classLabel, number };
}

function resolveActionForStudent(detected, sharedDetected, defaultAction, studentTeam, isNewTemp) {
  let chosen = detected || sharedDetected;
  if (!chosen) {
    const fallback = defaultAction && defaultAction !== "auto" ? defaultAction : "skip:other";
    const meta = getActionMeta(fallback);
    chosen = { action: fallback, targetTeam: meta.targetTeam || "", time: "", detail: "" };
  }
  let action = chosen.action;
  let targetTeam = chosen.targetTeam || "";

  if (isNewTemp) {
    const dest = targetTeam || (action.startsWith("temp_join:") ? action.split(":")[1] : action.startsWith("transfer:") ? action.split(":")[1] : "A");
    action = `temp_join:${dest}`;
    targetTeam = dest;
  } else if (action.startsWith("transfer:")) {
    const dest = targetTeam || action.split(":")[1];
    if (dest === studentTeam) {
      // Saying "今日跟A隊" for an A-team student usually means cancel activity / normal walkteam
      action = "cancel_activity";
      targetTeam = "";
    }
  }
  return { ...chosen, action, targetTeam };
}

export function parseDismissalMessages(text, roster, options = {}) {
  if (String(text || "").length > 30000) throw new Error("訊息內容過長，請分批貼上解析。");
  const today = options.today || new Date().toISOString().slice(0, 10);
  const defaultDates = Array.isArray(options.defaultDates) && options.defaultDates.length
    ? [...new Set(options.defaultDates.filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)))].sort()
    : [today];
  const defaultAction = options.defaultAction || "auto";

  const lookup = buildRosterLookup(roster || []);
  const rawLines = String(text || "").normalize("NFKC").split(/\r?\n/);

  const records = [];
  const unmatched = [];
  const seenKeys = new Set();
  let duplicateCount = 0;

  let blockHeaderDates = [];
  let blockHeaderAction = null;

  for (const rawLine of rawLines) {
    if (!rawLine.trim()) {
      blockHeaderDates = [];
      blockHeaderAction = null;
      continue;
    }
    const line = stripWhatsAppPrefix(rawLine);
    if (!line || isChatterLine(line)) continue;

    // Split by semicolons into independent clauses
    const clauses = line.split(/[;；]+/).map(s => s.trim()).filter(Boolean);
    for (const clause of clauses) {
      if (isChatterLine(clause)) continue;

      // Check for inline header before colon (e.g. "今日以下同學家長接：陳大文、李小明")
      let localHeaderDates = blockHeaderDates;
      let localHeaderAction = blockHeaderAction;
      let body = clause;
      const inlineHeaderMatch = /^([^:：]{2,40})[:：]\s*(.*)$/.exec(clause);
      if (inlineHeaderMatch) {
        const prefixText = inlineHeaderMatch[1].trim();
        const restText = inlineHeaderMatch[2].trim();
        const prefixHits = findRosterMatchesInSegment(prefixText, lookup);
        if (!prefixHits.length) {
          const hDates = extractDatesFromText(prefixText, today);
          const hAction = detectActionFromText(prefixText);
          if (!restText) {
            // Pure multi-line header (e.g. "12月10日 課託名單：")
            if (hDates.explicit) blockHeaderDates = hDates.dates;
            if (hAction) blockHeaderAction = hAction;
            continue;
          }
          if (hDates.explicit) localHeaderDates = hDates.dates;
          if (hAction) localHeaderAction = hAction;
          body = restText;
        }
      }

      const clauseDates = extractDatesFromText(body, today);
      const clauseAction = detectActionFromText(body);
      const hits = findRosterMatchesInSegment(body, lookup);

      // Pure header line without colon (e.g. "聽日課託名單")
      if (!hits.length && !extractClassAndNumber(body).number && !detectTargetTeam(body)) {
        const onlyHeaderWords = (clauseDates.explicit || clauseAction) && body.length <= 24 && /名單|同學|以下|安排|通知|調動|請假|早退|缺席|課託|活動|家長接/.test(body);
        if (onlyHeaderWords) {
          if (clauseDates.explicit) blockHeaderDates = clauseDates.dates;
          if (clauseAction) blockHeaderAction = clauseAction;
          continue;
        }
      }

      if (hits.length) {
        // Slice per-hit local context so "陳大文(家長接)、李小明(早退)" assigns each student their own reason!
        hits.forEach((hit, idx) => {
          const prevEnd = idx > 0 ? hits[idx - 1].end : 0;
          const nextStart = idx + 1 < hits.length ? hits[idx + 1].start : body.length;
          let sliceStart = Math.max(prevEnd, hit.start - 14);
          if (idx > 0) {
            const betweenPrev = body.slice(prevEnd, hit.start);
            const sepMatches = [...betweenPrev.matchAll(/[、,，\t]/g)];
            if (sepMatches.length) {
              const lastSep = sepMatches[sepMatches.length - 1];
              sliceStart = prevEnd + lastSep.index + 1;
            }
          }
          let sliceEnd = nextStart;
          if (idx + 1 < hits.length) {
            // Trim trailing class/number belonging to the NEXT student
            const between = body.slice(hit.end, nextStart);
            const sepIdx = between.search(/[、,，\t]/);
            if (sepIdx !== -1) sliceEnd = hit.end + sepIdx;
          }
          const snippet = body.slice(sliceStart, sliceEnd).trim();
          const itemDates = extractDatesFromText(snippet, today);
          const targetDates = itemDates.explicit
            ? itemDates.dates
            : (clauseDates.explicit ? clauseDates.dates : (localHeaderDates.length ? localHeaderDates : defaultDates));

          const itemAction = detectActionFromText(snippet);
          const sharedAction = localHeaderAction || clauseAction;

          const narrowed = narrowCandidates(hit.entry.students, snippet);
          const ambiguous = narrowed.length > 1 && !isSharedSameStudent(narrowed);

          if (ambiguous) {
            const first = narrowed[0];
            const resolved = resolveActionForStudent(itemAction, sharedAction, defaultAction, first.team, false);
            targetDates.forEach(date => {
              records.push({
                date,
                name: first.name,
                class: first.class || "",
                number: String(first.number || ""),
                team: first.team,
                studentId: first.id,
                action: resolved.action,
                targetTeam: resolved.targetTeam,
                note: formatDismissalNote(resolved.action, { time: resolved.time, detail: resolved.detail, fromTeam: first.team, targetTeam: resolved.targetTeam }),
                sourceSnippet: snippet,
                matchMethod: "ambiguous_name",
                ambiguous: true,
                candidates: narrowed.map(s => ({
                  id: s.id, team: s.team, name: s.name, class: s.class || "", number: String(s.number || ""),
                })),
                isNewTemp: false,
              });
            });
            return;
          }

          narrowed.forEach(student => {
            const resolved = resolveActionForStudent(itemAction, sharedAction, defaultAction, student.team, false);
            targetDates.forEach(date => {
              const dedupeKey = `${date}\u0000${student.team}\u0000${student.id}\u0000${resolved.action}`;
              if (seenKeys.has(dedupeKey)) { duplicateCount++; return; }
              seenKeys.add(dedupeKey);
              records.push({
                date,
                name: student.name,
                class: student.class || "",
                number: String(student.number || ""),
                team: student.team,
                studentId: student.id,
                action: resolved.action,
                targetTeam: resolved.targetTeam,
                note: formatDismissalNote(resolved.action, { time: resolved.time, detail: resolved.detail, fromTeam: student.team, targetTeam: resolved.targetTeam }),
                sourceSnippet: snippet,
                matchMethod: narrowed.length > 1 ? "same_student_multiple_teams" : "message_match",
                ambiguous: false,
                candidates: [],
                isNewTemp: false,
              });
            });
          });
        });
        continue;
      }

      // Fallback 1: Class + Number match (e.g. "3信12號今日家長接")
      const { classKey, number } = extractClassAndNumber(body);
      if (classKey && number) {
        const cnCandidates = lookup.byClassNum.get(`${classKey}\u0000${number}`) || [];
        if (cnCandidates.length) {
          const targetDates = clauseDates.explicit ? clauseDates.dates : (localHeaderDates.length ? localHeaderDates : defaultDates);
          cnCandidates.forEach(student => {
            const resolved = resolveActionForStudent(clauseAction, localHeaderAction, defaultAction, student.team, false);
            targetDates.forEach(date => {
              const dedupeKey = `${date}\u0000${student.team}\u0000${student.id}\u0000${resolved.action}`;
              if (seenKeys.has(dedupeKey)) { duplicateCount++; return; }
              seenKeys.add(dedupeKey);
              records.push({
                date,
                name: student.name,
                class: student.class || "",
                number: String(student.number || ""),
                team: student.team,
                studentId: student.id,
                action: resolved.action,
                targetTeam: resolved.targetTeam,
                note: formatDismissalNote(resolved.action, { time: resolved.time, detail: resolved.detail, fromTeam: student.team, targetTeam: resolved.targetTeam }),
                sourceSnippet: body,
                matchMethod: "class_number",
                ambiguous: false,
                candidates: [],
                isNewTemp: false,
              });
            });
          });
          continue;
        }
      }

      // Fallback 2: Non-roster student explicitly asking to temporarily join A/B/C team
      const explicitTargetTeam = detectTargetTeam(body);
      if (explicitTargetTeam) {
        const extracted = extractUnknownTempJoinStudent(body);
        if (extracted) {
          const targetDates = clauseDates.explicit ? clauseDates.dates : (localHeaderDates.length ? localHeaderDates : defaultDates);
          const action = `temp_join:${explicitTargetTeam}`;
          const sid = tempStudentId(extracted);
          targetDates.forEach(date => {
            const dedupeKey = `${date}\u0000${explicitTargetTeam}\u0000${sid}\u0000${action}`;
            if (seenKeys.has(dedupeKey)) { duplicateCount++; return; }
            seenKeys.add(dedupeKey);
            records.push({
              date,
              name: extracted.name,
              class: extracted.class,
              number: extracted.number,
              team: explicitTargetTeam,
              studentId: sid,
              action,
              targetTeam: explicitTargetTeam,
              note: formatDismissalNote(action, { targetTeam: explicitTargetTeam }),
              sourceSnippet: body,
              matchMethod: "temp_join_extracted",
              ambiguous: false,
              candidates: [],
              isNewTemp: true,
            });
          });
          continue;
        }
      }

      // Fallback 3: Split plain name lists separated by commas/頓號 so unmatched items stay readable
      const items = body.split(/[,、，\t]+/).map(s => s.trim()).filter(Boolean);
      items.forEach(item => {
        if (isChatterLine(item)) return;
        unmatched.push({ text: item, reason: "三隊名單找不到相符學生（可能非歸程隊成員或姓名有誤）" });
      });
    }
  }

  return { records, unmatched, duplicateCount };
}
