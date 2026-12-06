/**
 * NexaVault Document Intelligence Studio - Smart Template & Entity Extraction Engine
 */

import {
  DocumentTemplateType,
  SMART_DOCUMENT_TEMPLATES,
  ExtractedFieldItem,
  ExtractedEntity,
  TemplateConfig,
} from './types';

export class TemplateEngine {
  /**
   * Automatically classify document text into the most probable template type
   */
  static classifyDocument(text: string): { type: DocumentTemplateType; confidence: number; label: string } {
    const lower = text.toLowerCase();
    let bestType: DocumentTemplateType = 'GENERAL';
    let highestScore = 0;

    const templates = Object.values(SMART_DOCUMENT_TEMPLATES);

    for (const tmpl of templates) {
      if (tmpl.type === 'GENERAL') continue;

      let score = 0;
      for (const kw of tmpl.keywords) {
        if (lower.includes(kw)) {
          score += 1;
        }
      }

      // Normalized score out of template keywords
      const ratio = score / tmpl.keywords.length;
      if (ratio > highestScore && score >= 2) {
        highestScore = ratio;
        bestType = tmpl.type;
      }
    }

    const confidence = Math.min(100, Math.round(highestScore * 100 * 1.5) || 50);

    return {
      type: bestType,
      confidence: bestType === 'GENERAL' ? 60 : Math.max(65, confidence),
      label: SMART_DOCUMENT_TEMPLATES[bestType].label,
    };
  }

  /**
   * Extract key named entities (Dates, Currency Amounts, Organizations, Reference Numbers)
   */
  static extractEntities(text: string, pageNumber: number = 1): ExtractedEntity[] {
    const entities: ExtractedEntity[] = [];

    // 1. Dates (e.g. September 02, 2025 | 2025-09-02 | 02/09/2025)
    const dateRegex = /\b(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+\d{4}|\d{4}-\d{2}-\d{2}|\d{1,2}[\/\.-]\d{1,2}[\/\.-]\d{2,4})\b/gi;
    const dateMatches = text.match(dateRegex);
    if (dateMatches) {
      const uniqueDates = Array.from(new Set(dateMatches)).slice(0, 8);
      uniqueDates.forEach((d) => {
        entities.push({
          type: 'DATE',
          text: d.trim(),
          pageNumber,
          confidence: 90,
        });
      });
    }

    // 2. Currency Amounts (e.g. $1,250.00 | ₹45,000 | USD 50,000 | EUR 2,500)
    const amountRegex = /(?:[\$€£₹]|USD|EUR|GBP|INR|Rs\.?)\s*\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?\b|\b\d{1,3}(?:,\d{3})*(?:\.\d{2})\s*(?:USD|EUR|INR)/gi;
    const amountMatches = text.match(amountRegex);
    if (amountMatches) {
      const uniqueAmounts = Array.from(new Set(amountMatches)).slice(0, 8);
      uniqueAmounts.forEach((a) => {
        entities.push({
          type: 'AMOUNT',
          text: a.trim(),
          pageNumber,
          confidence: 88,
        });
      });
    }

    // 3. Organizations (Company / University / Bank / Hospital / Authority suffixes)
    const orgRegex = /\b[A-Z][a-zA-Z0-9\s&]{2,30}\s(?:Limited|Ltd|Inc|LLC|Corporation|Corp|University|College|Institute|Bank|Authority|Pvt\s*Ltd)\b/g;
    const orgMatches = text.match(orgRegex);
    if (orgMatches) {
      const uniqueOrgs = Array.from(new Set(orgMatches)).slice(0, 6);
      uniqueOrgs.forEach((o) => {
        entities.push({
          type: 'ORGANIZATION',
          text: o.trim(),
          pageNumber,
          confidence: 85,
        });
      });
    }

    // 4. Reference Numbers (Scrip, ISIN, Policy, Invoice, ID, Registration)
    const refRegex = /\b(?:[A-Z0-9]{2,5}[-_][0-9]{3,8}|INE[A-Z0-9]{9}|\d{6,12}|[A-Z]{1,3}\d{6,8})\b/g;
    const refMatches = text.match(refRegex);
    if (refMatches) {
      const uniqueRefs = Array.from(new Set(refMatches)).slice(0, 6);
      uniqueRefs.forEach((r) => {
        entities.push({
          type: 'REFERENCE',
          text: r.trim(),
          pageNumber,
          confidence: 82,
        });
      });
    }

    return entities;
  }

  /**
   * Extract template fields for a document using rules + LLM precision
   */
  static async extractTemplateFields(
    text: string,
    templateType: DocumentTemplateType,
    pageCount: number = 1
  ): Promise<ExtractedFieldItem[]> {
    const config = SMART_DOCUMENT_TEMPLATES[templateType] || SMART_DOCUMENT_TEMPLATES.GENERAL;
    const fields: ExtractedFieldItem[] = [];

    // Truncate text context for safe prompt length
    const sampleText = text.slice(0, 4000);

    const apiKey = process.env.GROQ_API_KEY || process.env.OPENAI_API_KEY;
    const baseUrl = process.env.OPENAI_BASE_URL || 'https://api.groq.com/openai/v1';

    let llmExtracted: Record<string, { value: string | null; page?: number }> = {};

    if (apiKey) {
      try {
        const fieldListStr = config.fields
          .map((f) => `"${f.key}": "${f.description}"`)
          .join(',\n  ');

        const prompt = `You are an expert Document Intelligence entity extractor.
Examine the following document text and extract values for each requested field.

CRITICAL INSTRUCTIONS:
1. ONLY extract values directly supported by the text.
2. DO NOT invent, hallucinate, or assume missing values.
3. If a field value is not found in the document, set its value to null.
4. If found, also provide the source page number (1 to ${pageCount}) if identifiable.

Return a valid JSON object matching this schema:
{
  "fields": {
    ${fieldListStr}
  }
}

Document Text:
"""
${sampleText}
"""`;

        const response = await fetch(`${baseUrl}/chat/completions`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: 'openai/gpt-oss-20b',
            messages: [{ role: 'user', content: prompt }],
            response_format: { type: 'json_object' },
            temperature: 0.0,
            max_tokens: 800,
          }),
        });

        if (response.ok) {
          const data = await response.json();
          const content = data.choices?.[0]?.message?.content;
          if (content) {
            const parsed = JSON.parse(content);
            llmExtracted = parsed.fields || parsed;
          }
        }
      } catch (err) {
        console.error('LLM template extraction warning:', err);
      }
    }

    // Populate each field in the template definition
    for (const def of config.fields) {
      const extractedVal = llmExtracted[def.key];
      let valString: string | null = null;
      let pageNum: number | null = 1;

      if (extractedVal !== undefined && extractedVal !== null) {
        if (typeof extractedVal === 'object') {
          valString = (extractedVal as any).value ? String((extractedVal as any).value) : null;
          pageNum = (extractedVal as any).page || 1;
        } else {
          valString = String(extractedVal).trim();
        }
      }

      // Check for simple rule fallback if LLM was unavailable
      if (!valString && def.key === 'primaryDate') {
        const dMatch = sampleText.match(
          /\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},\s+\d{4}\b/i
        );
        if (dMatch) valString = dMatch[0];
      }

      fields.push({
        key: def.key,
        label: def.label,
        value: valString,
        confidence: valString ? 90 : 0,
        sourcePage: valString ? pageNum : null,
        sourceLocation: valString ? `Page ${pageNum}` : null,
        status: valString ? 'extracted' : 'inferred',
      });
    }

    return fields;
  }
}
