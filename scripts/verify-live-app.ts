import fetch from 'node-fetch';

const BASE_URL = 'http://localhost:3000';

interface VerificationResult {
  check: string;
  passed: boolean;
  details: string;
}

const results: VerificationResult[] = [];

function record(check: string, passed: boolean, details: string) {
  results.push({ check, passed, details });
  console.log(`${passed ? '✅ PASS' : '❌ FAIL'}: ${check} - ${details}`);
}

interface PublicStatsResponse {
  activeIssues?: number;
  countsByCategory?: Record<string, number>;
}

interface ComplaintSummary {
  complaintId: string;
  status: string;
  resolvedAt?: string | null;
  timeline?: unknown[];
}

interface ComplaintsResponse {
  complaints?: ComplaintSummary[];
}

interface SingleComplaintResponse {
  complaint?: ComplaintSummary;
}

interface ChatTriageResponse {
  tickets?: Array<{ title: string; urgency: string }>;
  stats?: { totalMessages: number; ticketsCount: number };
}

async function runLiveVerification() {
  console.log('🚀 Starting Live App Verification against ' + BASE_URL);

  try {
    // 1. Check Public Stats API
    console.log('\n--- Checking Public Stats API ---');
    const statsRes = await fetch(`${BASE_URL}/api/public/stats`);
    if (!statsRes.ok) {
      record('Public Stats API', false, `Status ${statsRes.status}`);
    } else {
      const stats = (await statsRes.json()) as PublicStatsResponse;
      const catSum = Object.values(stats.countsByCategory || {}).reduce<number>(
        (a, b) => a + b,
        0
      );
      const activeMatch = stats.activeIssues === catSum;
      record(
        'Public Stats Active Issues Consistency',
        activeMatch,
        `activeIssues=${stats.activeIssues}, sumOfCategories=${catSum}`
      );
    }

    // 2. Test Admin Login
    console.log('\n--- Checking Admin Login ---');
    const adminPassword = process.env.SEED_ADMIN_PASSWORD;
    if (!adminPassword) {
      throw new Error('SEED_ADMIN_PASSWORD environment variable is required to run verify-live-app.ts');
    }
    const loginRes = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'admin@society.org',
        password: adminPassword,
      }),
    });

    let authCookie = '';
    if (!loginRes.ok) {
      record('Admin Login', false, `Status ${loginRes.status}`);
    } else {
      const setCookie = loginRes.headers.get('set-cookie');
      authCookie = setCookie ? setCookie.split(';')[0] : '';
      record('Admin Login', true, `Successfully logged in as admin. Cookie: ${authCookie.slice(0, 20)}...`);
    }

    // 3. Fetch Active Complaints
    console.log('\n--- Checking Active Complaints ---');
    const activeRes = await fetch(`${BASE_URL}/api/complaints?scope=active`, {
      headers: { Cookie: authCookie },
    });
    const activeData = (await activeRes.json()) as ComplaintsResponse;
    const activeList = activeData.complaints || [];
    record(
      'Active Complaints Query',
      activeRes.ok && Array.isArray(activeList),
      `Found ${activeList.length} active complaints`
    );

    if (activeList.length > 0) {
      const targetComplaint = activeList[0];
      const targetId = targetComplaint.complaintId;
      const originalStatus = targetComplaint.status;
      console.log(`\n--- Testing Resolution & Optimistic Flow on Ticket: ${targetId} (Status: ${originalStatus}) ---`);

      // 4. Mark Ticket as Resolved
      const resolveRes = await fetch(`${BASE_URL}/api/complaints/${targetId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: authCookie,
        },
        body: JSON.stringify({
          status: 'resolved',
          timelineNote: 'Verified resolution via automated verification test',
        }),
      });
      const resolveData = (await resolveRes.json()) as SingleComplaintResponse;
      record(
        'PATCH Status to Resolved',
        resolveRes.ok && resolveData.complaint?.status === 'resolved',
        `Response status: ${resolveRes.status}, ticket status: ${resolveData.complaint?.status}, resolvedAt: ${resolveData.complaint?.resolvedAt}`
      );

      // 5. Verify Ticket is REMOVED from Active Queries
      const postResolveActiveRes = await fetch(`${BASE_URL}/api/complaints?scope=active`, {
        headers: { Cookie: authCookie },
      });
      const postResolveActiveData = (await postResolveActiveRes.json()) as ComplaintsResponse;
      const isInActive = (postResolveActiveData.complaints || []).some(
        (c) => c.complaintId === targetId
      );
      record(
        'Resolved Ticket Excluded from Active Queue',
        !isInActive,
        `Target ticket ${targetId} is absent from active queue: ${!isInActive}`
      );

      // 6. Verify Ticket APPEARS in Resolved Tab Queries
      const resolvedRes = await fetch(`${BASE_URL}/api/complaints?scope=resolved`, {
        headers: { Cookie: authCookie },
      });
      const resolvedData = (await resolvedRes.json()) as ComplaintsResponse;
      const isInResolved = (resolvedData.complaints || []).some(
        (c) => c.complaintId === targetId
      );
      record(
        'Resolved Ticket Present in Resolved Tab Query',
        isInResolved,
        `Target ticket ${targetId} is present in resolved query: ${isInResolved}`
      );

      // 7. Verify Track Page still loads the resolved ticket
      const trackRes = await fetch(`${BASE_URL}/api/complaints/${targetId}`);
      const trackData = (await trackRes.json()) as SingleComplaintResponse;
      const trackStatus = trackData.complaint?.status;
      record(
        'Track Page / Public API Finds Resolved Ticket',
        trackRes.ok && trackStatus === 'resolved',
        `Track API returned status=${trackStatus}, timeline length=${trackData.complaint?.timeline?.length}`
      );

      // 8. Reopen Ticket (or Undo) to restore active queue
      console.log(`\n--- Restoring Ticket: ${targetId} ---`);
      const reopenRes = await fetch(`${BASE_URL}/api/complaints/${targetId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: authCookie,
        },
        body: JSON.stringify({
          status: originalStatus,
          timelineNote: 'Restored original status after test',
        }),
      });
      const reopenData = (await reopenRes.json()) as SingleComplaintResponse;
      record(
        'Restore / Reopen Ticket to Active Queue',
        reopenRes.ok && reopenData.complaint?.status === originalStatus,
        `Ticket restored to ${reopenData.complaint?.status}`
      );
    }

    // 9. Test Public Chat Triage Endpoint
    console.log('\n--- Testing Public Chat Triage API (POST /api/public/chat-triage) ---');
    const sampleChat = `10:14 AM - Sharma (A-402): Lift 2 in Tower A is stuck on 4th floor with doors open! Please check immediately.
10:16 AM - Verma (A-801): Yes, lift button not responding.
10:22 AM - Gupta (B-204): Water seepage in master bedroom ceiling again from flat above.`;

    const triageRes = await fetch(`${BASE_URL}/api/public/chat-triage`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-forwarded-for': '203.0.113.195',
      },
      body: JSON.stringify({ text: sampleChat, isSample: true }),
    });

    if (!triageRes.ok) {
      record('Public Chat Triage API', false, `Status ${triageRes.status}`);
    } else {
      const triageData = (await triageRes.json()) as ChatTriageResponse;
      const tickets = triageData.tickets || [];
      const hasTickets = tickets.length > 0;
      const countMatch = typeof triageData.stats?.totalMessages === 'number' && typeof triageData.stats?.ticketsCount === 'number';
      record(
        'Public Chat Triage API Processing',
        hasTickets && countMatch,
        `Extracted ${triageData.stats?.ticketsCount} tickets from ${triageData.stats?.totalMessages} messages. Top ticket: "${tickets[0]?.title}" (${tickets[0]?.urgency})`
      );
    }

    // 10. Test Rate Limiting on Chat Triage
    console.log('\n--- Testing Rate Limiting on Chat Triage ---');
    const testRateIp = '203.0.113.200';
    const makeTriageReq = () =>
      fetch(`${BASE_URL}/api/public/chat-triage`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-forwarded-for': testRateIp,
        },
        body: JSON.stringify({ text: 'A-101: Test rate limit msg' }),
      });

    // Make 4 rapid requests to trigger 3 req/min cap
    const [r1, r2, r3, r4] = await Promise.all([
      makeTriageReq(),
      makeTriageReq(),
      makeTriageReq(),
      makeTriageReq(),
    ]);
    const statuses = [r1.status, r2.status, r3.status, r4.status];
    const anyRateLimited = statuses.includes(429);
    record(
      'Chat Triage Rate Limiting (Strict 3 req/min)',
      anyRateLimited,
      `Responses: [${statuses.join(', ')}] - 429 correctly triggered: ${anyRateLimited}`
    );

    // 11. Test Demo Role 403 on Data Management
    console.log('\n--- Testing Demo Role Access Restrictions ---');
    // Login as demo
    const demoLoginRes = await fetch(`${BASE_URL}/api/auth/demo-login`, { method: 'POST' });
    const demoCookie = demoLoginRes.headers.get('set-cookie')?.split(';')[0] || '';
    const demoDeleteRes = await fetch(`${BASE_URL}/api/admin/data-management`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: demoCookie,
      },
      body: JSON.stringify({
        action: 'delete_demo',
      }),
    });
    record(
      'Demo Role Blocked with 403 on Data Management',
      demoDeleteRes.status === 403,
      `Demo POST /api/admin/data-management returned status ${demoDeleteRes.status}`
    );

    console.log('\n=======================================');
    console.log(`Live Verification Finished: ${results.filter(r => r.passed).length} / ${results.length} checks PASSED.`);
    console.log('=======================================\n');
  } catch (err) {
    console.error('Live verification error:', err);
  }
}

runLiveVerification();
