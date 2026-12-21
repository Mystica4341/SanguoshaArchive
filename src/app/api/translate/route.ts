import { NextResponse } from "next/server";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      text?: string;
      source?: string;
      target?: string;
    };

    const text = (body.text ?? "").trim();
    if (!text) {
      return NextResponse.json({ error: "Không có văn bản để dịch." }, { status: 400 });
    }

    const sl = body.source || "auto";
    const tl = body.target || "vi";

    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(
      sl
    )}&tl=${encodeURIComponent(tl)}&dt=t&q=${encodeURIComponent(text.slice(0, 4500))}`;

    const res = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0",
      },
    });

    if (!res.ok) {
      return NextResponse.json(
        { error: "Dịch vụ dịch tạm thời không phản hồi." },
        { status: 502 }
      );
    }

    const data = (await res.json()) as Array<Array<[string, string]>>;
    const translated = (data?.[0] ?? [])
      .map((chunk) => chunk?.[0] ?? "")
      .join("")
      .trim();

    return NextResponse.json({ translated });
  } catch {
    return NextResponse.json(
      { error: "Không thể dịch văn bản lúc này." },
      { status: 500 }
    );
  }
}
