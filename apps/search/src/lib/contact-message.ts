export const CONTACT_TOPIC_MAX = 120;
export const CONTACT_MESSAGE_MAX = 4000;
export const CONTACT_MESSAGE_MIN = 8;
export const CONTACT_NAME_MAX = 80;
export const CONTACT_VISITOR_CONTACT_MAX = 200;

/** Honeypot field name — must stay empty for real submissions */
export const CONTACT_HONEYPOT_FIELD = "company";

export const CONTACT_RATE_WINDOW_MS = 15 * 60 * 1000;
export const CONTACT_RATE_MAX_PER_IP = 5;

export type ContactMessageInput = {
  visitorName: string | null;
  topic: string;
  message: string;
  visitorContact: string | null;
  honeypot: string;
};

export function parseContactMessageBody(body: Record<string, unknown>): ContactMessageInput {
  const visitorName = String(body.visitorName ?? body.name ?? "").trim() || null;
  const topic = String(body.topic ?? "").trim();
  const message = String(body.message ?? "").trim();
  const visitorContact = String(body.visitorContact ?? body.contact ?? "").trim() || null;
  const honeypot = String(body[CONTACT_HONEYPOT_FIELD] ?? "").trim();
  return { visitorName, topic, message, visitorContact, honeypot };
}

export function validateContactMessage(input: ContactMessageInput): string | null {
  if (input.honeypot) {
    return null;
  }
  if (input.visitorName && input.visitorName.length > CONTACT_NAME_MAX) {
    return `稱呼不可超過 ${CONTACT_NAME_MAX} 字`;
  }
  if (!input.topic || input.topic.length < 2) {
    return "請填寫主題（至少 2 字）";
  }
  if (input.topic.length > CONTACT_TOPIC_MAX) {
    return `主題不可超過 ${CONTACT_TOPIC_MAX} 字`;
  }
  if (!input.message || input.message.length < CONTACT_MESSAGE_MIN) {
    return `請填寫訊息（至少 ${CONTACT_MESSAGE_MIN} 字）`;
  }
  if (input.message.length > CONTACT_MESSAGE_MAX) {
    return `訊息不可超過 ${CONTACT_MESSAGE_MAX} 字`;
  }
  if (input.visitorContact && input.visitorContact.length > CONTACT_VISITOR_CONTACT_MAX) {
    return `聯絡方式不可超過 ${CONTACT_VISITOR_CONTACT_MAX} 字`;
  }
  return null;
}

export function isHoneypotSubmission(input: ContactMessageInput): boolean {
  return Boolean(input.honeypot);
}