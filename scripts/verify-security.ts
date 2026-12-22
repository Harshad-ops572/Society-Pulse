import { NextRequest } from 'next/server';

type CheckResult = { name: string; passed: boolean; detail: string };
const results: CheckResult[] = [];

function record(name: string, passed: boolean, detail: string) {
  results.push({ name, passed, detail });
  console.log(`${passed ? 'PASS' : 'FAIL'}: ${name} — ${detail}`);
}

function makeRequest(url: string, init?: { method?: string; headers?: Record<string, string>; body?: string }) {
  return new NextRequest(url, init);
}

async function run() {
  console.log('Running SocietyPulse security smoke tests...\n');

  const envMap = process.env as Record<string, string | undefined>;
  const origNodeEnv = envMap.NODE_ENV;
  const origNextAuthSecret = envMap.NEXTAUTH_SECRET;
  const origCronSecret = envMap.CRON_SECRET;
  const origVercel = envMap.VERCEL;

  const tempSecret = 'test-only-jwt-secret-that-is-longer-than-32-chars!!';
  envMap.NEXTAUTH_SECRET = tempSecret;

  const { signToken } = await import('../lib/auth');
  const { getJwtSecret } = await import('../lib/env');
  const { getClientIp } = await import('../lib/rateLimit');
  const { readJsonBody } = await import('../lib/http');
  const { GET: getComplaints } = await import('../app/api/complaints/route');
  const { GET: getDigest } = await import('../app/api/digest/route');
  const { GET: getStats } = await import('../app/api/stats/route');
  const { GET: getExport } = await import('../app/api/export/route');
  const { GET: getDataMgmt, POST: postDataMgmt } = await import('../app/api/admin/data-management/route');
  const { POST: postResetDemo } = await import('../app/api/admin/reset-demo/route');
  const { PATCH: patchSettings } = await import('../app/api/settings/route');
  const { POST: postUndoImport } = await import('../app/api/import/undo/route');
  const { GET: cronDigest } = await import('../app/api/cron/digest/route');
  const { GET: cronEscalate } = await import('../app/api/cron/escalate/route');
  const { POST: cronCleanup } = await import('../app/api/cron/cleanup/route');
  const { GET: cronResetDemo } = await import('../app/api/cron/reset-demo/route');

  try {
    // 1. Unauthenticated access to protected APIs -> 401
    const unauthChecks: Array<[string, Response]> = [
      ['GET /api/complaints (unauth)', await getComplaints(makeRequest('http://localhost/api/complaints'))],
      ['GET /api/digest (unauth)', await getDigest(makeRequest('http://localhost/api/digest'))],
      ['GET /api/stats (unauth)', await getStats(makeRequest('http://localhost/api/stats'))],
      ['GET /api/export (unauth)', await getExport(makeRequest('http://localhost/api/export'))],
      ['GET /api/admin/data-management (unauth)', await getDataMgmt(makeRequest('http://localhost/api/admin/data-management'))],
      ['POST /api/admin/reset-demo (unauth)', await postResetDemo(makeRequest('http://localhost/api/admin/reset-demo', { method: 'POST' }))],
      ['PATCH /api/settings (unauth)', await patchSettings(makeRequest('http://localhost/api/settings', { method: 'PATCH' }))],
      ['POST /api/import/undo (unauth)', await postUndoImport(makeRequest('http://localhost/api/import/undo', { method: 'POST' }))],
    ];

    for (const [label, res] of unauthChecks) {
      record(label, res.status === 401, `status=${res.status} (expected 401)`);
    }

    // 2. Member role blocked from /api/admin/* and settings mutations -> 403
    const memberToken = signToken({
      userId: 'member-1',
      name: 'Committee Member',
      email: 'member@society.org',
      role: 'member',
    });
    const memberHeaders = { Cookie: `society_token=${memberToken}` };

    const memberChecks: Array<[string, Response]> = [
      ['GET /api/admin/data-management (member)', await getDataMgmt(makeRequest('http://localhost/api/admin/data-management', { headers: memberHeaders }))],
      ['POST /api/admin/data-management (member)', await postDataMgmt(makeRequest('http://localhost/api/admin/data-management', { method: 'POST', headers: memberHeaders, body: '{}' }))],
      ['POST /api/admin/reset-demo (member)', await postResetDemo(makeRequest('http://localhost/api/admin/reset-demo', { method: 'POST', headers: memberHeaders }))],
      ['PATCH /api/settings (member)', await patchSettings(makeRequest('http://localhost/api/settings', { method: 'PATCH', headers: memberHeaders, body: '{}' }))],
    ];

    for (const [label, res] of memberChecks) {
      record(label, res.status === 403, `status=${res.status} (expected 403)`);
    }

    // 3. Demo role blocked from raw CSV export and import undo -> 403
    const demoToken = signToken({
      userId: 'demo-1',
      name: 'Demo Evaluator',
      email: 'demo@societypulse.app',
      role: 'demo',
    });
    const demoHeaders = { Cookie: `society_token=${demoToken}` };
    const demoExportRes = await getExport(makeRequest('http://localhost/api/export', { headers: demoHeaders }));
    record('GET /api/export (demo)', demoExportRes.status === 403, `status=${demoExportRes.status} (expected 403)`);
    const demoUndoRes = await postUndoImport(makeRequest('http://localhost/api/import/undo', { method: 'POST', headers: demoHeaders, body: '{}' }));
    record('POST /api/import/undo (demo)', demoUndoRes.status === 403, `status=${demoUndoRes.status} (expected 403)`);

    // 4. Cron routes fail closed with 503 when CRON_SECRET is unset
    delete envMap.CRON_SECRET;
    const cronUnsetChecks: Array<[string, Response]> = [
      ['GET /api/cron/digest (no CRON_SECRET)', await cronDigest(makeRequest('http://localhost/api/cron/digest'))],
      ['GET /api/cron/escalate (no CRON_SECRET)', await cronEscalate(makeRequest('http://localhost/api/cron/escalate'))],
      ['POST /api/cron/cleanup (no CRON_SECRET)', await cronCleanup(makeRequest('http://localhost/api/cron/cleanup', { method: 'POST' }))],
      ['GET /api/cron/reset-demo (no CRON_SECRET)', await cronResetDemo(makeRequest('http://localhost/api/cron/reset-demo'))],
    ];
    for (const [label, res] of cronUnsetChecks) {
      record(label, res.status === 503, `status=${res.status} (expected 503)`);
    }

    // 5. Cron routes reject wrong/missing header with 401 when CRON_SECRET is set
    envMap.CRON_SECRET = 'valid-test-cron-secret-value';
    const cronWrongRes = await cronDigest(
      makeRequest('http://localhost/api/cron/digest', {
        headers: { Authorization: 'Bearer wrong-secret' },
      })
    );
    record('GET /api/cron/digest (wrong secret)', cronWrongRes.status === 401, `status=${cronWrongRes.status} (expected 401)`);

    // 6. Query-param secret is rejected with 401
    const cronQueryRes = await cronDigest(
      makeRequest('http://localhost/api/cron/digest?secret=valid-test-cron-secret-value')
    );
    record('GET /api/cron/digest (query secret ignored)', cronQueryRes.status === 401, `status=${cronQueryRes.status} (expected 401)`);

    // 7. Production refuses to sign JWT with missing or short NEXTAUTH_SECRET
    envMap.NODE_ENV = 'production';
    delete envMap.NEXTAUTH_SECRET;
    let threwWhenUnset = false;
    try {
      getJwtSecret();
    } catch {
      threwWhenUnset = true;
    }
    record('Production getJwtSecret throws when unset', threwWhenUnset, threwWhenUnset ? 'threw as expected' : 'did NOT throw');

    envMap.NEXTAUTH_SECRET = 'too-short-secret';
    let threwWhenShort = false;
    try {
      signToken({ userId: 'x', name: 'X', email: 'x@x.com', role: 'admin' });
    } catch {
      threwWhenShort = true;
    }
    record('Production signToken throws when secret < 32 chars', threwWhenShort, threwWhenShort ? 'threw as expected' : 'did NOT throw');

    // 8. getClientIp ignores spoofed x-forwarded-for outside Vercel
    delete envMap.VERCEL;
    const spoofIp = getClientIp(
      makeRequest('http://localhost/api/track', {
        headers: { 'x-forwarded-for': '203.0.113.9, 10.0.0.1' },
      })
    );
    record('getClientIp ignores XFF outside Vercel', spoofIp === '127.0.0.1', `ip=${spoofIp}`);

    envMap.VERCEL = '1';
    const vercelIp = getClientIp(
      makeRequest('http://localhost/api/track', {
        headers: { 'x-forwarded-for': '203.0.113.9, 10.0.0.1' },
      })
    );
    record('getClientIp takes first XFF entry on Vercel', vercelIp === '203.0.113.9', `ip=${vercelIp}`);

    // 9. readJsonBody rejects oversized payloads with 413
    const bigBody = JSON.stringify({ data: 'a'.repeat(5000) });
    const bigRes = await readJsonBody(
      makeRequest('http://localhost/api/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: bigBody,
      }),
      4096
    );
    record(
      'readJsonBody rejects oversized JSON with 413',
      !bigRes.ok && bigRes.response.status === 413,
      bigRes.ok ? 'unexpectedly accepted' : `status=${bigRes.response.status}`
    );
  } finally {
    envMap.NODE_ENV = origNodeEnv;
    envMap.NEXTAUTH_SECRET = origNextAuthSecret;
    envMap.CRON_SECRET = origCronSecret;
    envMap.VERCEL = origVercel;
  }

  const passed = results.filter((r) => r.passed).length;
  console.log(`\nSecurity smoke tests: ${passed}/${results.length} passed.`);
  if (passed !== results.length) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error('Security smoke test runner failed:', err);
  process.exit(1);
});
