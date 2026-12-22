import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { getUserByEmail } from '@/lib/dataStore';
import { loginSchema } from '@/lib/validators';
import { setAuthCookie, signToken } from '@/lib/auth';
import { readJsonBody } from '@/lib/http';
import { checkRateLimitDurable, getClientIp, rateLimitExceededResponse } from '@/lib/rateLimit';

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const ipRl = await checkRateLimitDurable('login_ip', ip, 10, 60 * 1000);
    if (!ipRl.allowed) {
      return rateLimitExceededResponse(
        ipRl,
        'Too many login attempts. Please wait before trying again.'
      );
    }

    const bodyResult = await readJsonBody(req, 4 * 1024);
    if (!bodyResult.ok) return bodyResult.response;
    const parsed = loginSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid input', details: parsed.error.issues },
        { status: 400 }
      );
    }

    const { email, password } = parsed.data;
    const normalizedEmail = email.trim().toLowerCase();
    const emailRl = await checkRateLimitDurable('login_email', normalizedEmail, 5, 5 * 60 * 1000);
    if (!emailRl.allowed) {
      return rateLimitExceededResponse(
        emailRl,
        'Too many login attempts for this account. Please wait a few minutes.'
      );
    }

    const user = await getUserByEmail(normalizedEmail);
    if (!user) {
      return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 });
    }

    const matches = await bcrypt.compare(password, user.passwordHash);
    if (!matches) {
      return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 });
    }

    const token = signToken({
      userId: user._id || user.email,
      name: user.name,
      email: user.email,
      role: user.role,
    });

    const res = NextResponse.json({
      success: true,
      user: {
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });

    setAuthCookie(res, token);
    return res;
  } catch (err) {
    console.error('Login error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
