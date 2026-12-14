import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarRange,
  CheckCircle2,
  FileText,
  Loader2,
  Plus,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wand2,
  X,
  XCircle,
} from 'lucide-react';
import type {
  EditorialPagePlan,
  NewsApprovalStatus,
  NewsBoxFormat,
  NewsCategory,
  NewsDraft,
  NewsLengthVariant,
  NewsVerificationStatus,
  NewspaperPage,
} from '../types/newspaper';
import { areTextsDuplicate, collectProjectHeadlines } from '../services/layoutValidator';
import { findDuplicateMatchInProject } from '../services/layoutComposer';
import { checkNewsAiStatus, runNewsAiAction, type NewsAiAction } from '../services/newsAiService';
import {
  DEFAULT_EIGHT_PAGE_PLAN,
  readEditorialPlan,
  saveEditorialPlan,
} from '../data/editorialPlan';

export type { NewsDraft };

const KEY = 'newspaper-news-drafts-v1';

export const NEWS_CATEGORIES: Array<{ value: NewsCategory; label: string }> = [
  { value: 'Maharashtra', label: 'महाराष्ट्र (Maharashtra)' },
  { value: 'District', label: 'जिल्हा (District)' },
  { value: 'Local', label: 'स्थानिक (Local)' },
  { value: 'National', label: 'राष्ट्रीय (National)' },
  { value: 'Politics', label: 'राजकारण (Politics)' },
  { value: 'Agriculture', label: 'कृषी (Agriculture)' },
  { value: 'Business', label: 'व्यापार / अर्थ (Business)' },
  { value: 'Education', label: 'शिक्षण (Education)' },
  { value: 'Crime', label: 'गुन्हे / पोलीस (Crime)' },
  { value: 'Sports', label: 'क्रीडा (Sports)' },
  { value: 'Technology', label: 'तंत्रज्ञान (Technology)' },
  { value: 'Health', label: 'आरोग्य (Health)' },
  { value: 'Public Interest', label: 'जनहित / विशेष (Public Interest)' },
];

export const BOX_FORMAT_OPTIONS: Array<{ value: NewsBoxFormat; label: string }> = [
  { value: 'standard', label: 'सामान्य बातमी (Standard Article)' },
  { value: 'fact-box', label: 'माहिती चौकट (Fact Box)' },
  { value: 'public-info', label: 'जनहित सूचना चौकट (Public Info)' },
  { value: 'district-brief', label: 'जिल्हा संक्षिप्त (District Brief)' },
];

function normalizeDraft(raw: Partial<NewsDraft>): NewsDraft {
  const today = new Date().toISOString().slice(0, 10);
  return {
    id: raw.id || `news-${Date.now()}`,
    headline: raw.headline || '',
    subheadline: raw.subheadline || '',
    byline: raw.byline || '',
    body: raw.body || '',
    category: raw.category || 'Maharashtra',
    language: raw.language || 'Marathi',
    lengthVariant: raw.lengthVariant || 'medium',
    boxFormat: raw.boxFormat || 'standard',
    targetPageNumber: raw.targetPageNumber,
    publicationDate: raw.publicationDate || today,
    verificationStatus: raw.verificationStatus || 'verified',
    approvalStatus: raw.approvalStatus || 'approved',
    verificationLabel: raw.verificationLabel,
    imageSrc: raw.imageSrc,
    updatedAt: raw.updatedAt || new Date().toISOString(),
  };
}

export const readNewsDrafts = (): NewsDraft[] => {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) || '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => normalizeDraft(item as Partial<NewsDraft>));
  } catch {
    return [];
  }
};

export const saveNewsDrafts = (items: NewsDraft[]) => {
  localStorage.setItem(KEY, JSON.stringify(items));
};

interface NewsManagerModalProps {
  pages?: NewspaperPage[];
  activePageNumber?: number;
  onClose: () => void;
  onInsert: (draft: NewsDraft) => void;
}

export const NewsManagerModal: React.FC<NewsManagerModalProps> = ({
  pages = [],
  activePageNumber = 1,
  onClose,
  onInsert,
}) => {
  const [items, setItems] = useState<NewsDraft[]>(readNewsDrafts);
  const [selected, setSelected] = useState<string | null>(null);
  const [filterTab, setFilterTab] = useState<'all' | 'approved' | 'pending' | 'ai-sample'>('all');
  const [modalMode, setModalMode] = useState<'editor' | 'planner'>('editor');
  const [editorialPlan, setEditorialPlan] = useState<EditorialPagePlan[]>(readEditorialPlan);

  const todayIso = new Date().toISOString().slice(0, 10);
  const [headline, setHeadline] = useState('');
  const [subheadline, setSubheadline] = useState('');
  const [byline, setByline] = useState('रत्नागिरी | प्रतिनिधी');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState<NewsCategory>('Maharashtra');
  const [language, setLanguage] = useState<'Marathi' | 'Hindi' | 'English'>('Marathi');
  const [lengthVariant, setLengthVariant] = useState<NewsLengthVariant>('medium');
  const [boxFormat, setBoxFormat] = useState<NewsBoxFormat>('standard');
  const [targetPageNumber, setTargetPageNumber] = useState<number>(activePageNumber);
  const [publicationDate, setPublicationDate] = useState(todayIso);
  const [verificationStatus, setVerificationStatus] =
    useState<NewsVerificationStatus>('verified');
  const [approvalStatus, setApprovalStatus] = useState<NewsApprovalStatus>('approved');
  const [topicPrompt, setTopicPrompt] = useState('');

  const [aiAvailable, setAiAvailable] = useState<boolean | null>(null);
  const [aiLoading, setAiLoading] = useState<NewsAiAction | null>(null);
  const [plannerLoadingPage, setPlannerLoadingPage] = useState<number | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  useEffect(() => {
    saveNewsDrafts(items);
  }, [items]);

  useEffect(() => {
    saveEditorialPlan(editorialPlan);
  }, [editorialPlan]);

  useEffect(() => {
    checkNewsAiStatus().then((st) => setAiAvailable(st.available));
  }, []);

  const existingHeadlines = useMemo(() => {
    const pageHeadlines = collectProjectHeadlines(pages);
    const draftHeadlines = items
      .filter((d) => d.id !== selected && d.headline.trim())
      .map((d) => d.headline.trim());
    return Array.from(new Set([...pageHeadlines, ...draftHeadlines]));
  }, [pages, items, selected]);

  const duplicateWarning = useMemo(() => {
    if (!headline.trim() && body.trim().length < 60) return null;
    const pageDup = findDuplicateMatchInProject(headline, body, pages);
    if (pageDup) {
      return `पान ${pageDup.pageNumber} वर ही बातमी/मथळा आधीच आहे ("${pageDup.matchedHeadline.slice(0, 36)}…")`;
    }
    const draftDup = items.find(
      (d) =>
        d.id !== selected &&
        ((headline.trim().length >= 8 && areTextsDuplicate(headline, d.headline)) ||
          (body.trim().length >= 80 &&
            d.body.trim().length >= 80 &&
            areTextsDuplicate(body.slice(0, 300), d.body.slice(0, 300))))
    );
    if (draftDup) {
      return `Draft यादीत मिळताजुळता मथळा/मजकूर आधीच जतन आहे ("${draftDup.headline.slice(0, 36)}…")`;
    }
    return null;
  }, [headline, body, pages, items, selected]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (filterTab === 'approved') return item.approvalStatus === 'approved';
      if (filterTab === 'pending') return item.approvalStatus === 'pending';
      if (filterTab === 'ai-sample') return item.verificationStatus === 'ai-sample';
      return true;
    });
  }, [items, filterTab]);

  const reset = () => {
    setSelected(null);
    setHeadline('');
    setSubheadline('');
    setByline('रत्नागिरी | प्रतिनिधी');
    setBody('');
    setCategory('Maharashtra');
    setLanguage('Marathi');
    setLengthVariant('medium');
    setBoxFormat('standard');
    setTargetPageNumber(activePageNumber);
    setPublicationDate(todayIso);
    setVerificationStatus('verified');
    setApprovalStatus('approved');
    setTopicPrompt('');
    setAiError(null);
    setStatusNote(null);
  };

  const buildCurrentDraft = (override?: Partial<NewsDraft>): NewsDraft => ({
    id: selected || `news-${Date.now()}`,
    headline: headline.trim(),
    subheadline: subheadline.trim(),
    byline: byline.trim(),
    body: body.trim(),
    category,
    language,
    lengthVariant,
    boxFormat,
    targetPageNumber,
    publicationDate: publicationDate || todayIso,
    verificationStatus: override?.verificationStatus ?? verificationStatus,
    approvalStatus: override?.approvalStatus ?? approvalStatus,
    verificationLabel:
      (override?.verificationStatus ?? verificationStatus) === 'ai-sample'
        ? 'AI Sample / Verification Required'
        : undefined,
    updatedAt: new Date().toISOString(),
  });

  const saveDraft = (override?: Partial<NewsDraft>): NewsDraft | null => {
    if (!headline.trim() || !body.trim()) return null;
    const draft = buildCurrentDraft(override);
    setItems((prev) =>
      selected ? prev.map((x) => (x.id === selected ? draft : x)) : [draft, ...prev]
    );
    setSelected(draft.id);
    if (override?.verificationStatus) setVerificationStatus(override.verificationStatus);
    if (override?.approvalStatus) setApprovalStatus(override.approvalStatus);
    setStatusNote('Draft जतन झाले.');
    return draft;
  };

  const loadDraftIntoForm = (n: NewsDraft) => {
    setModalMode('editor');
    setSelected(n.id);
    setHeadline(n.headline);
    setSubheadline(n.subheadline);
    setByline(n.byline);
    setBody(n.body);
    setCategory(n.category);
    setLanguage(n.language);
    setLengthVariant(n.lengthVariant);
    setBoxFormat(n.boxFormat || 'standard');
    setTargetPageNumber(n.targetPageNumber ?? activePageNumber);
    setPublicationDate(n.publicationDate);
    setVerificationStatus(n.verificationStatus);
    setApprovalStatus(n.approvalStatus);
    setAiError(null);
    setStatusNote(null);
  };

  const triggerAi = async (action: NewsAiAction, forcedLength?: NewsLengthVariant) => {
    setAiError(null);
    setStatusNote(null);
    const targetLen = forcedLength || lengthVariant;
    if (forcedLength) setLengthVariant(forcedLength);
    setAiLoading(action);
    try {
      const res = await runNewsAiAction({
        action,
        language,
        category,
        lengthVariant: targetLen,
        boxFormat,
        topic: topicPrompt,
        headline,
        subheadline,
        body,
        existingHeadlines,
      });

      setHeadline(res.headline);
      setSubheadline(res.subheadline);
      setByline(res.byline);
      setBody(res.body);
      setCategory(res.category);
      setPublicationDate(res.publicationDate);
      setVerificationStatus('ai-sample');
      setApprovalStatus('pending');
      setStatusNote(
        'AI Sample / Verification Required तयार झाले — कृपया तथ्य तपासून Approve करा.'
      );
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI प्रक्रिया अयशस्वी झाली.');
    } finally {
      setAiLoading(null);
    }
  };

  const handleGenerateForPlannedPage = async (plan: EditorialPagePlan, formatOverride?: NewsBoxFormat) => {
    setAiError(null);
    setStatusNote(null);
    setPlannerLoadingPage(plan.pageNumber);
    const chosenCat = plan.categories[0] || 'Maharashtra';
    const chosenFormat: NewsBoxFormat = formatOverride || (plan.includeFactBox ? 'fact-box' : 'standard');
    const chosenLen: NewsLengthVariant =
      chosenFormat !== 'standard' ? 'short' : plan.pageNumber === 1 ? 'long' : 'medium';
    try {
      const res = await runNewsAiAction({
        action: 'generate-article',
        language,
        category: chosenCat,
        lengthVariant: chosenLen,
        boxFormat: chosenFormat,
        topic: `${plan.titleMr} — ${plan.summaryMr}`,
        existingHeadlines,
      });
      const newDraft = normalizeDraft({
        id: `news-${Date.now()}`,
        headline: res.headline,
        subheadline: res.subheadline,
        byline: res.byline,
        body: res.body,
        category: res.category,
        language,
        lengthVariant: chosenLen,
        boxFormat: chosenFormat,
        targetPageNumber: plan.pageNumber,
        publicationDate: res.publicationDate,
        verificationStatus: 'ai-sample',
        approvalStatus: 'pending',
        verificationLabel: 'AI Sample / Verification Required',
        updatedAt: new Date().toISOString(),
      });
      setItems((prev) => [newDraft, ...prev]);
      loadDraftIntoForm(newDraft);
      setStatusNote(
        `पान ${plan.pageNumber} साठी AI Sample मसुदा तयार झाला — कृपया तथ्य तपासून Approve करा.`
      );
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI प्रक्रिया अयशस्वी झाली.');
    } finally {
      setPlannerLoadingPage(null);
    }
  };

  const handleInsertClick = () => {
    if (!headline.trim() || !body.trim()) return;
    const ensured = saveDraft({
      approvalStatus: 'approved',
    });
    if (ensured) {
      onInsert(ensured);
    }
  };

  const wordCount = body.trim() ? body.trim().split(/\s+/).length : 0;

  return (
    <div className="fixed inset-0 z-[80] bg-slate-950/75 flex items-center justify-center p-3">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-6xl max-h-[93vh] flex flex-col overflow-hidden border border-slate-200">
        <header className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50">
          <div>
            <h2 className="font-bold text-slate-900 text-base">
              बातमी व्यवस्थापन व AI संपादन कक्ष (News Manager &amp; 8-Page Planner)
            </h2>
            <p className="text-xs text-slate-500">
              बातमी तयार करा, ८-पानांचे विभाग नियोजन करा, AI Sample मसुदा तपासून Approve करा आणि पान{' '}
              {activePageNumber} वर Insert करा.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex rounded-lg border border-slate-300 bg-white p-0.5">
              <button
                type="button"
                onClick={() => setModalMode('editor')}
                className={`px-3 py-1 rounded-md text-xs font-bold ${
                  modalMode === 'editor'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                बातमी संपादन (Editor)
              </button>
              <button
                type="button"
                onClick={() => setModalMode('planner')}
                className={`px-3 py-1 rounded-md text-xs font-bold flex items-center gap-1.5 ${
                  modalMode === 'planner'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <CalendarRange className="w-3.5 h-3.5" />
                <span>८-पान संपादकीय नियोजन</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg hover:bg-slate-200/70 text-slate-600"
              aria-label="बंद करा"
            >
              <X size={18} />
            </button>
          </div>
        </header>

        <div className="grid md:grid-cols-[310px_1fr] min-h-0 flex-1">
          {/* Left Saved Drafts Column */}
          <aside className="border-r border-slate-200 p-3 flex flex-col min-h-0 bg-slate-50/50">
            <button
              type="button"
              onClick={() => {
                setModalMode('editor');
                reset();
              }}
              className="w-full mb-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg py-2 text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <Plus size={15} /> नवीन बातमी तयार करा
            </button>

            <div className="grid grid-cols-4 gap-1 mb-2.5">
              {(
                [
                  ['all', 'सर्व'],
                  ['approved', 'Approved'],
                  ['pending', 'Pending'],
                  ['ai-sample', 'AI Sample'],
                ] as const
              ).map(([tabId, label]) => (
                <button
                  key={tabId}
                  type="button"
                  onClick={() => setFilterTab(tabId)}
                  className={`py-1 px-1 rounded text-[10px] font-bold border ${
                    filterTab === tabId
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <p className="text-[11px] font-bold text-slate-500 mb-2">
              बातम्या ({filteredItems.length} / {items.length}) · Approved:{' '}
              {items.filter((i) => i.approvalStatus === 'approved').length}
            </p>

            <div className="flex-1 overflow-y-auto studio-scroll space-y-2 pr-0.5">
              {filteredItems.map((n) => (
                <div
                  key={n.id}
                  className={`border rounded-lg p-2.5 transition-colors ${
                    selected === n.id
                      ? 'border-amber-500 bg-amber-50/80'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => loadDraftIntoForm(n)}
                    className="text-left w-full"
                  >
                    <div className="flex flex-wrap items-center gap-1 mb-1">
                      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                        {n.category}
                      </span>
                      {n.targetPageNumber && (
                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-sky-100 text-sky-800">
                          पान {n.targetPageNumber}
                        </span>
                      )}
                      {n.boxFormat && n.boxFormat !== 'standard' && (
                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                          {n.boxFormat}
                        </span>
                      )}
                      {n.verificationStatus === 'ai-sample' && (
                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-violet-100 text-violet-800">
                          AI Sample
                        </span>
                      )}
                      {n.approvalStatus === 'approved' ? (
                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">
                          Approved
                        </span>
                      ) : n.approvalStatus === 'rejected' ? (
                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-red-100 text-red-700">
                          Rejected
                        </span>
                      ) : (
                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                          Pending
                        </span>
                      )}
                    </div>
                    <span className="text-xs font-bold text-slate-900 line-clamp-2 leading-snug">
                      {n.headline}
                    </span>
                    <span className="block text-[10px] text-slate-500 mt-1">
                      {n.publicationDate} · {n.lengthVariant}
                    </span>
                  </button>
                  <div className="flex justify-end mt-1">
                    <button
                      type="button"
                      aria-label="बातमी हटवा"
                      onClick={() => {
                        setItems((p) => p.filter((x) => x.id !== n.id));
                        if (selected === n.id) reset();
                      }}
                      className="text-red-600 hover:bg-red-50 p-1 rounded"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
              {!filteredItems.length && (
                <p className="text-xs text-slate-400 py-6 text-center">
                  या गटात बातम्या उपलब्ध नाहीत.
                </p>
              )}
            </div>
          </aside>

          {/* Right Panel: Either Editor or 8-Page Content Planner */}
          {modalMode === 'planner' ? (
            <main className="p-4 overflow-y-auto studio-scroll space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl p-3">
                <div>
                  <h3 className="text-xs font-extrabold text-slate-900">
                    ८-पानांचे संपादकीय विभाग नियोजन (8-Page Content Plan)
                  </h3>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    प्रत्येक पानाचे विषय सानुकूलित करा. आवश्यक असल्यास संपादकांच्या सूचनेनुसार त्या पानासाठी AI Sample मसुदा तयार करा (मंजुरीशिवाय आपोआप छापला जाणार नाही).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditorialPlan(DEFAULT_EIGHT_PAGE_PLAN)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold flex items-center gap-1 text-slate-700"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>डिफॉल्ट योजना</span>
                </button>
              </div>

              {aiError && (
                <div className="text-[11px] text-red-700 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5 font-semibold">
                  {aiError}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {editorialPlan.map((plan) => {
                  const matchingApproved = items.filter(
                    (d) =>
                      d.approvalStatus === 'approved' &&
                      (d.targetPageNumber === plan.pageNumber ||
                        plan.categories.includes(d.category))
                  ).length;

                  return (
                    <div
                      key={plan.pageNumber}
                      className="border border-slate-200 rounded-xl p-3 bg-white space-y-2 shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs font-extrabold text-slate-900">
                            {plan.titleMr}
                          </div>
                          <div className="text-[10px] text-slate-500 mt-0.5">
                            नियोजित बातम्या: {plan.recommendedStories} · उपलब्ध Approved Drafts:{' '}
                            <strong className="text-slate-800">{matchingApproved}</strong>
                          </div>
                        </div>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700 shrink-0">
                          {plan.categories[0]}
                        </span>
                      </div>

                      <textarea
                        rows={2}
                        value={plan.summaryMr}
                        onChange={(e) =>
                          setEditorialPlan((prev) =>
                            prev.map((p) =>
                              p.pageNumber === plan.pageNumber
                                ? { ...p, summaryMr: e.target.value }
                                : p
                            )
                          )
                        }
                        className="w-full border border-slate-200 rounded-lg px-2 py-1 text-[11px] text-slate-700 bg-slate-50/70"
                      />

                      <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1">
                        <select
                          value={plan.categories[0]}
                          onChange={(e) => {
                            const nextCat = e.target.value as NewsCategory;
                            setEditorialPlan((prev) =>
                              prev.map((p) =>
                                p.pageNumber === plan.pageNumber
                                  ? {
                                      ...p,
                                      categories: [
                                        nextCat,
                                        ...p.categories.filter((c) => c !== nextCat),
                                      ],
                                    }
                                  : p
                              )
                            );
                          }}
                          className="border border-slate-300 rounded px-2 py-1 text-[11px] font-semibold bg-white"
                        >
                          {NEWS_CATEGORIES.map((c) => (
                            <option key={c.value} value={c.value}>
                              {c.label}
                            </option>
                          ))}
                        </select>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={plannerLoadingPage !== null}
                            onClick={() => handleGenerateForPlannedPage(plan, 'standard')}
                            className="px-2.5 py-1 rounded bg-slate-900 hover:bg-slate-800 text-white text-[10px] font-bold flex items-center gap-1 disabled:opacity-50"
                          >
                            {plannerLoadingPage === plan.pageNumber ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Sparkles className="w-3 h-3 text-amber-300" />
                            )}
                            <span>बातमी Draft तयार करा</span>
                          </button>
                          <button
                            type="button"
                            disabled={plannerLoadingPage !== null}
                            onClick={() => handleGenerateForPlannedPage(plan, 'fact-box')}
                            className="px-2 py-1 rounded border border-amber-400 bg-amber-50 hover:bg-amber-100 text-amber-900 text-[10px] font-bold disabled:opacity-50"
                          >
                            + Fact Box
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </main>
          ) : (
            <main className="p-4 overflow-y-auto studio-scroll space-y-3.5">
              {/* AI News Assistant Bar */}
              <section className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                    <Sparkles className="w-4 h-4 text-amber-600" />
                    <span>AI बातमी सहाय्यक (AI News Content Assistant)</span>
                  </div>
                  <span className="text-[10px] font-semibold text-slate-600">
                    {aiAvailable === null
                      ? 'स्थिती तपासत आहे…'
                      : aiAvailable
                        ? 'सर्व्हर AI सज्ज (AI Sample म्हणून तयार होते)'
                        : 'AI API की सेट नाही किंवा Static Host'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <label className="block text-[11px] font-semibold text-slate-700">
                    विभाग (Category)
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value as NewsCategory)}
                      className="mt-1 w-full border border-slate-300 rounded-lg px-2 py-1.5 text-xs bg-white"
                    >
                      {NEWS_CATEGORIES.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block text-[11px] font-semibold text-slate-700">
                    भाषा व लांबी (शब्द मर्यादा)
                    <div className="mt-1 grid grid-cols-2 gap-1.5">
                      <select
                        value={language}
                        onChange={(e) =>
                          setLanguage(e.target.value as 'Marathi' | 'Hindi' | 'English')
                        }
                        className="border border-slate-300 rounded-lg px-2 py-1.5 text-xs bg-white"
                      >
                        <option value="Marathi">मराठी</option>
                        <option value="Hindi">हिंदी</option>
                        <option value="English">English</option>
                      </select>
                      <select
                        value={lengthVariant}
                        onChange={(e) => setLengthVariant(e.target.value as NewsLengthVariant)}
                        className="border border-slate-300 rounded-lg px-2 py-1.5 text-xs bg-white"
                      >
                        <option value="short">संक्षिप्त (100–150w)</option>
                        <option value="medium">मध्यम (200–300w)</option>
                        <option value="long">सविस्तर (400–600w)</option>
                      </select>
                    </div>
                  </label>

                  <label className="block text-[11px] font-semibold text-slate-700">
                    चौकट प्रकार व लक्ष्य पान
                    <div className="mt-1 grid grid-cols-[1fr_74px] gap-1.5">
                      <select
                        value={boxFormat}
                        onChange={(e) => setBoxFormat(e.target.value as NewsBoxFormat)}
                        className="border border-slate-300 rounded-lg px-2 py-1.5 text-xs bg-white"
                      >
                        {BOX_FORMAT_OPTIONS.map((bf) => (
                          <option key={bf.value} value={bf.value}>
                            {bf.label}
                          </option>
                        ))}
                      </select>
                      <select
                        value={targetPageNumber}
                        onChange={(e) => setTargetPageNumber(Number(e.target.value))}
                        className="border border-slate-300 rounded-lg px-1.5 py-1.5 text-xs bg-white font-semibold"
                      >
                        {Array.from({ length: Math.max(8, pages.length) }, (_, idx) => idx + 1).map(
                          (num) => (
                            <option key={num} value={num}>
                              पान {num}
                            </option>
                          )
                        )}
                      </select>
                    </div>
                  </label>
                </div>

                <label className="block text-[11px] font-semibold text-slate-700">
                  विषय / सूचना (Editor Brief)
                  <input
                    value={topicPrompt}
                    onChange={(e) => setTopicPrompt(e.target.value)}
                    placeholder="उदा. जलसंधारण आढावा / शैक्षणिक उपक्रम / जिल्हा बाजारभाव माहिती चौकट"
                    className="mt-1 w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white"
                  />
                </label>

                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    disabled={aiLoading !== null}
                    onClick={() => triggerAi('generate-article')}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold flex items-center gap-1 disabled:opacity-50"
                  >
                    {aiLoading === 'generate-article' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                    )}
                    <span>AI Generate News</span>
                  </button>
                  <button
                    type="button"
                    disabled={aiLoading !== null}
                    onClick={() => triggerAi('generate-article', 'short')}
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-[11px] font-semibold disabled:opacity-50"
                  >
                    Short (100–150w)
                  </button>
                  <button
                    type="button"
                    disabled={aiLoading !== null}
                    onClick={() => triggerAi('generate-article', 'long')}
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-[11px] font-semibold disabled:opacity-50"
                  >
                    Detailed (400–600w)
                  </button>
                  <button
                    type="button"
                    disabled={aiLoading !== null || (!headline.trim() && !body.trim())}
                    onClick={() => triggerAi('rewrite-headline')}
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-[11px] font-semibold flex items-center gap-1 disabled:opacity-40"
                  >
                    <Wand2 className="w-3 h-3" />
                    <span>Rewrite Headline</span>
                  </button>
                  <button
                    type="button"
                    disabled={aiLoading !== null || (!headline.trim() && !body.trim())}
                    onClick={() => triggerAi('generate-subheadline')}
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-[11px] font-semibold disabled:opacity-40"
                  >
                    Generate Subheadline
                  </button>
                  <button
                    type="button"
                    disabled={aiLoading !== null || !body.trim()}
                    onClick={() => triggerAi('expand-article', 'long')}
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-[11px] font-semibold disabled:opacity-40"
                  >
                    Expand Article
                  </button>
                  <button
                    type="button"
                    disabled={aiLoading !== null || !body.trim()}
                    onClick={() => triggerAi('summarize-article', 'short')}
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-[11px] font-semibold disabled:opacity-40"
                  >
                    Summarize Article
                  </button>
                </div>

                {aiError && (
                  <div className="text-[11px] text-red-700 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5 font-semibold">
                    {aiError}
                  </div>
                )}
                {statusNote && (
                  <div className="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5 font-semibold">
                    {statusNote}
                  </div>
                )}
              </section>

              {/* Editorial Verification & Approval Guardrail Bar */}
              <section
                className={`rounded-xl border p-2.5 flex flex-wrap items-center justify-between gap-2 ${
                  verificationStatus === 'ai-sample'
                    ? 'bg-violet-50 border-violet-200'
                    : 'bg-emerald-50/70 border-emerald-200'
                }`}
              >
                <div className="flex items-center gap-2 text-xs">
                  {verificationStatus === 'ai-sample' ? (
                    <ShieldAlert className="w-4 h-4 text-violet-700 shrink-0" />
                  ) : (
                    <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                  )}
                  <div>
                    <span className="font-bold text-slate-900">
                      {verificationStatus === 'ai-sample'
                        ? 'AI Sample / Verification Required'
                        : 'Verified Editorial Content'}
                    </span>
                    <span className="text-[11px] text-slate-600 ml-2">
                      स्थिती:{' '}
                      <strong className="uppercase">{approvalStatus}</strong>
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setVerificationStatus('verified')}
                    className={`px-2 py-1 rounded text-[11px] font-bold border ${
                      verificationStatus === 'verified'
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-white text-slate-700 border-slate-300'
                    }`}
                  >
                    Mark as Verified
                  </button>
                  <button
                    type="button"
                    onClick={() => setVerificationStatus('ai-sample')}
                    className={`px-2 py-1 rounded text-[11px] font-bold border ${
                      verificationStatus === 'ai-sample'
                        ? 'bg-violet-700 text-white border-violet-700'
                        : 'bg-white text-slate-700 border-slate-300'
                    }`}
                  >
                    Mark as AI Sample
                  </button>
                  <button
                    type="button"
                    onClick={() => setApprovalStatus('approved')}
                    className={`px-2 py-1 rounded text-[11px] font-bold flex items-center gap-1 border ${
                      approvalStatus === 'approved'
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white text-emerald-700 border-emerald-300'
                    }`}
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => setApprovalStatus('rejected')}
                    className={`px-2 py-1 rounded text-[11px] font-bold flex items-center gap-1 border ${
                      approvalStatus === 'rejected'
                        ? 'bg-red-600 text-white border-red-600'
                        : 'bg-white text-red-700 border-red-300'
                    }`}
                  >
                    <XCircle className="w-3 h-3" />
                    Reject
                  </button>
                </div>
              </section>

              {/* Duplicate Headline/Body Warning */}
              {duplicateWarning && (
                <div className="flex items-center gap-2 rounded-lg bg-amber-50 border border-amber-300 px-3 py-2 text-xs text-amber-900 font-semibold">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>{duplicateWarning}</span>
                </div>
              )}

              {/* Editable News Form Fields */}
              <label className="block text-xs font-semibold text-slate-700">
                मुख्य मथळा *
                <input
                  value={headline}
                  onChange={(e) => setHeadline(e.target.value)}
                  className="mt-1 w-full border border-slate-300 rounded-lg p-2 text-sm font-dev-serif font-bold"
                  placeholder="बातमीचा ठळक मथळा"
                />
              </label>

              <label className="block text-xs font-semibold text-slate-700">
                उपमथळा (Subheadline)
                <input
                  value={subheadline}
                  onChange={(e) => setSubheadline(e.target.value)}
                  className="mt-1 w-full border border-slate-300 rounded-lg p-2 text-sm"
                  placeholder="मथळ्याला पूरक माहिती"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block text-xs font-semibold text-slate-700">
                  ठिकाण / प्रतिनिधी (Byline / Source)
                  <input
                    value={byline}
                    onChange={(e) => setByline(e.target.value)}
                    className="mt-1 w-full border border-slate-300 rounded-lg p-2 text-sm"
                    placeholder="रत्नागिरी | प्रतिनिधी"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  प्रकाशन दिनांक (Publication Date)
                  <input
                    type="date"
                    value={publicationDate}
                    onChange={(e) => setPublicationDate(e.target.value)}
                    className="mt-1 w-full border border-slate-300 rounded-lg p-2 text-sm"
                  />
                </label>
              </div>

              <label className="block text-xs font-semibold text-slate-700">
                संपूर्ण बातमी *
                <textarea
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  rows={8}
                  className="mt-1 w-full border border-slate-300 rounded-lg p-3 text-sm leading-7 font-dev-serif"
                  placeholder="बातमीचा तपशीलवार मजकूर येथे लिहा..."
                />
              </label>

              <div className="flex flex-wrap gap-2 justify-between items-center border-t border-slate-200 pt-3">
                <span className="text-[11px] text-slate-500">
                  शब्द संख्या: <strong>{wordCount}</strong> शब्द · अपेक्षित:{' '}
                  {lengthVariant === 'short'
                    ? '100–150'
                    : lengthVariant === 'long'
                      ? '400–600'
                      : '200–300'}{' '}
                  शब्द
                </span>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => saveDraft()}
                    disabled={!headline.trim() || !body.trim()}
                    className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                  >
                    Draft जतन करा
                  </button>
                  <button
                    type="button"
                    onClick={handleInsertClick}
                    disabled={!headline.trim() || !body.trim() || approvalStatus === 'rejected'}
                    className="px-4 py-2 rounded-lg bg-[#D41724] hover:bg-[#b5121d] text-white text-xs font-bold disabled:opacity-40 flex items-center gap-1.5"
                  >
                    <FileText size={15} />
                    <span>
                      {approvalStatus === 'approved'
                        ? `पान ${activePageNumber} वर Insert करा`
                        : `Approve करून पान ${activePageNumber} वर Insert करा`}
                    </span>
                  </button>
                </div>
              </div>
            </main>
          )}
        </div>
      </div>
    </div>
  );
};
