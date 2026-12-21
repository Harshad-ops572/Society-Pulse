import { NextRequest, NextResponse } from 'next/server';
import { createUser, getAllUsers, getSettings, updateSettings } from '@/lib/dataStore';
import { getSessionFromRequest } from '@/lib/auth';
import { createUserSchema, settingsUpdateSchema } from '@/lib/validators';
import bcrypt from 'bcryptjs';

export async function GET(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    const settings = await getSettings();
    const users = session?.role === 'admin' ? await getAllUsers() : [];
    return NextResponse.json({ success: true, settings, users });
  } catch (err) {
    console.error('Get settings error:', err);
    return NextResponse.json({ error: 'Failed to retrieve settings' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session || session.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized: Admin role required' }, { status: 403 });
    }

    const body = await req.json();
    const parsed = settingsUpdateSchema.safeParse(body);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return NextResponse.json(
        {
          error: firstIssue?.message || 'Invalid settings payload',
          issues: parsed.error.issues.map((issue) => ({
            path: issue.path.join('.'),
            message: issue.message,
          })),
        },
        { status: 400 }
      );
    }

    const updated = await updateSettings(parsed.data);
    return NextResponse.json({ success: true, settings: updated });
  } catch (err) {
    console.error('Update settings error:', err);
    return NextResponse.json({ error: 'Failed to update settings' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session || session.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized: Admin role required' }, { status: 403 });
    }

    const body = await req.json();
    const parsed = createUserSchema.safeParse(body);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return NextResponse.json(
        { error: firstIssue?.message || 'Invalid member details' },
        { status: 400 }
      );
    }

    const { name, email, password, role, phone } = parsed.data;
    const passwordHash = await bcrypt.hash(password, 10);
    const newUser = await createUser({
      name,
      email,
      passwordHash,
      role,
      phone,
    });

    return NextResponse.json({
      success: true,
      user: {
        _id: newUser._id,
        name: newUser.name,
        email: newUser.email,
        role: newUser.role,
      },
    });
  } catch (err) {
    console.error('Create user error:', err);
    return NextResponse.json({ error: 'Failed to create user' }, { status: 500 });
  }
}
