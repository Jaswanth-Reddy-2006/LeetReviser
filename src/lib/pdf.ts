import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type { ProblemRecord } from "./types";

const PAGE_WIDTH = 595.28; // A4
const PAGE_HEIGHT = 841.89;
const MARGIN_X = 42;
const MARGIN_TOP = 46;
const MARGIN_BOTTOM = 44;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2;

export function sanitizePdfText(input: string): string {
  return (input || "")
    .replace(/\u00C2\u00A0/g, " ")
    .replace(/\u00A0/g, " ")
    .replace(/\u00C2/g, " ")
    .replace(/\r\n/g, "\n")
    .replace(/\t/g, "  ")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2192/g, "->")
    .replace(/\u00D7/g, "x")
    .replace(/\u2022/g, "*")
    .replace(/[^\x0A\x20-\x7E]/g, "?");
}

interface ParsedDescription {
  summary: string;
  examples: string[];
  constraints: string[];
}

export function parseProblemDescription(rawDescription: string): ParsedDescription {
  const clean = sanitizePdfText(rawDescription).trim();
  if (!clean) {
    return { summary: "", examples: [], constraints: [] };
  }

  // Split out Follow-up if present at the very end
  const followUpIdx = clean.search(/\n\s*Follow-up:/i);
  const mainBody = followUpIdx >= 0 ? clean.slice(0, followUpIdx).trim() : clean;

  const constraintsIdx = mainBody.search(/(?:^|\n)\s*Constraints:\s*/i);
  const beforeConstraints =
    constraintsIdx >= 0 ? mainBody.slice(0, constraintsIdx).trim() : mainBody;
  const constraintsRaw =
    constraintsIdx >= 0
      ? mainBody.slice(constraintsIdx).replace(/^(?:^|\n)\s*Constraints:\s*/i, "").trim()
      : "";

  const firstExampleIdx = beforeConstraints.search(/(?:^|\n)\s*Example\s+\d+\s*:/i);
  const summary =
    firstExampleIdx >= 0
      ? beforeConstraints.slice(0, firstExampleIdx).trim()
      : beforeConstraints;
  const examplesRaw =
    firstExampleIdx >= 0 ? beforeConstraints.slice(firstExampleIdx).trim() : "";

  const examples: string[] = [];
  if (examplesRaw) {
    const parts = examplesRaw.split(/(?=(?:^|\n)\s*Example\s+\d+\s*:)/i);
    for (const part of parts) {
      const trimmed = part.trim();
      if (trimmed) examples.push(trimmed);
    }
  }

  const constraints: string[] = [];
  if (constraintsRaw) {
    for (const line of constraintsRaw.split("\n")) {
      const trimmed = line.replace(/^[-*•]\s*/, "").trim();
      if (trimmed) constraints.push(trimmed);
    }
  }

  return { summary, examples, constraints };
}

function wrapLines(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number
): string[] {
  const safe = sanitizePdfText(text);
  const paragraphs = safe.split("\n");
  const lines: string[] = [];

  for (const para of paragraphs) {
    if (!para.trim()) {
      lines.push("");
      continue;
    }

    const leadingSpaces = para.match(/^ +/)?.[0] || "";
    const trimmed = para.slice(leadingSpaces.length);
    const words = trimmed.split(" ");
    let current = leadingSpaces;

    for (const word of words) {
      const candidate =
        current.trim().length > 0 ? `${current} ${word}` : `${current}${word}`;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        current = candidate;
      } else {
        if (current.trim().length > 0) lines.push(current);
        if (font.widthOfTextAtSize(word, fontSize) > maxWidth) {
          let chunk = "";
          for (const ch of word) {
            if (font.widthOfTextAtSize(chunk + ch, fontSize) > maxWidth && chunk) {
              lines.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          current = `${leadingSpaces}${chunk}`;
        } else {
          current = `${leadingSpaces}${word}`;
        }
      }
    }
    if (current.length > 0) lines.push(current);
  }

  return lines;
}

export async function generateProblemsPdf(params: {
  problems: ProblemRecord[];
  selectedTopics?: string[];
}): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontMono = await pdfDoc.embedFont(StandardFonts.Courier);

  let page: PDFPage = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let y = PAGE_HEIGHT - MARGIN_TOP;

  const ensureSpace = (neededHeight: number) => {
    if (y - neededHeight < MARGIN_BOTTOM) {
      page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
      y = PAGE_HEIGHT - MARGIN_TOP;
    }
  };

  const drawTextLines = (
    lines: string[],
    options: {
      font?: PDFFont;
      size?: number;
      color?: ReturnType<typeof rgb>;
      lineHeight?: number;
      x?: number;
    } = {}
  ) => {
    const font = options.font ?? fontRegular;
    const size = options.size ?? 10;
    const color = options.color ?? rgb(0.16, 0.16, 0.18);
    const lineHeight = options.lineHeight ?? size * 1.45;
    const x = options.x ?? MARGIN_X;

    for (const line of lines) {
      ensureSpace(lineHeight + 2);
      if (line.trim().length > 0) {
        page.drawText(line, { x, y, size, font, color });
      }
      y -= lineHeight;
    }
  };

  const drawShadedBox = (
    lines: string[],
    options: {
      font: PDFFont;
      size: number;
      lineHeight: number;
      bgColor: ReturnType<typeof rgb>;
      borderColor: ReturnType<typeof rgb>;
      textColor: ReturnType<typeof rgb>;
    }
  ) => {
    const paddingX = 10;
    const paddingY = 8;

    let idx = 0;
    while (idx < lines.length) {
      const available = y - MARGIN_BOTTOM - paddingY * 2;
      const maxFit = Math.max(1, Math.floor(available / options.lineHeight));
      if (maxFit < 2 && y < PAGE_HEIGHT - MARGIN_TOP - 20) {
        page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
        y = PAGE_HEIGHT - MARGIN_TOP;
        continue;
      }

      const chunk = lines.slice(idx, idx + maxFit);
      const boxHeight = chunk.length * options.lineHeight + paddingY * 2;

      page.drawRectangle({
        x: MARGIN_X,
        y: y - boxHeight,
        width: CONTENT_WIDTH,
        height: boxHeight,
        color: options.bgColor,
        borderColor: options.borderColor,
        borderWidth: 0.75,
      });

      let lineY = y - paddingY - options.size;
      for (const line of chunk) {
        if (line.length > 0) {
          page.drawText(line, {
            x: MARGIN_X + paddingX,
            y: lineY,
            size: options.size,
            font: options.font,
            color: options.textColor,
          });
        }
        lineY -= options.lineHeight;
      }

      y -= boxHeight + 8;
      idx += chunk.length;

      if (idx < lines.length) {
        page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
        y = PAGE_HEIGHT - MARGIN_TOP;
      }
    }
  };

  const drawSectionLabel = (label: string) => {
    ensureSpace(24);
    y -= 4;
    page.drawText(sanitizePdfText(label), {
      x: MARGIN_X,
      y,
      size: 10,
      font: fontBold,
      color: rgb(0.78, 0.43, 0.0),
    });
    y -= 14;
  };

  // Top Header Banner
  const topicSubtitle =
    params.selectedTopics && params.selectedTopics.length > 0
      ? `Topics: ${params.selectedTopics.join(", ")}`
      : "All Selected Questions";
  page.drawRectangle({
    x: MARGIN_X,
    y: y - 48,
    width: CONTENT_WIDTH,
    height: 48,
    color: rgb(0.11, 0.11, 0.12),
  });
  page.drawText("LeetReviser", {
    x: MARGIN_X + 14,
    y: y - 19,
    size: 14,
    font: fontBold,
    color: rgb(1, 0.63, 0.09),
  });
  page.drawText(
    sanitizePdfText(
      `${topicSubtitle}  |  ${params.problems.length} Question${
        params.problems.length === 1 ? "" : "s"
      }`
    ),
    {
      x: MARGIN_X + 14,
      y: y - 36,
      size: 9.5,
      font: fontRegular,
      color: rgb(0.88, 0.89, 0.91),
    }
  );
  y -= 68;

  if (params.problems.length === 0) {
    const emptyLines = wrapLines(
      "No matching questions found for the selected topics.",
      fontRegular,
      11,
      CONTENT_WIDTH
    );
    drawTextLines(emptyLines, { size: 11, color: rgb(0.4, 0.4, 0.44) });
    return pdfDoc.save();
  }

  for (let i = 0; i < params.problems.length; i++) {
    const p = params.problems[i];
    const parsed = parseProblemDescription(p.description);

    if (i > 0) {
      ensureSpace(70);
      y -= 6;
      page.drawLine({
        start: { x: MARGIN_X, y },
        end: { x: PAGE_WIDTH - MARGIN_X, y },
        thickness: 0.9,
        color: rgb(0.82, 0.82, 0.85),
      });
      y -= 20;
    }

    // 1. Question Title
    const titleText = `${p.leetcodeNumber ? `#${p.leetcodeNumber} ` : ""}${p.title}`;
    const titleLines = wrapLines(titleText, fontBold, 14, CONTENT_WIDTH);
    drawTextLines(titleLines, {
      font: fontBold,
      size: 14,
      color: rgb(0.08, 0.08, 0.1),
      lineHeight: 19,
    });
    y -= 4;

    // 2. Problem Summary
    if (parsed.summary) {
      drawSectionLabel("Problem Summary");
      const summaryLines = wrapLines(parsed.summary, fontRegular, 10, CONTENT_WIDTH);
      drawTextLines(summaryLines, {
        font: fontRegular,
        size: 10,
        color: rgb(0.18, 0.18, 0.2),
        lineHeight: 14.5,
      });
      y -= 4;
    }

    // 3. Examples
    if (parsed.examples.length > 0) {
      drawSectionLabel("Examples");
      for (const example of parsed.examples) {
        const exLines = wrapLines(example, fontMono, 8.8, CONTENT_WIDTH - 20);
        drawShadedBox(exLines, {
          font: fontMono,
          size: 8.8,
          lineHeight: 12.6,
          bgColor: rgb(0.965, 0.965, 0.97),
          borderColor: rgb(0.86, 0.86, 0.89),
          textColor: rgb(0.15, 0.15, 0.18),
        });
      }
    }

    // 4. Constraints
    if (parsed.constraints.length > 0) {
      drawSectionLabel("Constraints");
      for (const c of parsed.constraints) {
        const cLines = wrapLines(`* ${c}`, fontRegular, 9.5, CONTENT_WIDTH - 10);
        drawTextLines(cLines, {
          font: fontRegular,
          size: 9.5,
          color: rgb(0.2, 0.2, 0.23),
          lineHeight: 13.5,
          x: MARGIN_X + 6,
        });
      }
      y -= 4;
    }

    // 5. Submitted Code (all saved languages with best scores)
    const solutionsToRender =
      Array.isArray(p.solutions) && p.solutions.length > 0
        ? p.solutions
        : p.lastCode && p.lastCode.trim()
        ? [
            {
              language: p.lastLanguage || "Solution",
              code: p.lastCode,
              score: null,
              updatedAt: p.updatedAt,
            },
          ]
        : [];

    for (const sol of solutionsToRender) {
      if (!sol.code || !sol.code.trim()) continue;
      const metaParts: string[] = [];
      if (sol.language) metaParts.push(sol.language);
      if (typeof sol.score === "number") metaParts.push(`Best Score: ${sol.score}/100`);
      if (sol.runtime) metaParts.push(sol.runtime);
      if (sol.memory) metaParts.push(sol.memory);

      drawSectionLabel(
        metaParts.length > 0
          ? `Submitted Code (${metaParts.join(" | ")})`
          : "Submitted Code"
      );
      const codeLines = wrapLines(sol.code, fontMono, 8.4, CONTENT_WIDTH - 20);
      drawShadedBox(codeLines, {
        font: fontMono,
        size: 8.4,
        lineHeight: 11.8,
        bgColor: rgb(0.95, 0.955, 0.965),
        borderColor: rgb(0.82, 0.83, 0.87),
        textColor: rgb(0.1, 0.11, 0.14),
      });
    }
  }

  // Footer page numbers
  const pages = pdfDoc.getPages();
  pages.forEach((pg, idx) => {
    pg.drawText(`LeetReviser  |  Page ${idx + 1} of ${pages.length}`, {
      x: MARGIN_X,
      y: 22,
      size: 8,
      font: fontRegular,
      color: rgb(0.55, 0.55, 0.58),
    });
  });

  return pdfDoc.save();
}
