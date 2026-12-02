import { NextRequest, NextResponse } from "next/server";

export function middleware(request: NextRequest) {
  const host = request.headers.get("host") ?? "";
  if (host.split(":")[0] !== "localhost") return NextResponse.next();

  const port = host.split(":")[1];
  const origin = `http://127.0.0.1${port ? `:${port}` : ""}`;
  const location = `${origin}${request.nextUrl.pathname}${request.nextUrl.search}`;
  const response = new NextResponse(null, { status: 307 });
  response.headers.set("Location", location);
  return response;
}
