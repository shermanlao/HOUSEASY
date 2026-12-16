import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import {
  CONTACT_RATE_WINDOW_MS,
  isHoneypotSubmission,
  parseContactMessageBody,
  validateContactMessage,
} from "@/lib/contact-message";
import {
  checkInMemoryContactRateLimit,
  contactRateLimitExceeded,
  countRecentContactMessagesByIp,
} from "@/lib/contact-rate-limit";
import { getClientIp } from "@/lib/visitor-log";

const SUCCESS_BODY = {
  success: true,
  message: "已收到您的留言，我們會盡快跟進。",
};

export async function POST(request: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ success: false, error: "無效的請求" }, { status: 400 });
  }

  const input = parseContactMessageBody(body);

  if (isHoneypotSubmission(input)) {
    return NextResponse.json(SUCCESS_BODY);
  }

  const validationError = validateContactMessage(input);
  if (validationError) {
    return NextResponse.json({ success: false, error: validationError }, { status: 400 });
  }

  const ip = getClientIp(request) ?? "unknown";
  if (ip !== "unknown" && !checkInMemoryContactRateLimit(ip)) {
    return NextResponse.json(
      { success: false, error: "提交過於頻繁，請稍後再試" },
      { status: 429 }
    );
  }

  const since = new Date(Date.now() - CONTACT_RATE_WINDOW_MS);
  if (ip !== "unknown") {
    const recent = await countRecentContactMessagesByIp(prisma, ip, since);
    if (contactRateLimitExceeded(recent)) {
      return NextResponse.json(
        { success: false, error: "提交過於頻繁，請稍後再試" },
        { status: 429 }
      );
    }
  }

  const userAgent = request.headers.get("user-agent")?.slice(0, 500) ?? null;

  await prisma.contactMessage.create({
    data: {
      visitorName: input.visitorName,
      topic: input.topic,
      message: input.message,
      visitorContact: input.visitorContact,
      clientIp: ip === "unknown" ? null : ip,
      userAgent,
    },
  });

  return NextResponse.json(SUCCESS_BODY);
}