import { NextResponse } from "next/server";
import { buildOpenApiSpec } from "@/lib/openapi-spec";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const spec = buildOpenApiSpec(url.origin);
  const wantDownload = url.searchParams.get("download") === "1";

  const headers: Record<string, string> = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  };

  if (wantDownload) {
    headers["Content-Disposition"] =
      'attachment; filename="sanguosha-archive-openapi.json"';
  }

  return new NextResponse(JSON.stringify(spec, null, 2), {
    status: 200,
    headers,
  });
}
