import assert from 'node:assert/strict';
import {
  maskPhoneNumbers,
  parseWhatsAppExportDetailed,
  parseWhatsAppTimestamp,
} from '../lib/whatsappParser';

interface FixtureCase {
  name: string;
  run: () => void;
}

const fixtures: FixtureCase[] = [
  {
    name: 'Android 24h format parses timestamp, sender, and text',
    run: () => {
      const input = [
        '29/09/2026, 08:14 - Priya (B-301): Lift B band hai',
        '29/09/2026, 21:05 - Amit (B-604): Still not working',
      ].join('\n');

      const res = parseWhatsAppExportDetailed(input);
      assert.equal(res.error, null);
      assert.equal(res.messages.length, 2);
      assert.equal(res.messages[0].sender, 'Priya (B-301)');
      assert.equal(res.messages[0].text, 'Lift B band hai');
      assert.ok(res.messages[0].isoDate !== null);
      assert.equal(new Date(res.messages[1].isoDate!).getHours(), 21);
    },
  },
  {
    name: 'Android 12h format with a.m./p.m. parses cleanly',
    run: () => {
      const input = [
        '29/09/26, 8:05 a.m. - Sneha (A-302): Pani nahi aa raha',
        '29/09/26, 2:30 p.m. - Plumber: Tank valve opened',
        '09/29/26, 12:15 PM - Guard: Gate fixed',
      ].join('\n');

      const res = parseWhatsAppExportDetailed(input);
      assert.equal(res.error, null);
      assert.equal(res.messages.length, 3);
      assert.equal(new Date(res.messages[0].isoDate!).getHours(), 8);
      assert.equal(new Date(res.messages[1].isoDate!).getHours(), 14);
      assert.equal(new Date(res.messages[2].isoDate!).getMonth(), 8); // September (mm/dd disambiguated)
    },
  },
  {
    name: 'iOS bracket format parses cleanly',
    run: () => {
      const input = [
        '[29/09/26, 8:14:22 AM] Priya (B-301): Lift B stuck on 4th floor',
        '[29/09/26, 9:05:10 PM] Security: Guard checked lift',
      ].join('\n');

      const res = parseWhatsAppExportDetailed(input);
      assert.equal(res.error, null);
      assert.equal(res.messages.length, 2);
      assert.equal(res.messages[0].sender, 'Priya (B-301)');
      assert.equal(new Date(res.messages[1].isoDate!).getHours(), 21);
    },
  },
  {
    name: 'iOS export with invisible chars (BOM, U+200E, U+200F, U+202F) parses cleanly',
    run: () => {
      const input = [
        '\uFEFF\u200E[29/09/26, 8:14:22\u202FAM]\u200F \u200EPriya (B-301): Lift B band hai',
        '\u200E[29/09/26, 11:02:00\u202FPM] Amit (A-101): Water leak near stairs',
      ].join('\n');

      const res = parseWhatsAppExportDetailed(input);
      assert.equal(res.error, null);
      assert.equal(res.messages.length, 2);
      assert.equal(res.messages[0].sender, 'Priya (B-301)');
      assert.equal(res.messages[0].text, 'Lift B band hai');
      assert.equal(new Date(res.messages[1].isoDate!).getHours(), 23);
    },
  },
  {
    name: 'Multi-line messages merge, and system line does not append to prior message',
    run: () => {
      const input = [
        '29/09/2026, 09:00 - Rohit (B-101): Garbage near staircase',
        'please ask housekeeping to clean it',
        '29/09/2026, 09:05 - Amit removed Rahul',
        '29/09/2026, 09:10 - Meera (B-103): Noted',
      ].join('\n');

      const res = parseWhatsAppExportDetailed(input);
      assert.equal(res.error, null);
      assert.equal(res.messages.length, 2);
      assert.equal(
        res.messages[0].text,
        'Garbage near staircase please ask housekeeping to clean it'
      );
      assert.ok(!res.messages[0].text.includes('removed'));
      assert.equal(res.systemLinesSkipped, 1);
    },
  },
  {
    name: 'Resident message containing "removed" is preserved while system event is skipped',
    run: () => {
      const input = [
        '29/09/2026, 08:50 - Secretary removed Old Vendor',
        '29/09/2026, 08:55 - Anand (C-204): Removed car now.',
        '29/09/2026, 08:56 - Vikram (C-101): Thanks, the blockage was removed quickly',
      ].join('\n');

      const res = parseWhatsAppExportDetailed(input);
      assert.equal(res.error, null);
      assert.equal(res.systemLinesSkipped, 1);
      assert.equal(res.messages.length, 2);
      assert.equal(res.messages[0].text, 'Removed car now.');
      assert.equal(res.messages[1].text, 'Thanks, the blockage was removed quickly');
    },
  },
  {
    name: 'Media-omitted and deleted placeholder lines are skipped',
    run: () => {
      const input = [
        '29/09/2026, 10:00 - Group Admin: Messages and calls are end-to-end encrypted.',
        '29/09/2026, 10:01 - Raj (A-101): <Media omitted>',
        '29/09/2026, 10:02 - Raj (A-101): image omitted',
        '29/09/2026, 10:03 - Raj (A-101): This message was deleted',
        '29/09/2026, 10:04 - Raj (A-101): Meter box sparking near A-101',
      ].join('\n');

      const res = parseWhatsAppExportDetailed(input);
      assert.equal(res.error, null);
      assert.equal(res.messages.length, 1);
      assert.equal(res.messages[0].text, 'Meter box sparking near A-101');
      assert.equal(res.systemLinesSkipped, 4);
    },
  },
  {
    name: 'Phone numbers are masked across Indian formats',
    run: () => {
      const masked1 = maskPhoneNumbers('Call plumber at +91 98200 12345 or 9876543210');
      assert.ok(!masked1.includes('12345'));
      assert.ok(!masked1.includes('543210'));

      const masked2 = maskPhoneNumbers('Contact 098200-54321 now');
      assert.ok(!masked2.includes('54321'));

      const res = parseWhatsAppExportDetailed(
        '29/09/2026, 11:00 - Resident: Call guard on +91-98111-22222'
      );
      assert.ok(!res.messages[0].text.includes('22222'));
    },
  },
  {
    name: 'Unparseable plain text returns error "unparseable"',
    run: () => {
      const res = parseWhatsAppExportDetailed('This is just random prose without timestamps.');
      assert.equal(res.error, 'unparseable');
      assert.equal(res.messages.length, 0);
      assert.equal(res.totalLinesMatched, 0);
    },
  },
  {
    name: 'Timestamp parser handles dd/mm default and mm/dd disambiguation',
    run: () => {
      const d1 = parseWhatsAppTimestamp('05/09/2026, 09:30');
      assert.ok(d1);
      assert.equal(d1.getDate(), 5);
      assert.equal(d1.getMonth(), 8); // September

      const d2 = parseWhatsAppTimestamp('09/25/2026, 9:30 p.m.');
      assert.ok(d2);
      assert.equal(d2.getDate(), 25);
      assert.equal(d2.getMonth(), 8); // September
      assert.equal(d2.getHours(), 21);
    },
  },
];

let failed = 0;
console.log(`Running ${fixtures.length} WhatsApp parser test fixtures...\n`);

for (const fixture of fixtures) {
  try {
    fixture.run();
    console.log(`  PASS: ${fixture.name}`);
  } catch (err) {
    failed += 1;
    console.error(`  FAIL: ${fixture.name}`);
    console.error(err);
  }
}

console.log(`\nWhatsApp Parser Tests: ${fixtures.length - failed}/${fixtures.length} passed.`);
if (failed > 0) {
  process.exit(1);
}
