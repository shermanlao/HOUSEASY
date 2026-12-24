import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { pickWhatsAppFromNameCardImageBuffer } from "@/lib/name-card-ocr";
import { resolveTesseractNodeWorkerPath } from "@/lib/tesseract-node-paths";

export const dynamic = "force-dynamic";

const CHERIE_FIXTURE = path.join(
  process.cwd(),
  "src",
  "lib",
  "fixtures",
  "agent-namecard-cherrie.jpg"
);

/** Built-server smoke: enabled only when OCR_SMOKE_ROUTE=1 (tests / preview diagnostics). */
export async function GET() {
  if (process.env.OCR_SMOKE_ROUTE !== "1") {
    return NextResponse.json({ error: "disabled" }, { status: 404 });
  }

  const workerPath = resolveTesseractNodeWorkerPath();
  const imageBuffer = await readFile(CHERIE_FIXTURE);
  const whatsapp = await pickWhatsAppFromNameCardImageBuffer(imageBuffer);

  return NextResponse.json({
    ok: true,
    workerPath,
    fixture: "agent-namecard-cherrie.jpg",
    whatsapp,
  });
}