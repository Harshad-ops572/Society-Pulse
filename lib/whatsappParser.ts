export interface ParsedWhatsAppMessage {
  timestamp: string;
  isoDate: string | null;
  sender: string;
  text: string;
}

export interface WhatsAppParseResult {
  messages: ParsedWhatsAppMessage[];
  totalLinesMatched: number;
  systemLinesSkipped: number;
  error: 'empty' | 'unparseable' | null;
}

const MAX_PARSED_MESSAGES = 500;

// Exact/anchored media and deleted-message placeholders emitted inside "Sender: <placeholder>"
const MEDIA_OR_DELETED_PATTERNS: RegExp[] = [
  /^<Media omitted>$/i,
  /^(?:image|audio|sticker|video|document|gif)\s+omitted$/i,
  /^Contact card omitted$/i,
  /^This message was deleted\.?$/i,
  /^You deleted this message\.?$/i,
  /^Waiting for this message\.?$/i,
];

// System-notice patterns tested against timestamped lines WITHOUT a resident "Sender:" colon
// (or exact end-to-end encryption / security notices). Never tested against ordinary resident prose.
const SYSTEM_EVENT_PATTERNS: RegExp[] = [
  /Messages and calls are end-to-end encrypted/i,
  /security code (?:with .+ )?changed/i,
  /created (?:the )?group/i,
  /added you/i,
  /\b.+?\s+added\s+.+/i,
  /changed the subject/i,
  /changed the group/i,
  /changed this group's (?:icon|description|settings)/i,
  /left(?:\s+the group)?\.?$/i,
  /\bremoved you\b/i,
  /\byou were removed\b/i,
  /\b.+?\s+removed\s+.+/i,
  /joined using this group's invite link/i,
  /pinned a message/i,
];

const EXACT_ENCRYPTION_NOTICE =
  /^(?:Messages and calls are end-to-end encrypted|Your security code with)/i;

/**
 * Strips invisible directional markers and BOM, and normalises narrow/non-breaking spaces
 * (commonly emitted by iOS & newer Android WhatsApp exports) to a plain ASCII space.
 */
export function normaliseExportLine(line: string): string {
  return line
    .replace(/[\uFEFF\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, '')
    .replace(/[\u202F\u00A0]/g, ' ')
    .trim();
}

/**
 * Masks Indian mobile numbers (with/without +91, 0, spaces, or hyphens) to protect resident privacy.
 */
export function maskPhoneNumbers(rawText: string): string {
  return rawText
    .replace(/(?:\+91[\s-]?|(?<!\d)91[\s-]|(?<!\d)0)?([6-9]\d{4})[\s-]?(\d{5})(?!\d)/g, '+91 $1 •••••')
    .replace(/(?<!\d)(\d{5})[\s-](\d{5})(?!\d)/g, '$1 •••••');
}

/**
 * Parses WhatsApp date/time strings supporting dd/mm/yy(yy), mm/dd/yy(yy),
 * 12h/24h clocks, optional seconds, and am/pm/a.m./p.m.
 * When both day and month are <= 12, defaults to dd/mm (Indian convention).
 */
export function parseWhatsAppTimestamp(raw: string): Date | null {
  const cleaned = normaliseExportLine(raw);
  const m = cleaned.match(
    /^(\d{1,2})\/(\d{1,2})\/(\d{2,4}),?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*(a\.?\s*m\.?|p\.?\s*m\.?))?$/i
  );
  if (!m) return null;

  const part1 = Number(m[1]);
  const part2 = Number(m[2]);
  let year = Number(m[3]);
  let hour = Number(m[4]);
  const minute = Number(m[5]);
  const second = m[6] ? Number(m[6]) : 0;
  const meridiem = m[7] ? m[7].replace(/[.\s]/g, '').toLowerCase() : '';

  if (year < 100) year += 2000;

  let day = part1;
  let month = part2;
  if (part1 <= 12 && part2 > 12) {
    // mm/dd format
    month = part1;
    day = part2;
  } else if (part1 > 12 && part2 <= 12) {
    // dd/mm format
    day = part1;
    month = part2;
  }

  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  if (meridiem === 'pm' && hour < 12) hour += 12;
  if (meridiem === 'am' && hour === 12) hour = 0;

  if (hour < 0 || hour > 23 || minute < 0 || minute > 59 || second < 0 || second > 59) {
    return null;
  }

  const dt = new Date(year, month - 1, day, hour, minute, second);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

const TIMESTAMP_PATTERN =
  '\\d{1,2}\\/\\d{1,2}\\/\\d{2,4},?\\s+\\d{1,2}:\\d{2}(?::\\d{2})?(?:\\s*(?:a\\.?\\s*m\\.?|p\\.?\\s*m\\.?))?';

const ANDROID_MSG_REGEX = new RegExp(`^(${TIMESTAMP_PATTERN})\\s+-\\s+([^:]+):\\s*(.*)$`, 'i');
const ANDROID_SYS_REGEX = new RegExp(`^(${TIMESTAMP_PATTERN})\\s+-\\s+(.+)$`, 'i');
const IOS_MSG_REGEX = new RegExp(`^\\[(${TIMESTAMP_PATTERN})\\]\\s+([^:]+):\\s*(.*)$`, 'i');
const IOS_SYS_REGEX = new RegExp(`^\\[(${TIMESTAMP_PATTERN})\\]\\s+(.+)$`, 'i');

/**
 * Detailed WhatsApp export parser distinguishing empty input, unparseable formats,
 * system lines, and multi-line resident messages.
 */
export function parseWhatsAppExportDetailed(rawText: string): WhatsAppParseResult {
  if (!rawText || !rawText.trim()) {
    return { messages: [], totalLinesMatched: 0, systemLinesSkipped: 0, error: 'empty' };
  }

  const masked = maskPhoneNumbers(rawText);
  const lines = masked.split(/\r?\n/);

  const messages: ParsedWhatsAppMessage[] = [];
  let totalLinesMatched = 0;
  let systemLinesSkipped = 0;
  let currentMsg: ParsedWhatsAppMessage | null = null;

  const flushCurrent = () => {
    if (currentMsg) {
      messages.push(currentMsg);
      currentMsg = null;
    }
  };

  for (const rawLine of lines) {
    const trimmed = normaliseExportLine(rawLine);
    if (!trimmed) continue;

    // 1. Check standard timestamped message lines ("Sender: text")
    const msgMatch = trimmed.match(ANDROID_MSG_REGEX) || trimmed.match(IOS_MSG_REGEX);
    if (msgMatch) {
      flushCurrent();
      totalLinesMatched += 1;

      const [, rawTimestamp, rawSender, rawBody] = msgMatch;
      const timestamp = rawTimestamp.trim();
      const sender = normaliseExportLine(rawSender);
      const body = normaliseExportLine(rawBody);

      const isPlaceholder =
        body.length === 0 ||
        MEDIA_OR_DELETED_PATTERNS.some((p) => p.test(body)) ||
        EXACT_ENCRYPTION_NOTICE.test(body);

      if (isPlaceholder) {
        systemLinesSkipped += 1;
        continue;
      }

      const parsedDate = parseWhatsAppTimestamp(timestamp);
      currentMsg = {
        timestamp,
        isoDate: parsedDate ? parsedDate.toISOString() : null,
        sender,
        text: body,
      };
      continue;
    }

    // 2. Check timestamped system event lines (no "Sender:" colon)
    const sysMatch = trimmed.match(ANDROID_SYS_REGEX) || trimmed.match(IOS_SYS_REGEX);
    if (sysMatch) {
      flushCurrent();
      totalLinesMatched += 1;

      const [, , systemText] = sysMatch;
      const cleanSys = normaliseExportLine(systemText);
      const isKnownSystem = SYSTEM_EVENT_PATTERNS.some((p) => p.test(cleanSys));
      if (isKnownSystem || cleanSys.length > 0) {
        systemLinesSkipped += 1;
      }
      continue;
    }

    // 3. Multi-line continuation of the active resident message
    if (currentMsg) {
      if (MEDIA_OR_DELETED_PATTERNS.some((p) => p.test(trimmed))) {
        systemLinesSkipped += 1;
      } else {
        currentMsg.text += ` ${trimmed}`;
      }
    }
  }

  flushCurrent();

  if (totalLinesMatched === 0) {
    return { messages: [], totalLinesMatched: 0, systemLinesSkipped: 0, error: 'unparseable' };
  }

  return {
    messages: messages.slice(0, MAX_PARSED_MESSAGES),
    totalLinesMatched,
    systemLinesSkipped,
    error: null,
  };
}

/**
 * Backwards-compatible wrapper returning parsed resident messages (capped at 500).
 */
export function parseWhatsAppExport(rawText: string): ParsedWhatsAppMessage[] {
  return parseWhatsAppExportDetailed(rawText).messages;
}

// Built-in realistic Hinglish sample chat for the "Load Sample Chat" button
export const SAMPLE_WHATSAPP_CHAT = `29/09/2026, 08:00 - Greenwood Palms Official: Messages and calls are end-to-end encrypted.
29/09/2026, 08:02 - Secretary removed Old Vendor
29/09/2026, 08:05 - Sharmaji (B-402): Good morning everyone 🙏 Have a blessed Tuesday!
29/09/2026, 08:07 - Rajesh (A-102): Good morning
29/09/2026, 08:12 - Priya (B-301): Lift B firse band hai! Subah se 4th floor pe atki hui hai. Baccho ko school ke liye stair se jana pada.
29/09/2026, 08:14 - Amit (B-604): Yes Lift B is stuck again! 4th time this month. We need to call Johnson Lifts technician now.
29/09/2026, 08:15 - Pooja (B-202): Lift B me koyi fasa to nahi hai na? Please security check karo jaldi.
29/09/2026, 08:18 - Security Main Gate: Guard checked, nobody inside lift B. We turned off power.
29/09/2026, 08:22 - Uncleji (C-501): 🙏🙏 Radhe Radhe
29/09/2026, 08:30 - Sneha (A-302): Water supply in Wing A has completely stopped. Tanki me paani nahi hai kya?
29/09/2026, 08:32 - Rahul (A-404): Same here in A-404, taps are completely dry since 7 AM.
29/09/2026, 08:35 - Neha (A-201): Wing A paani kab aayega please koi batao, office jana hai.
29/09/2026, 08:40 - Secretary: Water pump motor tripped due to voltage drop. Plumber is restarting borehole pump.
29/09/2026, 08:45 - Vikram (C-101): Whose white Swift MH02-BK-4091 is parked in slot C-12? It is blocking my car from taking out.
29/09/2026, 08:48 - Anand (C-204): Ok sorry Vikram removing it in 5 mins.
29/09/2026, 08:55 - Anand (C-204): Removed car now.
29/09/2026, 09:05 - Rohit (B-101): Wing B 1st floor corridor me kisine kachra open phenk diya hai, bohot gandi badbu aa rahi hai.
29/09/2026, 09:07 - Meera (B-103): Agree Rohit, dogs are tearing the garbage bag. Housekeeping ko bolo sweep kare.
29/09/2026, 09:15 - Housekeeping Supervisor: Sweep staff dispatched to B-1 corridor.
29/09/2026, 09:30 - Gupta Uncle (A-501): Corridor tube light near flat A-502 is flickering and wire me sparking ho rahi hai. Fire hazard!
29/09/2026, 09:32 - Sanjay (A-503): Yes I saw the spark near meter box A-502. Very dangerous!
29/09/2026, 09:40 - Dr. Kapoor (C-302): Late night music was playing till 1:30 AM from C-304 yesterday. Patients and elderly cannot sleep.
29/09/2026, 09:42 - Dr. Kapoor (C-302): Please enforce society quiet hours strictly after 10 PM.
29/09/2026, 10:00 - Sangeeta (B-702): Swimming pool water is looking green and cloudy today. Filtration band hai kya?
29/09/2026, 10:15 - Security Guard: Gate 2 barrier sensor not working, visitor cars entering without entry slip.
29/09/2026, 10:30 - Sunita (A-101): Intercom dead since yesterday evening.
29/09/2026, 11:00 - Plumber: Wing A main overhead tank valve opened now. Water restored to all flats.
29/09/2026, 11:05 - Sneha (A-302): Thanks plumber ji, paani aa gaya A wing me.
29/09/2026, 11:20 - Vivek (C-201): Basement 1 parking ramp near exit is very slippery due to oil spill. Scooter skid ho sakti hai.
29/09/2026, 11:45 - Sharmaji (B-402): Anyone knows good AC technician?
29/09/2026, 12:00 - Ritu (B-501): Someone left stray dog feeding bowls on stairs.
29/09/2026, 12:15 - Manoj (C-402): Gym treadmill display is dead.
29/09/2026, 12:30 - Deepak (A-304): Courier guy left parcel at main gate without calling.`;
