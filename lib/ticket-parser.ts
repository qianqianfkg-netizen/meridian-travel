import type { TransportTicket } from "@/types/schema";
import { uid } from "@/lib/utils";

export type TicketDraft = {
  mode: TransportTicket["mode"];
  carrier: string;
  code: string;
  fromName: string;
  toName: string;
  date: string;
  arriveDate?: string;
  departTime: string;
  arriveTime: string;
  seat: string;
  passenger: string;
  confirmation: string;
  rawText: string;
  confidence: number;
};

const IATA_CITY: Record<string, string> = {
  PVG: "上海浦东 PVG",
  SHA: "上海虹桥 SHA",
  PEK: "北京首都 PEK",
  PKX: "北京大兴 PKX",
  CAN: "广州白云 CAN",
  SZX: "深圳宝安 SZX",
  HKG: "香港 HKG",
  KIX: "大阪关西 KIX",
  ITM: "大阪伊丹 ITM",
  NRT: "东京成田 NRT",
  HND: "东京羽田 HND",
  FUK: "福冈 FUK",
  CTS: "札幌新千岁 CTS",
  CDG: "巴黎戴高乐 CDG",
  ORY: "巴黎奥利 ORY",
  FCO: "罗马菲乌米奇诺 FCO",
  MXP: "米兰马尔彭萨 MXP",
  KEF: "雷克雅未克 KEF",
  CMN: "卡萨布兰卡 CMN",
  RAK: "马拉喀什 RAK",
  JFK: "纽约肯尼迪 JFK",
  LHR: "伦敦希思罗 LHR",
};

const MONTHS: Record<string, number> = {
  JAN: 1,
  FEB: 2,
  MAR: 3,
  APR: 4,
  MAY: 5,
  JUN: 6,
  JUL: 7,
  AUG: 8,
  SEP: 9,
  OCT: 10,
  NOV: 11,
  DEC: 12,
};

const STOP_WORDS = new Set([
  "THE",
  "AND",
  "FOR",
  "YOU",
  "PDF",
  "TKT",
  "TICKET",
  "BOARDING",
  "PASS",
  "GATE",
  "SEAT",
  "CLASS",
  "FROM",
  "DATE",
  "TIME",
  "AIR",
  "FLY",
  "RAIL",
  "TRAIN",
]);

function normaliseDate(raw?: string): string | null {
  if (!raw) return null;
  const iso = /(20\d{2})[-/.年](\d{1,2})[-/.月](\d{1,2})/.exec(raw);
  if (iso) {
    return `${iso[1]}-${String(iso[2]).padStart(2, "0")}-${String(iso[3]).padStart(2, "0")}`;
  }
  const dmy = /\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/.exec(raw);
  if (dmy) {
    const year = Number(dmy[3]) < 100 ? 2000 + Number(dmy[3]) : Number(dmy[3]);
    const first = Number(dmy[1]);
    const second = Number(dmy[2]);
    const month = first > 12 ? second : first;
    const day = first > 12 ? first : second;
    return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }
  const named = /\b(\d{1,2})\s*(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)[A-Z]*\s*(20\d{2})?/i.exec(
    raw,
  );
  if (named?.[2]) {
    const month = MONTHS[named[2].toUpperCase()] ?? 1;
    const year = named[3] ? Number(named[3]) : new Date().getFullYear();
    return `${year}-${String(month).padStart(2, "0")}-${String(named[1]).padStart(2, "0")}`;
  }
  return null;
}

function label(text: string, patterns: RegExp[]): string {
  for (const pattern of patterns) {
    const match = pattern.exec(text);
    if (match?.[1]) return match[1].trim().replace(/\s{2,}/g, " ");
  }
  return "";
}

function labelledTime(text: string, patterns: RegExp[]): string {
  for (const pattern of patterns) {
    const match = pattern.exec(text);
    if (match?.[1]) return `${match[1].padStart(2, "0")}:${match[2]}`;
  }
  return "";
}

function nextDay(date: string): string {
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return date;
  parsed.setUTCDate(parsed.getUTCDate() + 1);
  return parsed.toISOString().slice(0, 10);
}

function expandPlace(value: string): string {
  const trimmed = value.trim();
  const code = trimmed.toUpperCase();
  if (/^[A-Z]{3}$/.test(code) && IATA_CITY[code]) return IATA_CITY[code];
  return trimmed;
}

export function parseTicketText(
  raw: string,
  fallbackDate = new Date().toISOString().slice(0, 10),
): TicketDraft {
  const text = raw.replace(/\r/g, "\n").replace(/[ \t]+/g, " ");
  const upper = text.toUpperCase();

  const date =
    normaliseDate(text) ??
    (/(\d{4}-\d{2}-\d{2})/.exec(text)?.[1] || fallbackDate);

  const departTime = labelledTime(text, [
    /(?:departure|depart|起飞|出发|发车|开|出发时间|起飞时间)\s*[:：]?\s*(?:at\s*)?\b([01]?\d|2[0-3]):([0-5]\d)\b/i,
    /\bdep\s*[:：]?\s*([01]?\d|2[0-3]):([0-5]\d)\b/i,
  ]);
  const arriveTime = labelledTime(text, [
    /(?:arrival|arrive|到达|抵达|到达时间|抵达时间|终到)\s*[:：]?\s*(?:at\s*)?\b([01]?\d|2[0-3]):([0-5]\d)\b/i,
    /\bara\s*[:：]?\s*([01]?\d|2[0-3]):([0-5]\d)\b/i,
  ]);
  const times = [
    ...(departTime ? [departTime] : []),
    ...(arriveTime ? [arriveTime] : []),
    ...[...text.matchAll(/\b([01]?\d|2[0-3]):([0-5]\d)\b/g)]
      .map((match) => `${String(match[1]).padStart(2, "0")}:${match[2]}`)
      .filter((time) => time !== departTime && time !== arriveTime),
  ];

  const flightCode =
    /\b([A-Z]{2}|[A-Z]\d|\d[A-Z])\s?(\d{2,4})\b/.exec(upper)?.[0]?.replace(/\s/g, "") ??
    "";
  const trainCode = /\b([GDCZTK]\d{1,4})\b/.exec(upper)?.[1] ?? "";

  const iataCandidates = [...upper.matchAll(/\b([A-Z]{3})\b/g)]
    .map((match) => match[1] ?? "")
    .filter(
      (code) =>
        code.length === 3 && !STOP_WORDS.has(code) && !(code in MONTHS),
    );
  const iata = [...new Set(iataCandidates)].slice(0, 2);

  const fromLabel = label(text, [
    /(?:from|出发|起点|departure|origin)\s*[:：]\s*([^\n]+)/i,
    /(?:from|出发|起点)\s+([^\n]+)/i,
  ]);
  const toLabel = label(text, [
    /(?:to|到达|终点|destination|arrival)\s*[:：]\s*([^\n]+)/i,
    /(?:to|到达|终点)\s+([^\n]+)/i,
  ]);
  const railRoute = /([\u4e00-\u9fa5]{2,8})\s*(?:→|->|—|至)\s*([\u4e00-\u9fa5]{2,8})/.exec(
    text,
  );

  const mode: TransportTicket["mode"] = /FERRY|渡轮|船票/i.test(text)
    ? "ferry"
    : /BUS|COACH|巴士|大巴/i.test(text)
      ? "bus"
      : flightCode || iata.length >= 2
        ? "flight"
        : trainCode || /RAIL|TRAIN|SHINKANSEN|新干线|高铁|动车/i.test(text)
          ? "train"
          : "train";

  const fromName = expandPlace(
    fromLabel ||
      railRoute?.[1]?.trim() ||
      (iata[0] ? IATA_CITY[iata[0]] ?? iata[0] : "") ||
      "",
  );
  const toName = expandPlace(
    toLabel ||
      railRoute?.[2]?.trim() ||
      (iata[1] ? IATA_CITY[iata[1]] ?? iata[1] : "") ||
      "",
  );

  const seat =
    label(text, [
      /(?:seat|座位|席位)\s*[:：]?\s*([A-Z0-9]{1,4})\b/i,
      /\b(\d{1,3}[A-F])\b/,
    ]) || "";
  const passenger =
    label(text, [
      /(?:passenger|name|乘客|姓名)\s*[:：]\s*([^\n]+)/i,
      /^PASSENGER\s*[:：]?\s*([A-Z][A-Z\s]{3,40})$/im,
    ]) || "";
  const carrier =
    label(text, [
      /(?:airline|carrier|航空公司|承运人)\s*[:：]\s*([^\n]+)/i,
      /\b([A-Z][A-Za-z ]{3,30}(?:AIR|AIRLINES|AIRWAYS|RAILWAY|RAIL))\b/,
    ]) || "";
  const confirmation =
    label(text, [
      /(?:confirmation|booking|reference|确认号|订单号)\s*[:：]?\s*([A-Z0-9]{4,10})/i,
    ]) || "";

  const code = flightCode || trainCode;
  const confidence = Number(
    (
      0.28 +
      (date !== fallbackDate ? 0.16 : 0) +
      (times.length >= 2 ? 0.16 : times.length ? 0.08 : 0) +
      (code ? 0.18 : 0) +
      (fromName ? 0.1 : 0) +
      (toName ? 0.1 : 0) +
      (seat ? 0.04 : 0)
    ).toFixed(2),
  );

  return {
    mode,
    carrier,
    code,
    fromName,
    toName,
    date,
    arriveDate:
      arriveTime && departTime && arriveTime < departTime ? nextDay(date) : undefined,
    departTime: times[0] ?? "",
    arriveTime: times[1] ?? "",
    seat,
    passenger,
    confirmation,
    rawText: raw,
    confidence: Math.min(0.97, confidence),
  };
}

export function draftToTicket(draft: TicketDraft): TransportTicket {
  const departAt =
    draft.date && draft.departTime
      ? `${draft.date}T${draft.departTime}:00`
      : undefined;
  const arriveAt =
    (draft.arriveDate ?? draft.date) && draft.arriveTime
      ? `${draft.arriveDate ?? draft.date}T${draft.arriveTime}:00`
      : undefined;
  return {
    id: uid("ticket"),
    mode: draft.mode,
    carrier: draft.carrier || undefined,
    code: draft.code || undefined,
    fromName: draft.fromName.trim() || "未填写出发地",
    toName: draft.toName.trim() || "未填写目的地",
    departAt,
    arriveAt,
    seat: draft.seat || undefined,
    passenger: draft.passenger || undefined,
    confirmation: draft.confirmation || undefined,
    rawText: draft.rawText || undefined,
    confidence: draft.confidence,
  };
}

/** Map the Vision LLM contract into the richer ticket draft used by the form. */
export function visionTicketToDraft(
  ticket: {
    type: "flight" | "train" | "bus" | "ferry" | "car";
    code: string;
    departurePlace: string;
    arrivalPlace: string;
    departureTime: string;
    arrivalTime: string;
    notes: string;
    confidence?: number;
  },
  fallbackDate: string,
): TicketDraft {
  const dateMatch = /(\d{4}-\d{2}-\d{2})/.exec(ticket.departureTime);
  const date = dateMatch?.[1] ?? fallbackDate;
  const arrivalDateMatch = /(\d{4}-\d{2}-\d{2})/.exec(ticket.arrivalTime);
  const parsedArriveDate = arrivalDateMatch?.[1] ?? null;
  const timeMatch = /(\d{1,2}):(\d{2})/.exec(ticket.departureTime);
  const departTime = timeMatch
    ? `${String(timeMatch[1]).padStart(2, "0")}:${timeMatch[2]}`
    : "";
  const arrivalMatch = /(\d{1,2}):(\d{2})/.exec(ticket.arrivalTime.replace(/\d{4}-\d{2}-\d{2}/, ""));
  const arriveTime = arrivalMatch
    ? `${String(arrivalMatch[1]).padStart(2, "0")}:${arrivalMatch[2]}`
    : "";
  const seat =
    /(?:seat|座位)[:：\s]*([0-9]{1,3}[A-F])\b/i.exec(ticket.notes)?.[1] ?? "";
  const passenger =
    /(?:passenger|乘客|姓名)[:：\s]*([^\n,;]+)/i.exec(ticket.notes)?.[1]?.trim() ??
    "";
  const confirmation =
    /(?:confirmation|确认号|订单号)[:：\s]*([A-Z0-9]{4,})/i.exec(
      ticket.notes,
    )?.[1] ?? "";
  const mode =
    ticket.type === "car"
      ? "drive"
      : ticket.type;
  return {
    mode,
    carrier: "",
    code: ticket.code,
    fromName: ticket.departurePlace,
    toName: ticket.arrivalPlace,
    date,
    arriveDate: parsedArriveDate ?? undefined,
    departTime,
    arriveTime,
    seat,
    passenger,
    confirmation,
    rawText: ticket.notes,
    confidence: ticket.confidence ?? 0.9,
  };
}
