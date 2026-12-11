import { NextResponse } from 'next/server';
import { promises as fs } from 'fs';
import path from 'path';

export const dynamic = 'force-dynamic';

const APK_CANDIDATES = [
  path.join(process.cwd(), 'public', 'downloads', 'EduTrack.apk'),
  path.join(
    process.cwd(),
    'mobile',
    'app',
    'build',
    'outputs',
    'apk',
    'release',
    'app-release.apk'
  ),
  path.join(
    process.cwd(),
    'mobile',
    'app',
    'build',
    'outputs',
    'apk',
    'debug',
    'app-debug.apk'
  ),
];

export async function GET() {
  for (const apkPath of APK_CANDIDATES) {
    try {
      const fileBuffer = await fs.readFile(apkPath);
      return new NextResponse(fileBuffer, {
        status: 200,
        headers: {
          'Content-Type': 'application/vnd.android.package-archive',
          'Content-Disposition': 'attachment; filename="EduTrack.apk"',
          'Content-Length': fileBuffer.byteLength.toString(),
          'Cache-Control': 'no-store',
        },
      });
    } catch {
      // Try next candidate path
    }
  }

  return NextResponse.json(
    { error: 'EduTrack APK file not found on the server.' },
    { status: 404 }
  );
}
