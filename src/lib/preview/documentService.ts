import * as XLSX from 'xlsx';
import JSZip from 'jszip';

export interface SpreadsheetPreview {
  sheets: Array<{
    name: string;
    rows: string[][];
    totalRows: number;
    truncated: boolean;
  }>;
}

export interface PptxPreview {
  slides: Array<{
    index: number;
    title: string;
    bullets: string[];
  }>;
}

export interface BinaryMetadataPreview {
  signature: string;
  formatDescription: string;
  sha256Prefix?: string;
  executableWarning: boolean;
}

export function extractSpreadsheetPreview(buffer: Buffer): SpreadsheetPreview {
  const wb = XLSX.read(buffer, { type: 'buffer', sheetRows: 500 });
  const sheets = wb.SheetNames.slice(0, 15).map((name) => {
    const ws = wb.Sheets[name];
    const aoa = XLSX.utils.sheet_to_json<any[]>(ws, { header: 1, defval: '' });
    const rows = aoa.slice(0, 500).map((row) =>
      (Array.isArray(row) ? row : []).slice(0, 50).map((cell) => (cell === null || cell === undefined ? '' : String(cell)))
    );
    const ref = ws['!ref'];
    let totalRows = rows.length;
    if (ref) {
      const range = XLSX.utils.decode_range(ref);
      totalRows = Math.max(totalRows, range.e.r - range.s.r + 1);
    }
    return {
      name,
      rows,
      totalRows,
      truncated: totalRows > 500,
    };
  });
  return { sheets };
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

export async function extractPptxPreview(buffer: Buffer): Promise<PptxPreview> {
  const zip = await JSZip.loadAsync(buffer);
  const slidePaths = Object.keys(zip.files)
    .filter((p) => /^ppt\/slides\/slide\d+\.xml$/i.test(p))
    .sort((a, b) => {
      const na = parseInt(a.match(/slide(\d+)\.xml/i)?.[1] || '0', 10);
      const nb = parseInt(b.match(/slide(\d+)\.xml/i)?.[1] || '0', 10);
      return na - nb;
    });

  const slides: PptxPreview['slides'] = [];
  for (let i = 0; i < slidePaths.length; i++) {
    const xml = await zip.files[slidePaths[i]].async('string');
    const paragraphs: string[] = [];
    const pMatches = xml.matchAll(/<a:p\b[^>]*>([\s\S]*?)<\/a:p>/g);
    for (const pm of pMatches) {
      const texts: string[] = [];
      const tMatches = pm[1].matchAll(/<a:t\b[^>]*>([\s\S]*?)<\/a:t>/g);
      for (const tm of tMatches) {
        texts.push(decodeXmlEntities(tm[1]));
      }
      const line = texts.join('').trim();
      if (line) paragraphs.push(line);
    }
    slides.push({
      index: i + 1,
      title: paragraphs[0] || `Slide ${i + 1}`,
      bullets: paragraphs.slice(1),
    });
  }
  return { slides };
}

export async function extractOdtOrRtfHtml(buffer: Buffer, ext: string): Promise<string> {
  if (ext === 'odt') {
    const zip = await JSZip.loadAsync(buffer);
    const contentFile = zip.file('content.xml');
    if (!contentFile) return '<p>Empty ODT document</p>';
    const xml = await contentFile.async('string');
    const paragraphs: string[] = [];
    const pMatches = xml.matchAll(/<text:(?:p|h)\b[^>]*>([\s\S]*?)<\/text:(?:p|h)>/g);
    for (const m of pMatches) {
      const plain = decodeXmlEntities(m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
      if (plain) {
        const escaped = plain.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        paragraphs.push(`<p>${escaped}</p>`);
      }
    }
    return paragraphs.join('\n') || '<p>Empty ODT document</p>';
  }

  // Basic safe RTF text extraction (strips control words without executing anything)
  const raw = buffer.toString('latin1');
  const stripped = raw
    .replace(/\{\\fonttbl[\s\S]*?\}/g, '')
    .replace(/\{\\colortbl[\s\S]*?\}/g, '')
    .replace(/\{\\stylesheet[\s\S]*?\}/g, '')
    .replace(/\\par\b/g, '\n')
    .replace(/\\[a-z]+-?\d* ?/gi, '')
    .replace(/[{}]/g, '')
    .trim();
  const escaped = stripped.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `<pre style="white-space:pre-wrap;font-family:inherit;">${escaped || 'Empty RTF document'}</pre>`;
}

export function inspectBinaryMetadata(head: Buffer, ext: string): BinaryMetadataPreview {
  const hex = head.subarray(0, 8).toString('hex').toUpperCase();
  let signature = hex;
  let formatDescription = `Binary / ${ext.toUpperCase() || 'Unknown'} file`;
  let executableWarning = ['exe', 'msi', 'dll', 'bat', 'cmd', 'ps1', 'sh', 'apk', 'dmg'].includes(ext);

  if (head.length >= 2 && head[0] === 0x4d && head[1] === 0x5a) {
    signature = 'MZ (0x4D5A)';
    formatDescription = 'Windows Portable Executable (EXE / DLL / MSI)';
    executableWarning = true;
  } else if (head.length >= 4 && head.subarray(0, 4).toString('hex') === '7f454c46') {
    signature = 'ELF (0x7F454C46)';
    formatDescription = 'Linux / Unix ELF Executable';
    executableWarning = true;
  } else if (head.length >= 4 && head[0] === 0x50 && head[1] === 0x4b) {
    signature = 'PK (0x504B)';
    formatDescription = ext === 'apk' ? 'Android Package (APK)' : 'ZIP-based Package';
  } else if (head.length >= 4 && head.subarray(0, 4).toString('ascii') === '%PDF') {
    signature = '%PDF';
    formatDescription = 'PDF Document';
    executableWarning = false;
  } else if (head.length >= 8 && head.subarray(0, 4).toString('hex') === 'd0cf11e0') {
    signature = 'OLE2 (0xD0CF11E0)';
    formatDescription = 'Legacy Microsoft Office / MSI Compound Document';
  }

  return {
    signature,
    formatDescription,
    executableWarning,
  };
}
