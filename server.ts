import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const MAX_DECODED_BYTES = 8 * 1024 * 1024; // 8 MB max file size
const MAX_TEXT_CHARS = 40_000;

const ALLOWED_IMAGE_MIME = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);
const ALLOWED_DOC_MIME = new Set(['application/pdf']);
const ALLOWED_TEXT_MIME = new Set(['text/plain', 'text/markdown']);

const ALLOWED_ALLERGENS = new Set([
  'peanuts',
  'tree_nuts',
  'shellfish',
  'dairy',
  'gluten',
  'egg',
  'soy',
  'sesame',
]);

const CATALOG_DISHES = [
  { id: 'appam-veg-stew', name: 'Appam & Coconut Veg Stew', notes: 'Mild, gluten-free fermented rice hopper with light veg stew' },
  { id: 'karimeen-pollichathu', name: 'Karimeen Pollichathu', notes: 'Banana-leaf baked pearl spot fish, omega-3 rich, Kerala spices' },
  { id: 'ragi-dosa-mint', name: 'Crispy Ragi Millet Dosa', notes: 'Low-GI finger millet dosa with mint chutney, diabetic friendly' },
  { id: 'kerala-fish-curry', name: 'Kudampuli Fish Curry & Matta Rice', notes: 'Low-oil tamarind fish curry with high-fiber red matta rice' },
  { id: 'paneer-tikka-bowl', name: 'Charred Paneer Tikka Grain Bowl', notes: 'High-protein dairy paneer bowl (higher sodium ~630 mg)' },
  { id: 'herbed-low-na-paneer-bowl', name: 'Herbed Low-Sodium Paneer & Pepper Melt', notes: 'High-protein dairy bowl, low sodium ~340 mg' },
  { id: 'kerala-avial-matta', name: 'Kerala Avial & Matta Rice', notes: 'Mixed drumstick/ash-gourd vegetables in light coconut & curry leaves' },
  { id: 'tofu-herb-bowl', name: 'Smoked Tofu & Herb Millet Bowl', notes: 'Plant protein, soy-based, low sugar, heart friendly' },
  { id: 'idli-ginger-sambar', name: 'Steamed Idli & Low-Sodium Ginger Sambar', notes: 'Steamed, easy to digest, very low oil & sodium' },
  { id: 'oats-kanji-pepper', name: 'Warm Oats Pepper Kanji', notes: 'Soluble-fiber oats porridge, very gentle on BP, sugar, and cholesterol' },
  { id: 'med-lemon-chickpea', name: 'Lemon Herb Chickpea Salad', notes: 'High-fiber legume salad, low glycemic, potassium/heart friendly' },
];

const CATALOG_IDS = new Set(CATALOG_DISHES.map((d) => d.id));

const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    sourceTitle: { type: 'string', description: 'Short descriptive title of the uploaded medical report' },
    confidencePct: { type: 'integer', description: 'Extraction confidence from 0 to 100' },
    rawSummary: { type: 'string', description: 'Plain-language 1-3 sentence summary of key findings for food choices' },
    biomarkers: {
      type: 'array',
      description: 'Key lab values or clinical findings detected in the report',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          value: { type: 'string' },
          status: { type: 'string', enum: ['normal', 'borderline', 'high', 'low'] },
          note: { type: 'string' },
        },
        required: ['name', 'value', 'status'],
      },
    },
    recommendedFoods: {
      type: 'array',
      description: 'Specific safe foods/meals tailored to the report (including Kerala/Indian and everyday options)',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          reason: { type: 'string' },
          mealIdea: { type: 'string' },
          matchedDishId: { type: 'string' },
        },
        required: ['name', 'reason'],
      },
    },
    recommendedIngredients: {
      type: 'array',
      description: 'Specific beneficial whole ingredients/spices/grains to cook with based on the report',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          benefit: { type: 'string' },
          howToUse: { type: 'string' },
        },
        required: ['name', 'benefit', 'howToUse'],
      },
    },
    avoidIngredients: {
      type: 'array',
      description: 'Specific foods or ingredients to limit or avoid based on the report, each with a safer swap',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          reason: { type: 'string' },
          saferSwap: { type: 'string' },
        },
        required: ['name', 'reason', 'saferSwap'],
      },
    },
    draftRestrictions: {
      type: 'array',
      description: 'Proposed TasteGuard hard-limit updates requiring explicit user confirmation before applying',
      items: {
        type: 'object',
        properties: {
          kind: { type: 'string', enum: ['allergen', 'sodium_cap', 'sugar_cap', 'potassium_watch', 'dish_note'] },
          label: { type: 'string' },
          detail: { type: 'string' },
          severity: { type: 'string', enum: ['hard', 'caution', 'info'] },
          allergen: { type: 'string' },
          sodiumCapMg: { type: 'integer' },
          sugarCapG: { type: 'integer' },
          potassiumWatch: { type: 'boolean' },
        },
        required: ['kind', 'label', 'detail', 'severity'],
      },
    },
    disclaimer: { type: 'string' },
  },
  required: [
    'sourceTitle',
    'confidencePct',
    'rawSummary',
    'biomarkers',
    'recommendedFoods',
    'recommendedIngredients',
    'avoidIngredients',
    'draftRestrictions',
    'disclaimer',
  ],
};

let cachedAi: GoogleGenAI | null = null;
function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  if (!cachedAi) {
    cachedAi = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedAi;
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(n)));
}

function safeStr(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

interface AnalyzeRequestBody {
  fileName?: unknown;
  mimeType?: unknown;
  base64Data?: unknown;
  textContent?: unknown;
  currentConstraints?: {
    allergens?: unknown;
    sodiumCapMg?: unknown;
    sugarCapG?: unknown;
    saturatedFatCapG?: unknown;
    potassiumWatch?: unknown;
    dietaryRules?: unknown;
  };
}

function sanitizeDraftOutput(raw: Record<string, unknown>, fallbackTitle: string) {
  const now = Date.now();

  const rawBiomarkers = Array.isArray(raw.biomarkers) ? raw.biomarkers : [];
  const biomarkers = rawBiomarkers
    .slice(0, 12)
    .map((b) => {
      const obj = (b ?? {}) as Record<string, unknown>;
      const statusRaw = safeStr(obj.status, 20).toLowerCase();
      const status =
        statusRaw === 'high' || statusRaw === 'low' || statusRaw === 'borderline' || statusRaw === 'normal'
          ? statusRaw
          : 'normal';
      return {
        name: safeStr(obj.name, 80),
        value: safeStr(obj.value, 60),
        status,
        note: safeStr(obj.note, 180) || undefined,
      };
    })
    .filter((b) => b.name && b.value);

  const rawFoods = Array.isArray(raw.recommendedFoods) ? raw.recommendedFoods : [];
  const recommendedFoods = rawFoods
    .slice(0, 10)
    .map((f) => {
      const obj = (f ?? {}) as Record<string, unknown>;
      const dishIdCandidate = safeStr(obj.matchedDishId, 60);
      return {
        name: safeStr(obj.name, 90),
        reason: safeStr(obj.reason, 240),
        mealIdea: safeStr(obj.mealIdea, 160) || undefined,
        matchedDishId: CATALOG_IDS.has(dishIdCandidate) ? dishIdCandidate : undefined,
      };
    })
    .filter((f) => f.name && f.reason);

  const rawIng = Array.isArray(raw.recommendedIngredients) ? raw.recommendedIngredients : [];
  const recommendedIngredients = rawIng
    .slice(0, 12)
    .map((ing) => {
      const obj = (ing ?? {}) as Record<string, unknown>;
      return {
        name: safeStr(obj.name, 70),
        benefit: safeStr(obj.benefit, 200),
        howToUse: safeStr(obj.howToUse, 160),
      };
    })
    .filter((i) => i.name && i.benefit);

  const rawAvoid = Array.isArray(raw.avoidIngredients) ? raw.avoidIngredients : [];
  const avoidIngredients = rawAvoid
    .slice(0, 10)
    .map((a) => {
      const obj = (a ?? {}) as Record<string, unknown>;
      return {
        name: safeStr(obj.name, 80),
        reason: safeStr(obj.reason, 220),
        saferSwap: safeStr(obj.saferSwap, 160),
      };
    })
    .filter((a) => a.name && a.reason);

  const rawItems = Array.isArray(raw.draftRestrictions) ? raw.draftRestrictions : [];
  const items = rawItems
    .slice(0, 8)
    .map((it, idx) => {
      const obj = (it ?? {}) as Record<string, unknown>;
      const kindRaw = safeStr(obj.kind, 30);
      const kind =
        kindRaw === 'allergen' ||
        kindRaw === 'sodium_cap' ||
        kindRaw === 'sugar_cap' ||
        kindRaw === 'potassium_watch' ||
        kindRaw === 'dish_note'
          ? kindRaw
          : 'dish_note';
      const sevRaw = safeStr(obj.severity, 20);
      const severity = sevRaw === 'hard' || sevRaw === 'caution' || sevRaw === 'info' ? sevRaw : 'caution';

      const payload: Record<string, unknown> = {};
      if (kind === 'allergen') {
        const alg = safeStr(obj.allergen, 30).toLowerCase();
        if (ALLOWED_ALLERGENS.has(alg)) {
          payload.allergen = alg;
        }
      } else if (kind === 'sodium_cap' && typeof obj.sodiumCapMg === 'number' && Number.isFinite(obj.sodiumCapMg)) {
        payload.sodiumCapMg = clamp(obj.sodiumCapMg, 250, 900);
      } else if (kind === 'sugar_cap' && typeof obj.sugarCapG === 'number' && Number.isFinite(obj.sugarCapG)) {
        payload.sugarCapG = clamp(obj.sugarCapG, 5, 40);
      } else if (kind === 'potassium_watch') {
        payload.potassiumWatch = Boolean(obj.potassiumWatch ?? true);
      }

      return {
        id: `ai-med-${now}-${idx}`,
        kind,
        label: safeStr(obj.label, 120),
        detail: safeStr(obj.detail, 240),
        severity,
        payload,
        confirmed: false,
      };
    })
    .filter((it) => it.label);

  if (items.length === 0) {
    items.push({
      id: `ai-med-${now}-note`,
      kind: 'dish_note',
      label: 'Review findings with your doctor or dietitian',
      detail: 'No automatic hard safety-cap changes were triggered from this document.',
      severity: 'info',
      payload: {},
      confirmed: false,
    });
  }

  return {
    id: `ocr-ai-${now}`,
    sourceTitle: safeStr(raw.sourceTitle, 140) || fallbackTitle,
    sourceType: 'Medical Report' as const,
    extractedAt: new Date().toISOString(),
    confidencePct:
      typeof raw.confidencePct === 'number' && Number.isFinite(raw.confidencePct)
        ? clamp(raw.confidencePct, 30, 99)
        : 80,
    rawSummary: safeStr(raw.rawSummary, 600) || 'Medical report analyzed for dietary guidance.',
    biomarkers,
    recommendedFoods,
    recommendedIngredients,
    avoidIngredients,
    disclaimer:
      safeStr(raw.disclaimer, 280) ||
      'Educational food guidance only — not a medical diagnosis. Confirm dietary changes with your doctor or registered dietitian.',
    analysisSource: 'gemini' as const,
    items,
    applied: false,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/analyze-medical-report', async (req: Request, res: Response) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Medical report analysis is not configured yet. Please check your GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const body = (req.body ?? {}) as AnalyzeRequestBody;
    const fileName = safeStr(body.fileName, 140) || 'Medical Report';
    const mimeType = safeStr(body.mimeType, 80).toLowerCase();
    const base64Raw = typeof body.base64Data === 'string' ? body.base64Data.trim() : '';
    const textContent = typeof body.textContent === 'string' ? body.textContent.trim() : '';

    if (!base64Raw && !textContent) {
      res.status(400).json({ error: 'Please upload a medical report file or paste report text.' });
      return;
    }

    if (textContent && textContent.length > MAX_TEXT_CHARS) {
      res.status(400).json({ error: 'Pasted report text is too long. Please trim it to under 40,000 characters.' });
      return;
    }

    const existingAllergens = Array.isArray(body.currentConstraints?.allergens)
      ? body.currentConstraints!.allergens
          .map((a) => safeStr(a, 30).toLowerCase())
          .filter((a) => ALLOWED_ALLERGENS.has(a))
      : [];
    const existingSodiumCap =
      typeof body.currentConstraints?.sodiumCapMg === 'number' && Number.isFinite(body.currentConstraints.sodiumCapMg)
        ? clamp(body.currentConstraints.sodiumCapMg, 200, 2000)
        : 550;
    const existingSugarCap =
      typeof body.currentConstraints?.sugarCapG === 'number' && Number.isFinite(body.currentConstraints.sugarCapG)
        ? clamp(body.currentConstraints.sugarCapG, 4, 80)
        : 14;
    const existingRules = Array.isArray(body.currentConstraints?.dietaryRules)
      ? body.currentConstraints!.dietaryRules.map((r) => safeStr(r, 30)).filter(Boolean).slice(0, 6)
      : [];

    const catalogText = CATALOG_DISHES.map((d) => `- id: "${d.id}" | ${d.name} (${d.notes})`).join('\n');

    const promptText = `Analyze the attached medical report (or report text) and produce practical, safe food and ingredient recommendations tailored to TasteGuard.

User's existing safety profile (NEVER recommend foods or ingredients that violate these):
- Hard Allergens: ${existingAllergens.length ? existingAllergens.join(', ') : 'None listed'}
- Current Sodium Cap: ${existingSodiumCap} mg/serving
- Current Sugar Cap: ${existingSugarCap} g/serving
- Dietary Rules: ${existingRules.length ? existingRules.join(', ') : 'None'}

TasteGuard catalog dishes you may optionally link via matchedDishId when safe & relevant:
${catalogText}

Instructions:
1. Extract clear biomarkers/values with status (normal, borderline, high, low). If a document is unreadable or non-medical, note that clearly in rawSummary and leave biomarkers empty.
2. Suggest 5–8 specific safe foods/meals (Kerala/Indian and everyday options), explaining briefly why each fits the report.
3. Suggest 6–10 specific whole ingredients/spices/grains to use, with health benefit and practical cooking tip.
4. List 4–7 foods or ingredients to limit or avoid based on the findings, each with a safer swap.
5. Propose draftRestrictions ONLY if supported by the report (sodium_cap 350–600 mg/serving, sugar_cap 8–16 g/serving, potassium_watch, or allergens from [${Array.from(ALLOWED_ALLERGENS).join(', ')}]). Do NOT bypass existing allergens.
6. Include a brief educational-only disclaimer.`;

    const inputBlocks: Array<
      | { type: 'image'; mime_type: string; data: string }
      | { type: 'document'; mime_type: string; data: string }
      | { type: 'text'; text: string }
    > = [];

    if (base64Raw) {
      // Strip optional data-URI prefix if present
      const commaIdx = base64Raw.indexOf(',');
      const cleanedBase64 = commaIdx >= 0 && base64Raw.slice(0, commaIdx).includes('base64')
        ? base64Raw.slice(commaIdx + 1).trim()
        : base64Raw;

      const approxBytes = Math.floor((cleanedBase64.length * 3) / 4);
      if (approxBytes === 0 || approxBytes > MAX_DECODED_BYTES) {
        res.status(400).json({ error: 'Uploaded file must be between 1 byte and 8 MB.' });
        return;
      }

      if (ALLOWED_IMAGE_MIME.has(mimeType)) {
        inputBlocks.push({ type: 'image', mime_type: mimeType, data: cleanedBase64 });
      } else if (ALLOWED_DOC_MIME.has(mimeType)) {
        inputBlocks.push({ type: 'document', mime_type: mimeType, data: cleanedBase64 });
      } else if (ALLOWED_TEXT_MIME.has(mimeType)) {
        const decodedText = Buffer.from(cleanedBase64, 'base64').toString('utf8').slice(0, MAX_TEXT_CHARS);
        inputBlocks.push({ type: 'text', text: `Report file (${fileName}):\n${decodedText}` });
      } else {
        res.status(400).json({
          error: 'Unsupported file type. Upload a JPG, PNG, WEBP image, PDF, or plain text report.',
        });
        return;
      }
    }

    if (textContent) {
      inputBlocks.push({ type: 'text', text: `Report text (${fileName}):\n${textContent}` });
    }

    inputBlocks.push({ type: 'text', text: promptText });

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction:
          'You are a careful clinical nutrition extraction assistant inside TasteGuard. Read lab values accurately without hallucinating numbers that are not visible in the document. Always strictly respect the user’s existing hard allergies and dietary rules when recommending foods or ingredients. Respond strictly in JSON matching the provided schema.',
        input: inputBlocks,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: RESPONSE_SCHEMA,
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({
          error: 'The analyzer returned an empty response. Try a clearer image or paste the lab values as text.',
        });
        return;
      }

      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(rawText) as Record<string, unknown>;
      } catch {
        res.status(502).json({
          error: 'Could not read structured recommendations from the report. Please retry with a clearer upload.',
        });
        return;
      }

      const draft = sanitizeDraftOutput(parsed, fileName);
      res.json({ draft });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      const status =
        typeof err === 'object' && err !== null && 'status' in err && typeof (err as { status?: unknown }).status === 'number'
          ? (err as { status: number }).status
          : 500;

      if (status === 401 || status === 403 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(message)) {
        res.status(403).json({
          error: 'Please check your GEMINI_API_KEY in Settings > Secrets and try again.',
        });
        return;
      }
      if (status === 429 || /RESOURCE_EXHAUSTED/i.test(message)) {
        res.status(429).json({
          error: 'Analysis quota temporarily reached. Please wait a moment and try again.',
        });
        return;
      }
      res.status(502).json({
        error: 'Unable to analyze the medical report right now. Please try again shortly.',
      });
    }
  });

  // --- Route 2: Multilingual Voice-to-Ingredient & Craving Parser (Gemini Structured Output) ---
  const CRAVING_SCHEMA = {
    type: 'object',
    properties: {
      dish_type: { type: 'string', description: 'Primary requested dish or category, lowercase singular/short (e.g., "pizza", "dosa", "biryani", "salad", "fish curry"). Empty string if unspecified.' },
      included_ingredients: {
        type: 'array',
        items: { type: 'string' },
        description: 'Desired ingredients, toppings, or add-ons requested (e.g., ["cheese", "extra sauce", "pepper"]).',
      },
      modifications: {
        type: 'array',
        items: { type: 'string' },
        description: 'Preparation, texture, spice, salt, oil, or sugar modifications (e.g., ["low salt", "juicy texture", "extra cheese", "less spicy"]).',
      },
      allergies_excluded: {
        type: 'array',
        items: { type: 'string' },
        description: 'Allergens or ingredients explicitly excluded by the user OR present in their saved hard allergy profile (lowercase names like "peanuts", "shellfish", "dairy", "gluten").',
      },
      spice_level: {
        type: 'string',
        enum: ['mild', 'medium', 'spicy', 'unspecified'],
      },
      summary_en: { type: 'string', description: 'Concise 1-sentence English summary of the custom dish request.' },
      summary_ml: { type: 'string', description: 'Concise 1-sentence Malayalam summary of the custom dish request.' },
    },
    required: [
      'dish_type',
      'included_ingredients',
      'modifications',
      'allergies_excluded',
      'spice_level',
      'summary_en',
      'summary_ml',
    ],
  };

  app.post('/api/parse-craving', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as {
      text?: unknown;
      language?: unknown;
      savedAllergens?: unknown;
      sodiumCapMg?: unknown;
      sugarCapG?: unknown;
    };

    const text = safeStr(body.text, 800);
    if (!text) {
      res.status(400).json({ error: 'Please speak or type what you would like to eat.' });
      return;
    }

    const savedAllergens = Array.isArray(body.savedAllergens)
      ? body.savedAllergens.map((a) => safeStr(a, 30).toLowerCase()).filter((a) => ALLOWED_ALLERGENS.has(a))
      : [];
    const sodiumCapMg =
      typeof body.sodiumCapMg === 'number' && Number.isFinite(body.sodiumCapMg)
        ? clamp(body.sodiumCapMg, 200, 2000)
        : 550;
    const sugarCapG =
      typeof body.sugarCapG === 'number' && Number.isFinite(body.sugarCapG)
        ? clamp(body.sugarCapG, 4, 80)
        : 14;
    const language = safeStr(body.language, 10) || 'en';

    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Craving parser is not configured yet. Please check your GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction:
          'You are TasteGuard’s multilingual food craving and chef-instruction parser (fluent in Malayalam, English, Manglish, Hindi, and Tamil). Translate colloquial requests (like Malayalam "ജ്യൂസി" -> "juicy texture", "ഉപ്പ് കുറച്ച്" -> "low salt", "എക്സ്ട്രാ ചീസ്" -> "extra cheese", "കടല വേണ്ട" -> "peanuts") into normalized English fields while providing accurate summaries in BOTH English (summary_en) and Malayalam (summary_ml). NEVER remove or weaken saved hard allergens. Output strictly JSON matching the schema.',
        input: `User utterance (language hint: ${language}): "${text}"\nSaved hard allergen exclusions (MUST ALWAYS appear in allergies_excluded): ${savedAllergens.join(', ') || 'none'}\nSaved medical limits: Sodium <= ${sodiumCapMg} mg/serve, Sugar <= ${sugarCapG} g/serve.`,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: CRAVING_SCHEMA,
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'Empty parser response. Please try phrasing your request again.' });
        return;
      }

      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(rawText) as Record<string, unknown>;
      } catch {
        res.status(502).json({ error: 'Could not parse structured requirements. Please retry.' });
        return;
      }

      const cleanList = (arr: unknown, limit = 10): string[] => {
        if (!Array.isArray(arr)) return [];
        const seen = new Set<string>();
        const out: string[] = [];
        for (const item of arr) {
          const val = safeStr(item, 48).toLowerCase();
          if (val && !seen.has(val)) {
            seen.add(val);
            out.push(val);
          }
          if (out.length >= limit) break;
        }
        return out;
      };

      const extractedAllergies = cleanList(parsed.allergies_excluded, 12);
      const mergedAllergies = Array.from(new Set([...savedAllergens, ...extractedAllergies]));
      const spiceRaw = safeStr(parsed.spice_level, 20).toLowerCase();
      const spice_level =
        spiceRaw === 'mild' || spiceRaw === 'medium' || spiceRaw === 'spicy' ? spiceRaw : 'unspecified';

      res.json({
        parsed: {
          raw_text: text,
          dish_type: safeStr(parsed.dish_type, 60).toLowerCase(),
          included_ingredients: cleanList(parsed.included_ingredients, 10),
          modifications: cleanList(parsed.modifications, 10),
          allergies_excluded: mergedAllergies,
          spice_level,
          summary_en: safeStr(parsed.summary_en, 240) || `Custom request: ${text}`,
          summary_ml: safeStr(parsed.summary_ml, 280) || text,
          source: 'gemini',
        },
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      const status =
        typeof err === 'object' && err !== null && 'status' in err && typeof (err as { status?: unknown }).status === 'number'
          ? (err as { status: number }).status
          : 500;
      if (status === 401 || status === 403 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(message)) {
        res.status(403).json({ error: 'Please check your GEMINI_API_KEY in Settings > Secrets.' });
        return;
      }
      if (status === 429 || /RESOURCE_EXHAUSTED/i.test(message)) {
        res.status(429).json({ error: 'Parser quota temporarily reached. Try again in a moment.' });
        return;
      }
      res.status(502).json({ error: 'Unable to parse your craving right now. Please try again.' });
    }
  });

  // --- Route 3: Google Maps Places API (New) "Open Now" Nearby Proxy ---
  const haversineKm = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
    const R = 6371;
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
  };

  app.post('/api/places-open-now', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as {
      lat?: unknown;
      lng?: unknown;
      radiusMeters?: unknown;
    };

    const lat = typeof body.lat === 'number' && Number.isFinite(body.lat) && body.lat >= -90 && body.lat <= 90 ? body.lat : null;
    const lng = typeof body.lng === 'number' && Number.isFinite(body.lng) && body.lng >= -180 && body.lng <= 180 ? body.lng : null;
    if (lat === null || lng === null) {
      res.status(400).json({ error: 'Valid latitude and longitude coordinates are required.' });
      return;
    }

    const radiusMeters =
      typeof body.radiusMeters === 'number' && Number.isFinite(body.radiusMeters)
        ? clamp(body.radiusMeters, 500, 15000)
        : 5000;

    const mapsKey = process.env.VITE_GOOGLE_MAPS_API_KEY?.trim() || process.env.GOOGLE_MAPS_API_KEY?.trim();
    if (!mapsKey) {
      res.json({ source: 'fallback', reason: 'no_key', places: [] });
      return;
    }

    const fieldMask = [
      'places.id',
      'places.displayName',
      'places.shortFormattedAddress',
      'places.formattedAddress',
      'places.location',
      'places.primaryTypeDisplayName',
      'places.types',
      'places.rating',
      'places.userRatingCount',
      'places.priceLevel',
      'places.currentOpeningHours',
      'places.regularOpeningHours',
      'places.parkingOptions',
      'places.outdoorSeating',
      'places.delivery',
      'places.dineIn',
      'places.servesVegetarianFood',
      'places.googleMapsUri',
    ].join(',');

    try {
      const apiRes = await fetch('https://places.googleapis.com/v1/places:searchNearby', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': mapsKey,
          'X-Goog-FieldMask': fieldMask,
          'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
        },
        body: JSON.stringify({
          includedTypes: ['restaurant'],
          maxResultCount: 15,
          rankPreference: 'DISTANCE',
          locationRestriction: {
            circle: {
              center: { latitude: lat, longitude: lng },
              radius: radiusMeters,
            },
          },
        }),
      });

      if (apiRes.status === 429) {
        const errPayload = (await apiRes.json().catch(() => ({}))) as { error?: { status?: string; message?: string } };
        res.status(429).json({
          source: 'fallback',
          quotaExceeded: true,
          error: errPayload.error?.message || 'Google Maps Platform quota reached.',
          places: [],
        });
        return;
      }

      if (!apiRes.ok) {
        const errPayload = (await apiRes.json().catch(() => ({}))) as { error?: { status?: string; message?: string } };
        // Do NOT retry 403/400 per Places guardrails
        res.json({
          source: 'fallback',
          reason: errPayload.error?.status || `http_${apiRes.status}`,
          quotaExceeded: errPayload.error?.status === 'RESOURCE_EXHAUSTED',
          error: errPayload.error?.message,
          places: [],
        });
        return;
      }

      const data = (await apiRes.json()) as { places?: Array<Record<string, unknown>> };
      const rawPlaces = Array.isArray(data.places) ? data.places : [];

      const mapped = rawPlaces
        .map((p) => {
          const curHours = (p.currentOpeningHours ?? p.regularOpeningHours ?? {}) as {
            openNow?: boolean;
            nextCloseTime?: string;
            weekdayDescriptions?: string[];
          };
          const openNow = curHours.openNow === true;
          if (!openNow) return null; // Strictly Open Now

          const loc = (p.location ?? {}) as { latitude?: number; longitude?: number };
          const pLat = typeof loc.latitude === 'number' ? loc.latitude : lat;
          const pLng = typeof loc.longitude === 'number' ? loc.longitude : lng;
          const distanceKm = haversineKm(lat, lng, pLat, pLng);

          const priceRaw = safeStr(p.priceLevel, 40);
          const budgetTier: '₹' | '₹₹' | '₹₹₹' =
            priceRaw.includes('INEXPENSIVE') || priceRaw.includes('FREE')
              ? '₹'
              : priceRaw.includes('EXPENSIVE')
              ? '₹₹₹'
              : '₹₹';

          const parkingObj = (p.parkingOptions ?? {}) as Record<string, boolean>;
          const parking: string[] = [];
          if (parkingObj.freeParkingLot || parkingObj.paidParkingLot || parkingObj.valetParking || parkingObj.freeGarageParking) {
            parking.push('Dedicated Car');
          }
          if (parkingObj.freeStreetParking || parkingObj.paidStreetParking) {
            parking.push('Street');
          }
          if (parking.length === 0) parking.push('Street');

          const features: string[] = [];
          if (p.delivery === true) features.push('Delivery');
          if (p.dineIn === true) features.push('Dine-In');
          if (p.outdoorSeating === true) features.push('Outdoor Seating');
          if (p.servesVegetarianFood === true) features.push('Vegetarian Options');

          let closesAtLabel = 'Open Now';
          if (typeof curHours.nextCloseTime === 'string') {
            const closeDate = new Date(curHours.nextCloseTime);
            if (!Number.isNaN(closeDate.getTime())) {
              closesAtLabel = `Open Now • Closes ${closeDate.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
            }
          }

          const displayObj = (p.displayName ?? {}) as { text?: string };
          const primaryTypeObj = (p.primaryTypeDisplayName ?? {}) as { text?: string };
          const types = Array.isArray(p.types) ? p.types.map((t) => safeStr(t, 40)).filter(Boolean) : [];
          const address = safeStr(p.shortFormattedAddress, 140) || safeStr(p.formattedAddress, 160) || 'Nearby';
          const mapsUriRaw = safeStr(p.googleMapsUri, 300);
          const googleMapsUri = mapsUriRaw.startsWith('https://') ? mapsUriRaw : undefined;

          return {
            id: `gmp-${safeStr(p.id, 80)}`,
            name: safeStr(displayObj.text, 100) || 'Local Restaurant',
            neighborhood: address,
            city: '',
            cuisine: safeStr(primaryTypeObj.text, 60) || types[0]?.replace(/_/g, ' ') || 'Restaurant',
            types,
            distanceKm,
            deliveryEtaMins: Math.max(15, Math.min(60, Math.round(14 + distanceKm * 6))),
            rating: typeof p.rating === 'number' ? Math.round(p.rating * 10) / 10 : 4.2,
            reviewCount: typeof p.userRatingCount === 'number' ? p.userRatingCount : 0,
            budgetTier,
            avgForTwoInr: budgetTier === '₹' ? 350 : budgetTier === '₹₹₹' ? 1300 : 700,
            parking,
            features,
            chefCardFriendly: true,
            openNow: true,
            closesAtLabel,
            openHours: curHours.weekdayDescriptions?.[0] || closesAtLabel,
            googleMapsUri,
            source: 'google_places' as const,
            lat: pLat,
            lng: pLng,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null)
        .sort((a, b) => a.distanceKm - b.distanceKm);

      res.json({
        source: 'google_places',
        places: mapped,
      });
    } catch {
      res.json({
        source: 'fallback',
        reason: 'network_error',
        places: [],
      });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TasteGuard server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start TasteGuard server:', err);
  process.exit(1);
});
