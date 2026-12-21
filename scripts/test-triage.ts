import { triageComplaint } from '../lib/ai';
import { ComplaintCategory, IComplaint } from '../types';

interface TriageTestCase {
  name: string;
  tag: 'standard' | 'misspelling' | 'mixed-script' | 'sarcasm' | 'chatter';
  text: string;
  wing: string;
  flat: string;
  area: string;
  expectedCategory: ComplaintCategory;
  expectSafety?: boolean;
}

const testSamples: TriageTestCase[] = [
  // Standard Hinglish
  { name: 'Electrical Sparking', tag: 'standard', text: 'Wing B meter box se continuous sparks nikal rahe hain aur plastic jalne ki smell aa rahi hai!', wing: 'B', flat: 'B-101', area: 'Ground Floor Meter Room', expectedCategory: 'electrical', expectSafety: true },
  { name: 'Lift Breakdown', tag: 'standard', text: 'Lift B band hai subah se, elderly people staircase nahi chadh sakte.', wing: 'B', flat: 'B-702', area: 'Wing B Elevator', expectedCategory: 'lift' },
  { name: 'Lift Duplicate', tag: 'standard', text: 'Lift B nahi chal rahi hai, ground floor par atki hai.', wing: 'B', flat: 'B-404', area: 'Wing B Elevator', expectedCategory: 'lift' },
  { name: 'Water Outage', tag: 'standard', text: 'Wing A me subah se nalke sukhe hain, pani kab aayega tanker mangwao!', wing: 'A', flat: 'A-201', area: 'Wing A Line', expectedCategory: 'water' },
  { name: 'Staircase Garbage', tag: 'standard', text: 'Corridor cleaning nahi hui 3 din se, kachra pada hai B wing staircase pe badbu aa rahi hai.', wing: 'B', flat: 'B-302', area: 'Wing B 3rd Floor Stairs', expectedCategory: 'cleaning' },
  { name: 'Parking Obstruction', tag: 'standard', text: 'Basement parking slot B-12 me koi unknown car park kar gaya hai, meri gaadi bahar khadi hai.', wing: 'B', flat: 'B-104', area: 'Basement Parking', expectedCategory: 'parking' },
  { name: 'Late Night Noise', tag: 'standard', text: 'Flat 402 se bahut tej music aur shor ho raha hai raat ko 1 baje tak.', wing: 'A', flat: 'A-401', area: '4th Floor Corridor', expectedCategory: 'noise' },
  { name: 'Broken Security Lock', tag: 'standard', text: 'Terrace door ka lock toota hua hai, security guard ko bola par koi sun nahi raha.', wing: 'C', flat: 'C-801', area: 'Terrace Gate', expectedCategory: 'security' },
  { name: 'Water Seepage', tag: 'standard', text: 'Terrace tanki se pani tapak raha hai continuous aur ceiling me seepage ho rahi hai.', wing: 'C', flat: 'C-702', area: 'Terrace Line', expectedCategory: 'water' },
  { name: 'Playground Damage', tag: 'standard', text: 'Garden me bacchon ka jhoola toota hua hai, kisi bacche ko chot lag sakti hai.', wing: 'D', flat: 'D-101', area: 'Children Play Area', expectedCategory: 'other', expectSafety: true },

  // Misspellings
  { name: 'Misspelled elevator', tag: 'misspelling', text: 'B wing elivator bnd hai subah se plz check', wing: 'B', flat: 'B-202', area: 'Wing B Lobby', expectedCategory: 'lift' },
  { name: 'Misspelled water', tag: 'misspelling', text: 'paani nai aa raha kal shaam se A wing me', wing: 'A', flat: 'A-305', area: '', expectedCategory: 'water' },
  { name: 'Misspelled electrical spark', tag: 'misspelling', text: '3rd floor corridor me bijlee ki tarr se spakring ho rhi', wing: 'C', flat: 'C-301', area: '3rd Floor Corridor', expectedCategory: 'electrical', expectSafety: true },
  { name: 'Misspelled water panni', tag: 'misspelling', text: 'bathroom pipe se panni leak ho raha hai', wing: 'D', flat: 'D-204', area: '', expectedCategory: 'water' },

  // Mixed scripts (Devanagari + English/Roman)
  { name: 'Mixed Hindi+English Lift', tag: 'mixed-script', text: 'Tower B की लिफ्ट 4th floor पे stuck है, कोई अंदर फंसा है!', wing: 'B', flat: 'B-401', area: 'Wing B Elevator', expectedCategory: 'lift', expectSafety: true },
  { name: 'Mixed Hindi+English Water', tag: 'mixed-script', text: 'सुबह से पानी nahi aa raha in flat A-102', wing: 'A', flat: 'A-102', area: '', expectedCategory: 'water' },
  { name: 'Mixed Hindi+English Cleaning', tag: 'mixed-script', text: '3rd floor lobby में बहुत कचरा पड़ा है, housekeeping भेजें', wing: 'C', flat: 'C-302', area: '3rd Floor Lobby', expectedCategory: 'cleaning' },
  { name: 'Mixed Hindi+English Security', tag: 'mixed-script', text: 'Main gate का ताला broken है, सुरक्षा concern hai', wing: 'A', flat: 'A-101', area: 'Main Gate', expectedCategory: 'security' },

  // Sarcasm
  { name: 'Sarcastic lift outage', tag: 'sarcasm', text: 'Wah kya amazing service hai, 3 din se lift band hai aur hum gym ke bina stairs chadh rahe hain', wing: 'B', flat: 'B-601', area: 'Wing B Lift', expectedCategory: 'lift' },
  { name: 'Sarcastic water outage', tag: 'sarcasm', text: 'Great job committee, subah se pani nahi aa raha aur tanker ka koi ata pata nahi', wing: 'A', flat: 'A-504', area: '', expectedCategory: 'water' },

  // Non-complaint chatter
  { name: 'Good morning greeting', tag: 'chatter', text: 'Good morning everyone! Have a blessed day', wing: 'A', flat: 'A-101', area: '', expectedCategory: 'other' },
  { name: 'Festival wish', tag: 'chatter', text: 'Happy Diwali to all society residents', wing: 'C', flat: 'C-201', area: '', expectedCategory: 'other' },
  { name: 'Short acknowledgment', tag: 'chatter', text: 'Ok noted', wing: 'A', flat: 'A-001', area: '', expectedCategory: 'other' },
  { name: 'Thanks reply', tag: 'chatter', text: 'Thank you so much ji', wing: 'D', flat: 'D-404', area: '', expectedCategory: 'other' },
];

async function runTests() {
  console.log(`Testing AI Triage across ${testSamples.length} English/Hindi/Hinglish cases...\n`);

  const existingComplaintsMock: IComplaint[] = [
    {
      complaintId: 'SP-2026-0002',
      originalText: 'Lift B band hai subah se',
      translatedText: 'Lift B broken since morning',
      language: 'hinglish',
      summary: 'Wing B elevator breakdown',
      category: 'lift',
      urgency: 'high',
      urgencyScore: 84,
      urgencyReason: 'Elevator breakdown',
      isSafetyRisk: false,
      status: 'assigned',
      wing: 'B',
      flatNumber: 'B-702',
      commonArea: 'Wing B Elevator',
      residentName: 'Kavita Joshi',
      reportCount: 1,
      duplicateOf: null,
      needsManualTriage: false,
      aiOverridden: false,
      slaDueAt: new Date(),
      timeline: [],
      internalNotes: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ];

  const categoryStats = new Map<ComplaintCategory, { total: number; correct: number }>();
  let totalCorrect = 0;

  for (let i = 0; i < testSamples.length; i++) {
    const sample = testSamples[i];
    const result = await triageComplaint(
      sample.text,
      sample.wing,
      sample.flat,
      sample.area,
      existingComplaintsMock
    );

    const catMatched = result.category === sample.expectedCategory;
    if (catMatched) totalCorrect++;

    const current = categoryStats.get(sample.expectedCategory) || { total: 0, correct: 0 };
    current.total += 1;
    if (catMatched) current.correct += 1;
    categoryStats.set(sample.expectedCategory, current);

    const safetyNote =
      sample.expectSafety !== undefined
        ? result.isSafetyRisk === sample.expectSafety
          ? ' [safety OK]'
          : ` [safety MISMATCH: got ${result.isSafetyRisk}]`
        : '';

    console.log(
      `[${i + 1}/${testSamples.length}] (${sample.tag}) ${catMatched ? 'PASS' : 'FAIL'} ${sample.name}: expected=${sample.expectedCategory}, got=${result.category}, conf=${result.confidence}, source=${result.aiSource || 'unknown'}${safetyNote}`
    );
  }

  console.log('\nAccuracy by Category:');
  for (const [cat, stat] of categoryStats.entries()) {
    const pct = Math.round((stat.correct / stat.total) * 100);
    console.log(`  - ${cat.padEnd(11)} ${stat.correct}/${stat.total} (${pct}%)`);
  }

  const overallPct = Math.round((totalCorrect / testSamples.length) * 100);
  console.log(`\nOverall Category Accuracy: ${totalCorrect}/${testSamples.length} (${overallPct}%)`);
}

runTests()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error('Test error:', e);
    process.exit(1);
  });
