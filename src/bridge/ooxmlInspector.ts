import zlib from "node:zlib";

export interface OoxmlChartData {
  title?: string;
  categories: string[];
  series: Array<{ name?: string; values: string[] }>;
}

export interface OoxmlSlideSummary {
  notes: string[];
  charts: OoxmlChartData[];
  diagrams: string[];
  extraTexts: string[];
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function extractTagsText(xml: string, regex: RegExp): string[] {
  const out: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = regex.exec(xml)) !== null) {
    const val = decodeXmlEntities(match[1] ?? "").trim();
    if (val) out.push(val);
  }
  return out;
}

export function readZipEntries(buffer: Buffer): Map<string, Buffer> {
  const entries = new Map<string, Buffer>();
  if (buffer.length < 22) return entries;

  const minOffset = Math.max(0, buffer.length - 65_557);
  let eocdOffset = -1;
  for (let i = buffer.length - 22; i >= minOffset; i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) return entries;

  const cdCount = buffer.readUInt16LE(eocdOffset + 10);
  const cdOffset = buffer.readUInt32LE(eocdOffset + 16);
  let pos = cdOffset;

  for (let idx = 0; idx < cdCount; idx++) {
    if (pos + 46 > buffer.length || buffer.readUInt32LE(pos) !== 0x02014b50) {
      break;
    }

    const compression = buffer.readUInt16LE(pos + 10);
    const compressedSize = buffer.readUInt32LE(pos + 20);
    const nameLen = buffer.readUInt16LE(pos + 28);
    const extraLen = buffer.readUInt16LE(pos + 30);
    const commentLen = buffer.readUInt16LE(pos + 32);
    const localHeaderOffset = buffer.readUInt32LE(pos + 42);
    const fileName = buffer.toString("utf8", pos + 46, pos + 46 + nameLen);

    pos += 46 + nameLen + extraLen + commentLen;

    if (
      localHeaderOffset + 30 > buffer.length ||
      buffer.readUInt32LE(localHeaderOffset) !== 0x04034b50
    ) {
      continue;
    }

    const localNameLen = buffer.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = buffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = Math.min(buffer.length, dataStart + compressedSize);
    if (dataStart > buffer.length) continue;

    const rawSlice = buffer.subarray(dataStart, dataEnd);
    try {
      if (compression === 0) {
        entries.set(fileName, Buffer.from(rawSlice));
      } else if (compression === 8) {
        entries.set(fileName, zlib.inflateRawSync(rawSlice));
      }
    } catch {
      // Skip corrupted ZIP member gracefully
    }
  }

  return entries;
}

function parseNotesXml(xml: string): string[] {
  const paragraphs = xml.match(/<a:p\b[\s\S]*?<\/a:p>/g) ?? [];
  const lines: string[] = [];
  for (const para of paragraphs) {
    if (/<a:fld[^>]+type="slidenum"/.test(para)) continue;
    const runs = extractTagsText(para, /<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>/g);
    const joined = runs.join("").trim();
    if (joined) lines.push(joined);
  }
  return lines;
}

function parseChartXml(xml: string): OoxmlChartData {
  const titleBlock = xml.match(/<c:title\b[\s\S]*?<\/c:title>/)?.[0] ?? "";
  const titleRuns = extractTagsText(titleBlock, /<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>/g);
  const title = titleRuns.length > 0 ? titleRuns.join(" ") : undefined;

  const catBlock = xml.match(/<c:cat\b[\s\S]*?<\/c:cat>/)?.[0] ?? "";
  const categories = extractTagsText(catBlock, /<c:v>([\s\S]*?)<\/c:v>/g);

  const seriesBlocks = xml.match(/<c:ser\b[\s\S]*?<\/c:ser>/g) ?? [];
  const series: Array<{ name?: string; values: string[] }> = [];

  for (const ser of seriesBlocks) {
    const txBlock = ser.match(/<c:tx\b[\s\S]*?<\/c:tx>/)?.[0] ?? "";
    const name = extractTagsText(txBlock, /<c:v>([\s\S]*?)<\/c:v>/g)[0];
    const valBlock = ser.match(/<c:val\b[\s\S]*?<\/c:val>/)?.[0] ?? "";
    const values = extractTagsText(valBlock, /<c:v>([\s\S]*?)<\/c:v>/g);
    series.push({ name, values });
  }

  return { title, categories, series };
}

function parseDiagramXml(xml: string): string[] {
  return extractTagsText(xml, /<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>/g);
}

export function inspectSlideBase64Pptx(base64Pptx: string): OoxmlSlideSummary {
  const empty: OoxmlSlideSummary = { notes: [], charts: [], diagrams: [], extraTexts: [] };
  if (!base64Pptx || !base64Pptx.trim()) return empty;

  let entries: Map<string, Buffer>;
  try {
    const buf = Buffer.from(base64Pptx.trim(), "base64");
    entries = readZipEntries(buf);
  } catch {
    return empty;
  }

  const notes: string[] = [];
  const charts: OoxmlChartData[] = [];
  const diagrams: string[] = [];
  const extraTexts: string[] = [];

  const sortedNames = [...entries.keys()].sort();
  for (const name of sortedNames) {
    const xml = entries.get(name)?.toString("utf8") ?? "";
    if (!xml) continue;

    if (/^ppt\/notesSlides\/notesSlide\d+\.xml$/i.test(name)) {
      notes.push(...parseNotesXml(xml));
    } else if (/^ppt\/charts\/chart\d+\.xml$/i.test(name)) {
      charts.push(parseChartXml(xml));
    } else if (/^ppt\/diagrams\/data\d+\.xml$/i.test(name)) {
      diagrams.push(...parseDiagramXml(xml));
    } else if (/^ppt\/slides\/slide\d+\.xml$/i.test(name)) {
      const texts = extractTagsText(xml, /<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>/g);
      for (const t of texts) {
        if (!extraTexts.includes(t)) extraTexts.push(t);
      }
    }
  }

  return { notes, charts, diagrams, extraTexts };
}
