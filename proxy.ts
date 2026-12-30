import { NextResponse, type NextRequest } from "next/server";

/**
 * Answers only when addressed as this computer. Being bound to 127.0.0.1 keeps
 * other machines out; this keeps out a web page that points its own name here.
 */
export function proxy(request: NextRequest) {
  const host = (request.headers.get("host") ?? "").replace(/:\d+$/, "");
  if (host !== "127.0.0.1" && host !== "localhost") return new NextResponse("Not found", { status: 404 });
  return NextResponse.next();
}
