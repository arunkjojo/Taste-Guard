import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Barcode,
  FileText,
  Loader2,
  Mic,
  MicOff,
  ShieldAlert,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {
  getSampleVoicePrompts,
  OCR_SAMPLE_REPORTS,
  parseVoiceTranscript,
} from '../services/inputParser';
import { useTasteGuard } from '../store/TasteGuardContext';
import { Dish, LANGUAGE_META, OCRDraftReport, SupportedLanguage } from '../types/tasteguard';
import { MedicalReportCard } from './MedicalReportCard';
import { SafetyBadge } from './SafetyBadge';

export type MultimodalTab = 'voice' | 'ocr' | 'barcode';

interface MultimodalModalProps {
  initialTab: MultimodalTab;
  onClose: () => void;
  onSelectDish?: (dish: Dish) => void;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
}

export const MultimodalModal: React.FC<MultimodalModalProps> = ({
  initialTab,
  onClose,
  onSelectDish,
}) => {
  const {
    state,
    dishes,
    rankedDishes,
    setLanguage,
    setVoiceFilter,
    addOcrDraft,
    toggleOcrDraftItem,
    applyOcrDraft,
    addPantryItem,
    showToast,
  } = useTasteGuard();

  const [tab, setTab] = useState<MultimodalTab>(initialTab);
  const [transcript, setTranscript] = useState(state.voiceFilter?.rawTranscript ?? '');
  const [isListening, setIsListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const [barcodeValue, setBarcodeValue] = useState('8901058852414');
  const [barcodeResult, setBarcodeResult] = useState<Dish | null>(null);
  const [barcodeError, setBarcodeError] = useState<string | null>(null);

  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [pastedReport, setPastedReport] = useState('');

  const startVoiceCapture = () => {
    setVoiceError(null);
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SR) {
      setVoiceError(
        'Live microphone dictation is not supported in this browser. Pick a sample phrase below or type/upload audio.'
      );
      return;
    }
    try {
      const rec = new SR();
      rec.lang = LANGUAGE_META[state.language].speechCode;
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event) => {
        const spoken = event.results?.[0]?.[0]?.transcript ?? '';
        setTranscript(spoken);
        const parsed = parseVoiceTranscript(spoken, state.language, state.hardConstraints);
        setVoiceFilter(parsed);
        showToast('Voice filters parsed against your safety locks.', 'safe');
      };
      rec.onerror = (ev) => {
        setVoiceError(`Microphone error (${ev.error}). You can type or tap a multilingual sample.`);
        setIsListening(false);
      };
      rec.onend = () => setIsListening(false);
      recognitionRef.current = rec;
      rec.start();
      setIsListening(true);
    } catch {
      setVoiceError('Could not start microphone. Use text or a sample phrase below.');
      setIsListening(false);
    }
  };

  const stopVoiceCapture = () => {
    recognitionRef.current?.stop();
    setIsListening(false);
  };

  const handleApplyVoiceText = () => {
    if (!transcript.trim()) {
      setVoiceError('Say or type what you feel like eating first.');
      return;
    }
    const parsed = parseVoiceTranscript(transcript, state.language, state.hardConstraints);
    setVoiceFilter(parsed);
    if (parsed.blockedCravingNotes.length > 0) {
      showToast('Parsed with hard-lock protection active.', 'warn');
    } else {
      showToast('Voice preferences applied to Discover feed.', 'safe');
    }
  };

  const handleAudioUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const simulatedTranscript = `Voice clip (${file.name}): spicy crunchy dinner under 20 mins`;
    setTranscript(simulatedTranscript);
    const parsed = parseVoiceTranscript(simulatedTranscript, state.language, state.hardConstraints);
    setVoiceFilter(parsed);
    showToast(`Parsed audio upload "${file.name}"`, 'safe');
  };

  const handleSampleOcr = (kind: 'medical' | 'menu' | 'label') => {
    setOcrError(null);
    setOcrLoading(true);
    window.setTimeout(() => {
      const sample = OCR_SAMPLE_REPORTS[kind];
      addOcrDraft({
        ...sample,
        id: `ocr-${kind}-${Date.now()}`,
        extractedAt: new Date().toISOString(),
        applied: false,
      });
      setOcrLoading(false);
    }, 250);
  };

  const fileToBase64 = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const res = typeof reader.result === 'string' ? reader.result : '';
        const comma = res.indexOf(',');
        resolve(comma >= 0 ? res.slice(comma + 1) : res);
      };
      reader.onerror = () => reject(new Error('Could not read the selected file.'));
      reader.readAsDataURL(file);
    });

  const analyzeViaServer = async (payload: {
    fileName: string;
    mimeType?: string;
    base64Data?: string;
    textContent?: string;
  }) => {
    setOcrError(null);
    setOcrLoading(true);
    try {
      const res = await fetch('/api/analyze-medical-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          currentConstraints: state.hardConstraints,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        draft?: OCRDraftReport;
        error?: string;
      };
      if (!res.ok || !data.draft) {
        setOcrError(data.error || 'Could not analyze the report. Please try again.');
        return;
      }
      addOcrDraft(data.draft);
      setPastedReport('');
    } catch {
      setOcrError('Network error while analyzing report. Please check your connection and retry.');
    } finally {
      setOcrLoading(false);
    }
  };

  const handleOcrFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.size > 8 * 1024 * 1024) {
      setOcrError('Please upload a file smaller than 8 MB (JPG, PNG, WEBP, PDF, or TXT).');
      return;
    }

    const mime =
      file.type ||
      (file.name.toLowerCase().endsWith('.pdf')
        ? 'application/pdf'
        : file.name.toLowerCase().endsWith('.md')
        ? 'text/markdown'
        : file.name.toLowerCase().endsWith('.txt')
        ? 'text/plain'
        : '');

    if (mime.startsWith('text/') || file.name.toLowerCase().endsWith('.txt') || file.name.toLowerCase().endsWith('.md')) {
      try {
        const text = await file.text();
        await analyzeViaServer({ fileName: file.name, mimeType: 'text/plain', textContent: text });
      } catch {
        setOcrError('Could not read the text file.');
      }
      return;
    }

    const supportedBinary = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf'];
    if (!supportedBinary.includes(mime)) {
      setOcrError('Unsupported file format. Upload a photo (JPG, PNG, WEBP), PDF, or TXT report.');
      return;
    }

    try {
      const base64Data = await fileToBase64(file);
      await analyzeViaServer({ fileName: file.name, mimeType: mime, base64Data });
    } catch {
      setOcrError('Could not read the uploaded file.');
    }
  };

  const handleAnalyzePastedReport = async () => {
    const clean = pastedReport.trim();
    if (!clean) {
      setOcrError('Paste lab values or notes from your medical report first.');
      return;
    }
    await analyzeViaServer({
      fileName: 'Pasted Medical Report',
      mimeType: 'text/plain',
      textContent: clean,
    });
  };

  const handleAddIngredientToPantry = (name: string) => {
    addPantryItem({
      name,
      category: 'Produce',
      quantity: '1 pack',
      stockLevel: 'Full',
      expiresInDays: 14,
      allergens: [],
      sodiumMgPerServe: 15,
    });
  };

  const handleBarcodeLookup = () => {
    setBarcodeError(null);
    const clean = barcodeValue.trim();
    const found = dishes.find((d) => d.barcode === clean);
    if (found) {
      setBarcodeResult(found);
    } else {
      setBarcodeResult(null);
      setBarcodeError(
        `No exact catalog match for "${clean}". Use a sample barcode below or open Correction Loop manually.`
      );
    }
  };

  const parsedResult = state.voiceFilter;
  const matchedBarcodeRank = barcodeResult
    ? rankedDishes.find((r) => r.dish.id === barcodeResult.id)
    : undefined;

  return (
    <div
      className="fixed top-0 left-0 right-0 bottom-[calc(64px+env(safe-area-inset-bottom))] lg:bottom-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="multimodal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-full sm:max-h-[92vh] overflow-y-auto rounded-t-[24px] sm:rounded-[24px] bg-[#FFFFFF] border border-[#EAE6DF] p-5 sm:p-6 tg-sheet-enter"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="multimodal-title" className="text-lg font-bold text-[#1A1C1A]">
              Smart Input &amp; Safety Scan
            </h2>
            <p className="text-xs text-[#5E5F5D]">
              Voice, OCR medical/menu drafts, and barcode checks — hard rules always stay protected.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close smart input"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full hover:bg-[#FAF9F6]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="mt-4 grid grid-cols-3 gap-1 rounded-2xl bg-[#F1F1EE] p-1">
          {(
            [
              { id: 'voice', label: 'Voice', icon: Mic },
              { id: 'ocr', label: 'Medical Report', icon: FileText },
              { id: 'barcode', label: 'Barcode', icon: Barcode },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`min-h-[44px] flex items-center justify-center gap-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
                tab === id
                  ? 'bg-[#FFFFFF] text-[#1A1C1A] shadow-xs'
                  : 'text-[#5E5F5D] hover:text-[#1A1C1A]'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>

        {/* VOICE TAB */}
        {tab === 'voice' && (
          <div className="mt-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#5E5F5D]">Language</span>
              <div className="flex flex-wrap gap-1.5">
                {(['en', 'ml', 'hi', 'ta'] as SupportedLanguage[]).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => setLanguage(lang)}
                    className={`min-h-[36px] rounded-full px-3 text-xs font-semibold border transition-colors whitespace-nowrap ${
                      state.language === lang
                        ? 'border-[#E05A2B] bg-[#FFEDE8] text-[#AB3504]'
                        : 'border-[#EAE6DF] text-[#5E5F5D] hover:bg-[#FAF9F6]'
                    }`}
                  >
                    {LANGUAGE_META[lang].native}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-[#EAE6DF] bg-[#FAF9F6] p-4 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={isListening ? stopVoiceCapture : startVoiceCapture}
                  className={`min-h-[48px] inline-flex items-center gap-2 rounded-full px-5 text-sm font-semibold text-white transition-colors ${
                    isListening ? 'bg-[#DC2626]' : 'bg-[#E05A2B] hover:bg-[#c84d22]'
                  }`}
                >
                  {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                  {isListening ? 'Stop Listening' : 'Speak Craving'}
                </button>

                <label className="min-h-[48px] inline-flex items-center gap-2 rounded-full border border-[#EAE6DF] bg-[#FFFFFF] px-4 text-xs font-semibold text-[#1A1C1A] cursor-pointer hover:bg-[#FAF9F6]">
                  <Upload className="h-4 w-4 text-[#5E5F5D]" aria-hidden="true" />
                  Audio File
                  <input
                    type="file"
                    accept="audio/*"
                    onChange={handleAudioUpload}
                    className="sr-only"
                  />
                </label>
              </div>

              <textarea
                value={transcript}
                onChange={(e) => setTranscript(e.target.value)}
                rows={2}
                placeholder="Or type e.g. 'Something spicy and crunchy under 20 mins'"
                className="w-full rounded-xl border border-[#EAE6DF] bg-[#FFFFFF] p-3 text-sm text-[#1A1C1A]"
              />

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleApplyVoiceText}
                  className="min-h-[44px] rounded-full bg-[#1A1C1A] px-5 text-xs font-semibold text-white hover:bg-[#333633]"
                >
                  Parse Into Filters
                </button>
                {parsedResult && (
                  <button
                    type="button"
                    onClick={() => {
                      setVoiceFilter(null);
                      setTranscript('');
                    }}
                    className="min-h-[44px] rounded-full px-3 text-xs font-semibold text-[#5E5F5D] hover:text-[#1A1C1A]"
                  >
                    Clear Voice Filter
                  </button>
                )}
              </div>

              {voiceError && (
                <p className="text-xs font-medium text-[#92400E] bg-[#FEF3C7] rounded-xl px-3 py-2">
                  {voiceError}
                </p>
              )}
            </div>

            <div>
              <p className="text-xs font-semibold text-[#5E5F5D] mb-2">
                Try a {LANGUAGE_META[state.language].label} sample
              </p>
              <div className="flex flex-col gap-2">
                {getSampleVoicePrompts(state.language).map((phrase) => (
                  <button
                    key={phrase}
                    type="button"
                    onClick={() => {
                      setTranscript(phrase);
                      const parsed = parseVoiceTranscript(
                        phrase,
                        state.language,
                        state.hardConstraints
                      );
                      setVoiceFilter(parsed);
                    }}
                    className="min-h-[44px] text-left rounded-xl border border-[#EAE6DF] bg-[#FFFFFF] px-3.5 py-2 text-sm text-[#1A1C1A] hover:bg-[#FAF9F6] transition-colors"
                  >
                    “{phrase}”
                  </button>
                ))}
              </div>
            </div>

            {parsedResult && (
              <div className="rounded-2xl border border-[#EAE6DF] bg-[#FAF9F6] p-4 space-y-2">
                <p className="text-xs font-semibold text-[#006E2D]">Parsed Filter Summary</p>
                <p className="text-sm text-[#1A1C1A]">
                  Flavors:{' '}
                  <strong>
                    {parsedResult.requestedFlavors.length > 0
                      ? parsedResult.requestedFlavors.join(', ')
                      : 'Balanced'}
                  </strong>
                  {parsedResult.maxPrepMinutes ? ` · Under ${parsedResult.maxPrepMinutes} mins` : ''}
                </p>
                {parsedResult.blockedCravingNotes.map((note) => (
                  <p
                    key={note}
                    className="flex items-start gap-2 rounded-xl bg-[#FFEDEA] px-3 py-2 text-xs font-medium text-[#BA1A1A]"
                  >
                    <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                    {note}
                  </p>
                ))}
              </div>
            )}
          </div>
        )}

        {/* OCR / MEDICAL REPORT TAB */}
        {tab === 'ocr' && (
          <div className="mt-5 space-y-4">
            <div className="rounded-2xl border border-[#EAE6DF] bg-[#FAF9F6] p-4 space-y-3">
              <p className="text-sm font-bold text-[#1A1C1A]">
                Upload Medical Report for Food &amp; Ingredient Suggestions
              </p>
              <p className="text-xs text-[#5E5F5D] leading-relaxed">
                Upload a blood test, BP/HbA1c panel, or doctor&apos;s note (JPG, PNG, WEBP, PDF, or
                TXT, up to 8 MB). TasteGuard extracts lab markers and suggests safe foods,
                ingredients, and swaps — your safety locks only change after you tick and confirm.
              </p>

              <div className="flex flex-wrap gap-2">
                <label
                  className={`min-h-[44px] inline-flex items-center gap-2 rounded-full bg-[#E05A2B] px-5 text-xs font-semibold text-white cursor-pointer hover:bg-[#c84d22] ${
                    ocrLoading ? 'opacity-60 pointer-events-none' : ''
                  }`}
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  Upload Report (PDF / Photo)
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif,application/pdf,.txt,.md"
                    onChange={handleOcrFileUpload}
                    disabled={ocrLoading}
                    className="sr-only"
                  />
                </label>
                <button
                  type="button"
                  disabled={ocrLoading}
                  onClick={() => handleSampleOcr('medical')}
                  className="min-h-[44px] rounded-full border border-[#EAE6DF] bg-[#FFFFFF] px-3.5 text-xs font-semibold text-[#1A1C1A] hover:bg-[#F1F1EE]"
                >
                  Preview Sample Lab Report
                </button>
                <button
                  type="button"
                  disabled={ocrLoading}
                  onClick={() => handleSampleOcr('menu')}
                  className="min-h-[44px] rounded-full border border-[#EAE6DF] bg-[#FFFFFF] px-3.5 text-xs font-semibold text-[#5E5F5D] hover:bg-[#F1F1EE]"
                >
                  Sample Menu
                </button>
                <button
                  type="button"
                  disabled={ocrLoading}
                  onClick={() => handleSampleOcr('label')}
                  className="min-h-[44px] rounded-full border border-[#EAE6DF] bg-[#FFFFFF] px-3.5 text-xs font-semibold text-[#5E5F5D] hover:bg-[#F1F1EE]"
                >
                  Sample Label
                </button>
              </div>

              <div className="pt-2 border-t border-[#EAE6DF] space-y-2">
                <label htmlFor="paste-medical-report" className="block text-xs font-semibold text-[#5E5F5D]">
                  Or paste lab values / doctor notes directly
                </label>
                <textarea
                  id="paste-medical-report"
                  value={pastedReport}
                  onChange={(e) => setPastedReport(e.target.value)}
                  rows={3}
                  disabled={ocrLoading}
                  placeholder="e.g. HbA1c 6.8%, Fasting Glucose 124 mg/dL, BP 142/90 mmHg, LDL 156 mg/dL, allergic to peanuts"
                  className="w-full rounded-xl border border-[#EAE6DF] bg-[#FFFFFF] p-3 text-xs sm:text-sm text-[#1A1C1A]"
                />
                <button
                  type="button"
                  disabled={ocrLoading || !pastedReport.trim()}
                  onClick={handleAnalyzePastedReport}
                  className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full bg-[#1A1C1A] px-5 text-xs font-semibold text-white hover:bg-[#333633] disabled:opacity-45"
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Analyze Report &amp; Suggest Foods
                </button>
              </div>

              {ocrLoading && (
                <div className="flex items-center gap-2 rounded-xl bg-[#EAF9EE] px-3.5 py-2.5 text-xs font-semibold text-[#006E2D]">
                  <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
                  Reading report and matching safe foods &amp; ingredients…
                </div>
              )}

              {ocrError && (
                <div className="flex items-start gap-2 rounded-xl bg-[#FFEDEA] px-3.5 py-2.5 text-xs font-medium text-[#BA1A1A]">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{ocrError}</span>
                </div>
              )}
            </div>

            {state.ocrDrafts.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#EAE6DF] p-6 text-center text-sm text-[#5E5F5D]">
                No reports analyzed yet. Upload a PDF/photo, paste lab values, or tap{' '}
                <strong>Preview Sample Lab Report</strong> above.
              </div>
            ) : (
              <div className="space-y-4">
                {state.ocrDrafts.map((draft) => (
                  <MedicalReportCard
                    key={draft.id}
                    draft={draft}
                    rankedDishes={rankedDishes}
                    pantry={state.pantry}
                    onToggleItem={toggleOcrDraftItem}
                    onApplyDraft={applyOcrDraft}
                    onAddIngredientToPantry={handleAddIngredientToPantry}
                    onSelectDish={onSelectDish}
                    onCloseModal={onClose}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* BARCODE TAB */}
        {tab === 'barcode' && (
          <div className="mt-5 space-y-4">
            <div className="flex gap-2">
              <input
                type="text"
                inputMode="numeric"
                value={barcodeValue}
                onChange={(e) => setBarcodeValue(e.target.value)}
                aria-label="Barcode EAN number"
                placeholder="Enter EAN barcode"
                className="flex-1 min-w-0 min-h-[48px] rounded-xl border border-[#EAE6DF] bg-[#FAF9F6] px-4 text-sm tabular-nums text-[#1A1C1A]"
              />
              <button
                type="button"
                onClick={handleBarcodeLookup}
                className="min-h-[48px] rounded-full bg-[#E05A2B] px-5 text-sm font-semibold text-white hover:bg-[#c84d22] whitespace-nowrap"
              >
                Lookup
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {dishes
                .filter((d) => d.barcode)
                .map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => {
                      setBarcodeValue(d.barcode!);
                      setBarcodeResult(d);
                      setBarcodeError(null);
                    }}
                    className="min-h-[38px] rounded-full border border-[#EAE6DF] px-3 text-xs font-medium text-[#5E5F5D] hover:bg-[#FAF9F6] tabular-nums"
                  >
                    {d.barcode} · {d.name.split(' ')[0]}
                  </button>
                ))}
            </div>

            {barcodeError && (
              <div className="flex items-start gap-2 rounded-2xl bg-[#FEF3C7] p-3.5 text-xs font-medium text-[#92400E]">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{barcodeError}</span>
              </div>
            )}

            {barcodeResult && matchedBarcodeRank && (
              <div className="rounded-2xl border border-[#EAE6DF] bg-[#FAF9F6] p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[#5E5F5D] tabular-nums">
                      EAN {barcodeResult.barcode} · {barcodeResult.confidencePct}% confidence
                    </p>
                    <h3 className="text-base font-bold text-[#1A1C1A]">{barcodeResult.name}</h3>
                  </div>
                  <SafetyBadge status={matchedBarcodeRank.evaluation.status} />
                </div>
                <p className="text-xs text-[#5E5F5D] tabular-nums">
                  Sodium {matchedBarcodeRank.evaluation.adjustedNutrition.sodiumMg} mg · Sugar{' '}
                  {matchedBarcodeRank.evaluation.adjustedNutrition.sugarG} g · ₹{barcodeResult.costInr}
                </p>
                {matchedBarcodeRank.evaluation.hardLocks.length > 0 && (
                  <p className="text-xs font-medium text-[#BA1A1A]">
                    {matchedBarcodeRank.evaluation.hardLocks[0]}
                  </p>
                )}
                {onSelectDish && (
                  <button
                    type="button"
                    onClick={() => {
                      onSelectDish(barcodeResult);
                      onClose();
                    }}
                    className="min-h-[44px] w-full rounded-full bg-[#1A1C1A] text-xs font-semibold text-white hover:bg-[#333633]"
                  >
                    Inspect Dish &amp; Open 2-Tap Correction Loop
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
