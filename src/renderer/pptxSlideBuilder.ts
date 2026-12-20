import {
  SLIDE_HEIGHT,
  SLIDE_WIDTH,
  type LineShapeSpec,
  type RectShapeSpec,
  type ShapeSpec,
  type SvgShapeSpec,
  type TableShapeSpec,
  type TextBoxShapeSpec,
} from "../layout/slideLayout.ts";

/**
 * Pure zero-dependency OOXML single-slide `.pptx` builder (store-only ZIP + CRC32).
 * Produces 100% native editable PowerPoint shapes (`<p:sp>`), lines, tables (`<a:tbl>`),
 * speaker notes, and crisp vector SVG artwork (`<asvg:svgBlip>`) in EXACT `<p:spTree>`
 * z-order (decor layer strictly at z-index 0, behind every native text/card shape).
 *
 * Inserted via `PowerPoint.Presentation.insertSlidesFromBase64` (`PowerPointApi 1.2`):
 * - ZERO `setSelectedSlides` focus jumping during Preview All / multi-version renders
 * - ZERO `setSelectedDataAsync` flicker
 * - Cross-platform (Windows, macOS, PowerPoint on the Web)
 */

const EMU_PER_PT = 12700;
const SLIDE_CX = SLIDE_WIDTH * EMU_PER_PT;
const SLIDE_CY = SLIDE_HEIGHT * EMU_PER_PT;
const OPENUI_PREFIX = "openui:";

// True 1x1 fully transparent RGBA(0,0,0,0) PNG fallback paired with <asvg:svgBlip> inside <p:pic>
const EMPTY_PNG_BYTES = Uint8Array.from(
  atob(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII=",
  ),
  (c) => c.charCodeAt(0),
);

const CRC_TABLE = (() => {
  const tbl = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    tbl[i] = c >>> 0;
  }
  return tbl;
})();

function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

const UTF8 = new TextEncoder();

interface ZipEntry {
  name: string;
  data: Uint8Array;
}

function buildStoreZip(entries: ZipEntry[]): Uint8Array {
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = UTF8.encode(entry.name);
    const data = entry.data;
    const crc = crc32(data);

    const lh = new ArrayBuffer(30);
    const lv = new DataView(lh);
    lv.setUint32(0, 0x04034b50, true); // Local file header
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 flag
    lv.setUint16(8, 0, true); // STORE
    lv.setUint16(10, 0, true); // time
    lv.setUint16(12, 0x5421, true); // date
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);

    localParts.push(new Uint8Array(lh), nameBytes, data);

    const ch = new ArrayBuffer(46);
    const cv = new DataView(ch);
    cv.setUint32(0, 0x02014b50, true); // Central dir header
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x5421, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);

    centralParts.push(new Uint8Array(ch), nameBytes);
    offset += 30 + nameBytes.length + data.length;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new ArrayBuffer(22);
  const ev = new DataView(eocd);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalLen = offset + centralSize + 22;
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const p of localParts) {
    out.set(p, pos);
    pos += p.length;
  }
  for (const p of centralParts) {
    out.set(p, pos);
    pos += p.length;
  }
  out.set(new Uint8Array(eocd), pos);
  return out;
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(bytes).toString("base64");
  }
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

function xmlEsc(str: string): string {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function emu(pt: number): number {
  return Math.round(pt * EMU_PER_PT);
}

function hex6(color?: string, fallback = "140D0A"): string {
  const clean = (color || fallback).replace(/^#/, "").trim();
  if (clean.length === 3) {
    return clean.split("").map((c) => c + c).join("").toUpperCase();
  }
  if (/^[0-9a-fA-F]{6}$/.test(clean)) return clean.toUpperCase();
  return fallback;
}

function fillXml(color?: string, transparency?: number): string {
  if (!color) return "<a:noFill/>";
  const alphaTag =
    typeof transparency === "number" && transparency > 0
      ? `<a:alpha val="${Math.max(0, Math.min(100000, Math.round((1 - transparency) * 100000)))}"/>`
      : "";
  return `<a:solidFill><a:srgbClr val="${hex6(color)}">${alphaTag}</a:srgbClr></a:solidFill>`;
}

function lnXml(color?: string, weightPt?: number, dash?: boolean): string {
  if (!color) return `<a:ln w="0"><a:noFill/></a:ln>`;
  const w = Math.max(1, Math.round((weightPt ?? 1) * EMU_PER_PT));
  const dashTag = dash ? `<a:prstDash val="dash"/>` : "";
  return `<a:ln w="${w}"><a:solidFill><a:srgbClr val="${hex6(color)}"/></a:solidFill>${dashTag}</a:ln>`;
}

function prstGeomName(kind: RectShapeSpec["kind"]): string {
  switch (kind) {
    case "roundedRect":
      return "roundRect";
    case "chevron":
      return "chevron";
    case "ellipse":
      return "ellipse";
    case "rightArrow":
      return "rightArrow";
    case "star4":
      return "star4";
    case "star5":
      return "star5";
    case "star8":
      return "star8";
    case "star12":
      return "star12";
    case "star16":
      return "star16";
    case "seal":
      return "irregularSeal1";
    case "lightning":
      return "lightningBolt";
    case "diamond":
      return "diamond";
    case "hexagon":
      return "hexagon";
    case "octagon":
      return "octagon";
    case "plus":
      return "plus";
    case "foldedCorner":
      return "foldedCorner";
    case "gear":
      return "gear6";
    default:
      return "rect";
  }
}

function toAlg(align?: "left" | "center" | "right"): string {
  return align === "center" ? "ctr" : align === "right" ? "r" : "l";
}

function toAnchor(valign?: "top" | "middle" | "bottom"): string {
  return valign === "middle" ? "ctr" : valign === "bottom" ? "b" : "t";
}

function paragraphsXml(
  text: string,
  fontSizePt: number,
  fontFamily: string,
  color: string,
  bold: boolean,
  italic: boolean,
  align: "left" | "center" | "right",
): string {
  const sz = Math.max(600, Math.round(fontSizePt * 100));
  const ff = xmlEsc(fontFamily || "Segoe UI");
  const lines = String(text ?? "").split(/\r?\n/);
  return lines
    .map(
      (line) =>
        `<a:p><a:pPr algn="${toAlg(align)}"/><a:r><a:rPr lang="en-US" sz="${sz}" b="${bold ? 1 : 0}" i="${italic ? 1 : 0}" dirty="0"><a:solidFill><a:srgbClr val="${hex6(color)}"/></a:solidFill><a:latin typeface="${ff}"/><a:cs typeface="${ff}"/></a:rPr><a:t>${xmlEsc(line)}</a:t></a:r><a:endParaRPr lang="en-US" sz="${sz}"/></a:p>`,
    )
    .join("");
}

function textboxXml(idNum: number, spec: TextBoxShapeSpec): string {
  const x = emu(spec.left);
  const y = emu(spec.top);
  const cx = Math.max(emu(4), emu(spec.width));
  const cy = Math.max(emu(4), emu(spec.height));
  const body = paragraphsXml(
    spec.text,
    spec.fontSize,
    spec.fontFamily || "Segoe UI",
    spec.color,
    Boolean(spec.bold),
    Boolean(spec.italic),
    spec.align ?? "left",
  );
  return `<p:sp><p:nvSpPr><p:cNvPr id="${idNum}" name="${xmlEsc(OPENUI_PREFIX + spec.id)}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${fillXml(spec.fillColor, spec.fillTransparency)}<a:ln w="0"><a:noFill/></a:ln></p:spPr><p:txBody><a:bodyPr wrap="square" lIns="0" tIns="0" rIns="0" bIns="0" anchor="${toAnchor(spec.valign ?? "top")}"><a:noAutofit/></a:bodyPr><a:lstStyle/>${body}</p:txBody></p:sp>`;
}

function rectXml(idNum: number, spec: RectShapeSpec): string {
  const x = emu(spec.left);
  const y = emu(spec.top);
  const cx = Math.max(emu(4), emu(spec.width));
  const cy = Math.max(emu(4), emu(spec.height));
  const geom = prstGeomName(spec.kind);
  let avLst = "<a:avLst/>";
  if (spec.kind === "roundedRect" && typeof spec.cornerRadiusPt === "number") {
    const minSide = Math.max(1, Math.min(spec.width, spec.height));
    const adj = Math.max(1000, Math.min(25000, Math.round((spec.cornerRadiusPt / minSide) * 100000)));
    avLst = `<a:avLst><a:gd name="adj" fmla="val ${adj}"/></a:avLst>`;
  }
  const hasText = spec.text !== undefined && spec.text.length > 0;
  const txBody = hasText
    ? `<p:txBody><a:bodyPr wrap="square" lIns="25400" tIns="12700" rIns="25400" bIns="12700" anchor="ctr"><a:normAutofit/></a:bodyPr><a:lstStyle/>${paragraphsXml(spec.text!, spec.fontSize ?? 12, spec.fontFamily || "Segoe UI", spec.textColor ?? "#140D0A", Boolean(spec.bold), false, spec.align ?? "center")}</p:txBody>`
    : `<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="en-US"/></a:p></p:txBody>`;
  return `<p:sp><p:nvSpPr><p:cNvPr id="${idNum}" name="${xmlEsc(OPENUI_PREFIX + spec.id)}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="${geom}">${avLst}</a:prstGeom>${fillXml(spec.fillColor, spec.fillTransparency)}${lnXml(spec.borderColor, spec.borderWeight, spec.borderDash)}</p:spPr>${txBody}</p:sp>`;
}

function lineXml(idNum: number, spec: LineShapeSpec): string {
  const x1 = spec.x1 ?? spec.left;
  const y1 = spec.y1 ?? spec.top;
  const x2 = spec.x2 ?? spec.left + spec.width;
  const y2 = spec.y2 ?? spec.top;
  const flipH = x2 < x1 ? ' flipH="1"' : "";
  const flipV = y2 < y1 ? ' flipV="1"' : "";
  const x = emu(Math.min(x1, x2));
  const y = emu(Math.min(y1, y2));
  const cx = Math.max(0, emu(Math.abs(x2 - x1)));
  const cy = Math.max(0, emu(Math.abs(y2 - y1)));
  return `<p:cxnSp><p:nvCxnSpPr><p:cNvPr id="${idNum}" name="${xmlEsc(OPENUI_PREFIX + spec.id)}"/><p:cNvCxnSpPr/><p:nvPr/></p:nvCxnSpPr><p:spPr><a:xfrm${flipH}${flipV}><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="line"><a:avLst/></a:prstGeom>${lnXml(spec.color, spec.weight ?? 1)}</p:spPr></p:cxnSp>`;
}

function borderSideXml(side: "lnL" | "lnR" | "lnT" | "lnB", color: string | null, wPt = 0.75): string {
  if (!color) return `<a:${side} w="0"><a:noFill/></a:${side}>`;
  return `<a:${side} w="${Math.round(wPt * EMU_PER_PT)}" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:srgbClr val="${hex6(color)}"/></a:solidFill></a:${side}>`;
}

function tableXml(idNum: number, spec: TableShapeSpec): string {
  const headers = spec.headers.length > 0 ? spec.headers : ["Column"];
  const allRows = [headers, ...(spec.rows ?? [])];
  const colCount = headers.length;
  const rowCount = Math.max(1, allRows.length);
  const ts = spec.tableStyle;
  const minimal = ts?.minimalRules ?? false;
  const font = ts?.fontFamily || "Segoe UI";
  const colW = Math.floor(emu(spec.width) / colCount);
  const rowH = Math.floor(emu(spec.height) / rowCount);
  const adaptivePt = colCount >= 6 || rowCount >= 8 ? 9.5 : rowCount >= 6 ? 10 : 11;

  const gridCols = Array.from({ length: colCount }, () => `<a:gridCol w="${colW}"/>`).join("");
  const trs = allRows
    .map((row, rIdx) => {
      const isHdr = rIdx === 0;
      const bg = isHdr
        ? (ts?.headerBg ?? "#140D0A")
        : rIdx % 2 === 1
          ? (ts?.bodyBg ?? "#FFFFFF")
          : (ts?.stripeBg ?? "#F6E2C3");
      const fg = isHdr ? (ts?.headerFg ?? "#FFFFFF") : (ts?.bodyFg ?? "#140D0A");
      const bCol = ts?.borderColor ?? "#D4CEC2";
      const sCol = ts?.strongBorderColor ?? "#140D0A";
      const tcs = Array.from({ length: colCount }, (_u, cIdx) => {
        const val = String(row?.[cIdx] ?? "").trim();
        const isNum = !isHdr && cIdx > 0 && /^[$+\-0-9.,%mkbx/\s]+$/i.test(val);
        const topB = minimal ? (isHdr ? sCol : bCol) : bCol;
        const botB = minimal ? (isHdr ? sCol : bCol) : bCol;
        const sideB = minimal ? null : bCol;
        const wTB = minimal && isHdr ? 1.5 : 0.75;
        return `<a:tc><a:txBody><a:bodyPr/><a:lstStyle/>${paragraphsXml(val, isHdr ? Math.min(adaptivePt, 10.5) : adaptivePt, font, fg, isHdr || cIdx === 0, false, isNum ? "right" : "left")}</a:txBody><a:tcPr marL="76200" marR="76200" marT="45720" marB="45720" anchor="ctr">${borderSideXml("lnL", sideB, 0.75)}${borderSideXml("lnR", sideB, 0.75)}${borderSideXml("lnT", topB, wTB)}${borderSideXml("lnB", botB, wTB)}${fillXml(bg)}</a:tcPr></a:tc>`;
      }).join("");
      return `<a:tr h="${rowH}">${trsWrap(tcs)}</a:tr>`;
    })
    .join("");

  return `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${idNum}" name="${xmlEsc(OPENUI_PREFIX + spec.id)}"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="${emu(spec.left)}" y="${emu(spec.top)}"/><a:ext cx="${emu(spec.width)}" cy="${emu(spec.height)}"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="0" bandRow="0"/><a:tblGrid>${gridCols}</a:tblGrid>${trs}</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`;
}

function trsWrap(s: string): string {
  return s;
}

function picSvgXml(idNum: number, spec: SvgShapeSpec, pngRid: string, svgRid: string): string {
  const x = emu(spec.left);
  const y = emu(spec.top);
  const cx = Math.max(emu(4), emu(spec.width));
  const cy = Math.max(emu(4), emu(spec.height));
  return `<p:pic><p:nvPicPr><p:cNvPr id="${idNum}" name="${xmlEsc(OPENUI_PREFIX + spec.id)}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${pngRid}"><a:extLst><a:ext uri="{96DAC541-7B7A-43D3-8B79-37D633B846F1}"><asvg:svgBlip xmlns:asvg="http://schemas.microsoft.com/office/drawing/2016/SVG/main" r:embed="${svgRid}"/></a:ext></a:extLst></a:blip><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`;
}

const BACK_CHROME_ID_RE =
  /(brutal-ember|brutal-bottom-ember|gum-pink|riso-cobalt|riso-pink|riso-yellow|bauhaus-cobalt|bauhaus-ochre|bauhaus-inkband)/i;

/**
 * Builds a complete, valid single-slide OOXML `.pptx` encoded as base64.
 * Shapes are ordered mathematically from back to front:
 *   1. `decor-layer` (z=0 — strictly at the very back)
 *   2. Background chrome plates (`brutal-ember`, `gum-pink`, `riso-*`, `bauhaus-*`)
 *   3. `title-emphasis`, `-rough`, `-sketch`, `sketch-badge` SVG back layers
 *   4. All native editable shapes, cards, lines, textboxes, and tables
 *   5. Crisp vector `-icon` SVGs (on top of medallion/card fills)
 */
export function buildSingleSlidePptxBase64(
  shapes: ShapeSpec[],
  backgroundColor: string,
  speakerNotes: string[] = [],
): string {
  const decorSvgs = shapes.filter((s): s is SvgShapeSpec => s.kind === "svg" && s.id.endsWith("-decor-layer"));
  const chromeBacks = shapes.filter((s) => s.kind !== "svg" && BACK_CHROME_ID_RE.test(s.id));
  const otherBackSvgs = shapes.filter(
    (s): s is SvgShapeSpec => s.kind === "svg" && s.layer !== "front" && !s.id.endsWith("-decor-layer"),
  );
  const nativeBody = shapes.filter((s) => s.kind !== "svg" && !BACK_CHROME_ID_RE.test(s.id));
  const frontSvgs = shapes.filter((s): s is SvgShapeSpec => s.kind === "svg" && s.layer === "front");

  const ordered: ShapeSpec[] = [
    ...decorSvgs,
    ...chromeBacks,
    ...otherBackSvgs,
    ...nativeBody,
    ...frontSvgs,
  ];

  const entries: ZipEntry[] = [];
  const slideRels: Array<{ id: string; type: string; target: string }> = [
    {
      id: "rId1",
      type: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout",
      target: "../slideLayouts/slideLayout1.xml",
    },
  ];
  let nextRid = 2;
  let pngRid = "";
  const hasAnySvg = ordered.some((s) => s.kind === "svg");
  if (hasAnySvg) {
    pngRid = `rId${nextRid++}`;
    slideRels.push({
      id: pngRid,
      type: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/image",
      target: "../media/empty.png",
    });
    entries.push({ name: "ppt/media/empty.png", data: EMPTY_PNG_BYTES });
  }

  let svgIdx = 0;
  let shapeId = 2;
  const spXmls: string[] = [];
  for (const spec of ordered) {
    const id = shapeId++;
    if (spec.kind === "svg") {
      svgIdx += 1;
      const fname = `svg_${svgIdx}.svg`;
      const svgRid = `rId${nextRid++}`;
      slideRels.push({
        id: svgRid,
        type: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/image",
        target: `../media/${fname}`,
      });
      entries.push({ name: `ppt/media/${fname}`, data: UTF8.encode(spec.svg) });
      spXmls.push(picSvgXml(id, spec, pngRid, svgRid));
    } else if (spec.kind === "textbox") {
      spXmls.push(textboxXml(id, spec));
    } else if (spec.kind === "line") {
      spXmls.push(lineXml(id, spec));
    } else if (spec.kind === "table") {
      spXmls.push(tableXml(id, spec));
    } else {
      spXmls.push(rectXml(id, spec));
    }
  }

  const hasNotes = speakerNotes.length > 0;
  if (hasNotes) {
    const notesRid = `rId${nextRid++}`;
    slideRels.push({
      id: notesRid,
      type: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesSlide",
      target: "../notesSlides/notesSlide1.xml",
    });
  }

  const slideXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:bg><p:bgPr>${fillXml(backgroundColor)}<a:effectLst/></p:bgPr></p:bg><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${spXmls.join("")}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;

  const slideRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${slideRels
    .map((r) => `<Relationship Id="${r.id}" Type="${r.type}" Target="${r.target}"/>`)
    .join("")}</Relationships>`;

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="svg" ContentType="image/svg+xml"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/><Override PartName="/ppt/slides/slide1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>${
    hasNotes
      ? '<Override PartName="/ppt/notesSlides/notesSlide1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml"/>'
      : ""
  }</Types>`;

  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/></Relationships>`;

  const presentationXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst><p:sldId id="256" r:id="rId2"/></p:sldIdLst><p:sldSz cx="${SLIDE_CX}" cy="${SLIDE_CY}" type="custom"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`;

  const presRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/></Relationships>`;

  const themeXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="OpenUI"><a:themeElements><a:clrScheme name="OpenUI"><a:dk1><a:srgbClr val="140D0A"/></a:dk1><a:lt1><a:srgbClr val="FFF3E1"/></a:lt1><a:dk2><a:srgbClr val="2A1A14"/></a:dk2><a:lt2><a:srgbClr val="F6E2C3"/></a:lt2><a:accent1><a:srgbClr val="FFC531"/></a:accent1><a:accent2><a:srgbClr val="FF4D1C"/></a:accent2><a:accent3><a:srgbClr val="1D9A5B"/></a:accent3><a:accent4><a:srgbClr val="0078BF"/></a:accent4><a:accent5><a:srgbClr val="FF48B0"/></a:accent5><a:accent6><a:srgbClr val="5B4A42"/></a:accent6><a:hlink><a:srgbClr val="0078BF"/></a:hlink><a:folHlink><a:srgbClr val="5B4A42"/></a:folHlink></a:clrScheme><a:fontScheme name="OpenUI"><a:majorFont><a:latin typeface="Segoe UI"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Segoe UI"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="OpenUI"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="19050"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="25400"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>`;

  const masterXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr></p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle><a:lvl1pPr algn="l"><a:defRPr sz="3200"/></a:lvl1pPr></p:titleStyle><p:bodyStyle><a:lvl1pPr algn="l"><a:defRPr sz="1800"/></a:lvl1pPr></p:bodyStyle><p:otherStyle><a:lvl1pPr algn="l"><a:defRPr sz="1400"/></a:lvl1pPr></p:otherStyle></p:txStyles></p:sldMaster>`;

  const masterRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/></Relationships>`;

  const layoutXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank"><p:cSld name="Blank"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`;

  const layoutRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>`;

  entries.push(
    { name: "[Content_Types].xml", data: UTF8.encode(contentTypes) },
    { name: "_rels/.rels", data: UTF8.encode(rootRels) },
    { name: "ppt/presentation.xml", data: UTF8.encode(presentationXml) },
    { name: "ppt/_rels/presentation.xml.rels", data: UTF8.encode(presRels) },
    { name: "ppt/theme/theme1.xml", data: UTF8.encode(themeXml) },
    { name: "ppt/slideMasters/slideMaster1.xml", data: UTF8.encode(masterXml) },
    { name: "ppt/slideMasters/_rels/slideMaster1.xml.rels", data: UTF8.encode(masterRels) },
    { name: "ppt/slideLayouts/slideLayout1.xml", data: UTF8.encode(layoutXml) },
    { name: "ppt/slideLayouts/_rels/slideLayout1.xml.rels", data: UTF8.encode(layoutRels) },
    { name: "ppt/slides/slide1.xml", data: UTF8.encode(slideXml) },
    { name: "ppt/slides/_rels/slide1.xml.rels", data: UTF8.encode(slideRelsXml) },
  );

  if (hasNotes) {
    const notesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:notes xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr><p:sp><p:nvSpPr><p:cNvPr id="2" name="Notes"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/>${paragraphsXml(speakerNotes.join("\n"), 12, "Segoe UI", "#140D0A", false, false, "left")}</p:txBody></p:sp></p:spTree></p:cSld></p:notes>`;
    const notesRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="../slides/slide1.xml"/></Relationships>`;
    entries.push(
      { name: "ppt/notesSlides/notesSlide1.xml", data: UTF8.encode(notesXml) },
      { name: "ppt/notesSlides/_rels/notesSlide1.xml.rels", data: UTF8.encode(notesRels) },
    );
  }

  return bytesToBase64(buildStoreZip(entries));
}
