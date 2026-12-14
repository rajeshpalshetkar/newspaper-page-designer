import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ElementType,
  NewspaperElement,
  NewspaperPage,
  NewspaperProject,
  Orientation,
  PageSizeId,
} from './types/newspaper';
import {
  createSampleEightPageProject,
  upgradeSampleProjectToEightPages,
} from './data/sampleProject';
import { getTemplateById, scalePageToDimensions } from './data/templates';
import {
  exportProjectBundle,
  importProjectBundle,
  storage,
  type ProjectSummary,
} from './services/storage';
import { MM_TO_PX, createId, getPageDimensionsMm } from './utils/dimensions';
import { resolveProjectArticleFlows } from './utils/textFlow';
import { computeAspectRatioLabel } from './utils/samplePhotos';
import { TopToolbar } from './components/TopToolbar';
import { LeftSidebar } from './components/LeftSidebar';
import { NewspaperCanvas } from './components/NewspaperCanvas';
import { RightSidebar } from './components/RightSidebar';
import { ElementRenderer } from './components/ElementRenderer';
import { TemplateGalleryModal } from './components/TemplateGalleryModal';
import { ProjectManagerModal } from './components/ProjectManagerModal';
import { ImageCropModal } from './components/ImageCropModal';
import { PdfExportModal } from './components/PdfExportModal';
import {
  NewsManagerModal,
  readNewsDrafts,
  type NewsDraft,
} from './components/NewsManagerModal';
import {
  balanceAndFillProjectPages,
  insertNewsIntoPage,
} from './services/layoutComposer';

const MAX_HISTORY = 40;

export function App() {
  const [project, setProject] = useState<NewspaperProject>(() => createSampleEightPageProject());
  const [summaries, setSummaries] = useState<ProjectSummary[]>([]);
  const [activePageId, setActivePageId] = useState<string>('');
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
  const [editingElementId, setEditingElementId] = useState<string | null>(null);
  const [clipboardElement, setClipboardElement] = useState<NewspaperElement | null>(null);

  const [zoom, setZoom] = useState<number>(0.68);
  const [showRulers, setShowRulers] = useState<boolean>(true);
  const [showGuides, setShowGuides] = useState<boolean>(true);
  const [previewMode, setPreviewMode] = useState<boolean>(false);
  const [saveStatusText, setSaveStatusText] = useState<string>('IndexedDB AutoSave सज्ज');
  const [hydrated, setHydrated] = useState<boolean>(false);

  const [past, setPast] = useState<NewspaperProject[]>([]);
  const [future, setFuture] = useState<NewspaperProject[]>([]);
  const snapshotBeforeEditRef = useRef<NewspaperProject | null>(null);

  // Modals
  const [templateModalMode, setTemplateModalMode] = useState<'add-page' | 'replace-current' | null>(
    null
  );
  const [projectModalTab, setProjectModalTab] = useState<'open' | 'new' | null>(null);
  const [cropElementId, setCropElementId] = useState<string | null>(null);
  const [showPdfModal, setShowPdfModal] = useState<boolean>(false);
  const [showNewsManager, setShowNewsManager] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    message: string;
    onConfirm: () => void;
  } | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((cur) => (cur === msg ? null : cur));
    }, 3500);
  }, []);

  // Offscreen export rendering bridge
  const exportStageRef = useRef<HTMLDivElement>(null);
  const [exportRenderState, setExportRenderState] = useState<{
    page: NewspaperPage;
    layerMode: 'all' | 'text-only';
    seq: number;
  } | null>(null);
  const exportSeqRef = useRef<number>(0);
  const exportResolveRef = useRef<((el: HTMLElement) => void) | null>(null);

  const refreshSummaries = useCallback(async () => {
    const list = await storage.listProjects();
    setSummaries(list);
  }, []);

  // Load saved active project or seed sample 8-page project on startup
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const list = await storage.listProjects();
        const activeId = await storage.getActiveProjectId();
        let loaded: NewspaperProject | null = null;
        if (activeId) {
          loaded = await storage.getProject(activeId);
        }
        if (!loaded && list.length > 0) {
          loaded = await storage.getProject(list[0].id);
        }
        let upgradedNotice = false;
        if (!loaded) {
          loaded = createSampleEightPageProject();
          await storage.saveProject(loaded);
          await storage.setActiveProjectId(loaded.id);
        } else {
          const { upgraded, didUpgrade } = upgradeSampleProjectToEightPages(loaded);
          if (didUpgrade) {
            loaded = upgraded;
            upgradedNotice = true;
            await storage.saveProject(loaded);
          }
        }
        if (!mounted) return;
        setProject(loaded);
        setActivePageId(loaded.pages[0]?.id || '');
        setSummaries(await storage.listProjects());
        setSaveStatusText('✓ IndexedDB मधून लोड झाले');
        if (upgradedNotice) {
          showToast('संदर्भ स्वरूपाची ४ नवीन पाने जोडली (एकूण ८ पाने).');
        }
      } catch (err) {
        console.error('Failed to initialize IndexedDB:', err);
        const fallback = createSampleEightPageProject();
        if (mounted) {
          setProject(fallback);
          setActivePageId(fallback.pages[0]?.id || '');
          setSaveStatusText('AutoSave मर्यादित');
        }
      } finally {
        if (mounted) setHydrated(true);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [showToast]);

  // Debounced Local AutoSave to IndexedDB
  useEffect(() => {
    if (!hydrated) return;
    setSaveStatusText('सेव्ह होत आहे…');
    const timer = window.setTimeout(async () => {
      try {
        const stamped: NewspaperProject = {
          ...project,
          updatedAt: new Date().toISOString(),
        };
        await storage.saveProject(stamped);
        await storage.setActiveProjectId(stamped.id);
        await refreshSummaries();
        setSaveStatusText(
          `✓ AutoSaved · ${new Date().toLocaleTimeString('mr-IN', {
            hour: '2-digit',
            minute: '2-digit',
          })}`
        );
      } catch {
        setSaveStatusText('AutoSave त्रुटी · JSON Backup घ्या');
      }
    }, 650);
    return () => window.clearTimeout(timer);
  }, [project, hydrated, refreshSummaries]);

  // Resolve export stage Promise after React renders exportRenderState
  useEffect(() => {
    if (exportRenderState && exportStageRef.current && exportResolveRef.current) {
      const resolve = exportResolveRef.current;
      exportResolveRef.current = null;
      requestAnimationFrame(() => {
        if (exportStageRef.current) {
          resolve(exportStageRef.current);
        }
      });
    }
  }, [exportRenderState]);

  const renderPageForPdf = useCallback(
    (page: NewspaperPage, layerMode: 'all' | 'text-only' = 'all'): Promise<HTMLElement> => {
      return new Promise((resolve) => {
        exportResolveRef.current = resolve;
        exportSeqRef.current += 1;
        setExportRenderState({ page, layerMode, seq: exportSeqRef.current });
      });
    },
    []
  );

  const activePage = useMemo(
    () => project.pages.find((p) => p.id === activePageId) || project.pages[0],
    [project.pages, activePageId]
  );

  const selectedElement = useMemo(
    () => activePage?.elements.find((e) => e.id === selectedElementId) ?? null,
    [activePage, selectedElementId]
  );

  const flowMap = useMemo(() => resolveProjectArticleFlows(project.pages), [project.pages]);

  // History Helpers
  const pushHistorySnapshot = useCallback((prevProj: NewspaperProject) => {
    setPast((p) => [...p.slice(-(MAX_HISTORY - 1)), prevProj]);
    setFuture([]);
  }, []);

  const applyProjectChange = useCallback(
    (updater: (prev: NewspaperProject) => NewspaperProject, recordHistory = true) => {
      setProject((prev) => {
        if (recordHistory) {
          pushHistorySnapshot(prev);
          snapshotBeforeEditRef.current = null;
        } else if (!snapshotBeforeEditRef.current) {
          snapshotBeforeEditRef.current = prev;
        }
        return updater(prev);
      });
    },
    [pushHistorySnapshot]
  );

  const commitDeferredHistory = useCallback(() => {
    if (snapshotBeforeEditRef.current) {
      pushHistorySnapshot(snapshotBeforeEditRef.current);
      snapshotBeforeEditRef.current = null;
    }
  }, [pushHistorySnapshot]);

  const handleUndo = useCallback(() => {
    setPast((prevPast) => {
      if (prevPast.length === 0) return prevPast;
      const previous = prevPast[prevPast.length - 1];
      setFuture((f) => [project, ...f]);
      setProject(previous);
      if (!previous.pages.some((p) => p.id === activePageId)) {
        setActivePageId(previous.pages[0]?.id || '');
      }
      setSelectedElementId(null);
      setEditingElementId(null);
      return prevPast.slice(0, -1);
    });
  }, [project, activePageId]);

  const handleRedo = useCallback(() => {
    setFuture((prevFuture) => {
      if (prevFuture.length === 0) return prevFuture;
      const next = prevFuture[0];
      setPast((p) => [...p, project]);
      setProject(next);
      if (!next.pages.some((p) => p.id === activePageId)) {
        setActivePageId(next.pages[0]?.id || '');
      }
      setSelectedElementId(null);
      setEditingElementId(null);
      return prevFuture.slice(1);
    });
  }, [project, activePageId]);

  // Element & Page CRUD
  const handleUpdateElement = useCallback(
    (updated: NewspaperElement, recordHistory = true) => {
      applyProjectChange(
        (prev) => ({
          ...prev,
          pages: prev.pages.map((pg) =>
            pg.id === activePage.id
              ? {
                  ...pg,
                  elements: pg.elements.map((el) => (el.id === updated.id ? updated : el)),
                }
              : pg
          ),
        }),
        recordHistory
      );
    },
    [activePage?.id, applyProjectChange]
  );

  const handleUpdatePage = useCallback(
    (updatedPage: NewspaperPage, recordHistory = true) => {
      applyProjectChange(
        (prev) => ({
          ...prev,
          pages: prev.pages.map((pg) => (pg.id === updatedPage.id ? updatedPage : pg)),
        }),
        recordHistory
      );
    },
    [applyProjectChange]
  );

  const handleDuplicateElement = useCallback(
    (id: string) => {
      const source = activePage?.elements.find((e) => e.id === id);
      if (!source) return;
      const maxZ = Math.max(0, ...activePage.elements.map((e) => e.zIndex));
      const clone: NewspaperElement = JSON.parse(JSON.stringify(source));
      clone.id = createId(clone.type.slice(0, 3));
      clone.label = `${clone.label} (Copy)`;
      clone.x = Math.round((clone.x + 5) * 10) / 10;
      clone.y = Math.round((clone.y + 5) * 10) / 10;
      clone.zIndex = maxZ + 1;
      clone.locked = false;

      applyProjectChange((prev) => ({
        ...prev,
        pages: prev.pages.map((pg) =>
          pg.id === activePage.id ? { ...pg, elements: [...pg.elements, clone] } : pg
        ),
      }));
      setSelectedElementId(clone.id);
    },
    [activePage, applyProjectChange]
  );

  const handleDeleteElement = useCallback(
    (id: string) => {
      const target = activePage?.elements.find((e) => e.id === id);
      if (!target || target.locked) return;
      applyProjectChange((prev) => ({
        ...prev,
        pages: prev.pages.map((pg) => ({
          ...pg,
          elements: pg.elements
            .filter((el) => el.id !== id)
            .map((el) =>
              el.article?.linkedToId === id
                ? { ...el, article: { ...el.article, linkedToId: undefined } }
                : el.article?.continuedFromId === id
                ? { ...el, article: { ...el.article, continuedFromId: undefined } }
                : el
            ),
        })),
      }));
      if (selectedElementId === id) setSelectedElementId(null);
    },
    [activePage, applyProjectChange, selectedElementId]
  );

  const handleMoveLayer = useCallback(
    (id: string, dir: 'up' | 'down') => {
      if (!activePage) return;
      const target = activePage.elements.find((e) => e.id === id);
      if (!target) return;
      const nextZ = dir === 'up' ? target.zIndex + 1 : Math.max(0, target.zIndex - 1);
      handleUpdateElement({ ...target, zIndex: nextZ }, true);
    },
    [activePage, handleUpdateElement]
  );

  const handleAddElement = useCallback(
    (
      kind:
        | ElementType
        | 'purple-banner'
        | 'blue-banner'
        | 'red-headline'
        | 'editorial-box',
      uploadedImage?: { src: string; width: number; height: number; name: string }
    ) => {
      if (!activePage) return;
      const maxZ = Math.max(1, ...activePage.elements.map((e) => e.zIndex));
      const { widthMm } = getPageDimensionsMm(project.pageSize, project.orientation);
      const colW = Math.min(130, widthMm - 24);

      let newEl: NewspaperElement;
      if (kind === 'article') {
        newEl = {
          id: createId('art'),
          type: 'article',
          label: 'नवीन बातमी (Article)',
          x: 14,
          y: 70,
          width: colW,
          height: 85,
          zIndex: maxZ + 1,
          locked: false,
          paddingMm: 1,
          backgroundColor: 'transparent',
          borderWidth: 0,
          borderColor: '#cbd5e1',
          borderStyle: 'none',
          borderRadiusMm: 0,
          article: {
            category: 'महाराष्ट्र',
            headline: 'नवीन बातमीचा ठळक मथळा येथे लिहा',
            subheadline: 'प्रमुख मुद्दे स्पष्ट करणारा संक्षिप्त उपमथळा',
            dateline: 'मुंबई :',
            byline: 'प्रतिनिधी',
            source: '',
            showCategory: true,
            showSubheadline: true,
            showDateline: true,
            showByline: true,
            showSource: false,
            paragraphSpacingBeforePt: 0,
            paragraphSpacingAfterPt: 2.2,
            firstLineIndentMm: 0,
            body:
              'संबंधित विभागाने दिलेल्या माहितीनुसार, गेल्या काही आठवड्यांपासून प्रलंबित असलेल्या नागरी सुविधांच्या कामांचा सविस्तर आढावा या बैठकीत घेण्यात आला. रस्ते, पाणीपुरवठा, स्वच्छता आणि सार्वजनिक सुरक्षेच्या दृष्टीने तातडीने उपाययोजना राबविण्याचे ठरविण्यात आले आहे.\n' +
              'नागरिकांनी केलेल्या तक्रारींचे निवारण निर्धारित मुदतीत व्हावे, यासाठी स्वतंत्र समन्वय अधिकारी नेमण्यात आला आहे. डबल-क्लिक करून थेट मजकूर संपादित करा किंवा उजव्या पॅनेलमधून स्तंभ संख्या व फॉन्ट बदला.',
            columns: 2,
            columnGapMm: 4,
            columnRule: true,
            columnRuleColor: '#cbd5e1',
            headlineStyle: {
              fontFamily: 'Noto Serif Devanagari',
              fontSizePt: 15,
              fontWeight: 800,
              lineHeight: 1.25,
              align: 'left',
              color: '#111111',
            },
            subheadlineStyle: {
              fontFamily: 'Noto Sans Devanagari',
              fontSizePt: 10,
              fontWeight: 700,
              lineHeight: 1.35,
              align: 'left',
              color: '#334155',
            },
            bylineStyle: {
              fontFamily: 'Noto Sans Devanagari',
              fontSizePt: 8.5,
              fontWeight: 700,
              lineHeight: 1.3,
              align: 'left',
              color: '#334155',
            },
            bodyStyle: {
              fontFamily: 'Noto Serif Devanagari',
              fontSizePt: 8.8,
              fontWeight: 400,
              lineHeight: 1.48,
              align: 'justify',
              color: '#141414',
            },
          },
        };
      } else if (kind === 'red-headline' || kind === 'headline') {
        newEl = {
          id: createId('hl'),
          type: 'headline',
          label: 'लाल मुख्य हेडलाईन',
          x: 12,
          y: 60,
          width: widthMm - 24,
          height: 22,
          zIndex: maxZ + 1,
          locked: false,
          paddingMm: 1,
          backgroundColor: 'transparent',
          borderWidth: 0,
          borderColor: '#cbd5e1',
          borderStyle: 'none',
          borderRadiusMm: 0,
          headline: {
            text: 'मुख्य ठळक बातमीचा मथळा येथे लिहा',
            variant: 'red',
            style: {
              fontFamily: 'Noto Serif Devanagari',
              fontSizePt: 24,
              fontWeight: 800,
              lineHeight: 1.22,
              align: 'center',
              color: '#D41724',
            },
          },
        };
      } else if (kind === 'purple-banner' || kind === 'blue-banner') {
        const isPurple = kind === 'purple-banner';
        newEl = {
          id: createId('bnr'),
          type: 'headline',
          label: isPurple ? 'जांभळा बॅनर' : 'निळा बॅनर',
          x: 14,
          y: 72,
          width: 135,
          height: 18,
          zIndex: maxZ + 1,
          locked: false,
          paddingMm: 2,
          backgroundColor: isPurple ? '#7D247B' : '#282A7E',
          borderWidth: 0,
          borderColor: '#cbd5e1',
          borderStyle: 'none',
          borderRadiusMm: 0,
          headline: {
            text: 'रंगीत हेडलाईन बॅनर येथे संपादित करा',
            variant: isPurple ? 'purple-banner' : 'blue-banner',
            style: {
              fontFamily: 'Noto Sans Devanagari',
              fontSizePt: 13,
              fontWeight: 800,
              lineHeight: 1.28,
              align: 'center',
              color: '#ffffff',
            },
          },
        };
      } else if (kind === 'image') {
        newEl = {
          id: createId('img'),
          type: 'image',
          label: uploadedImage ? uploadedImage.name : 'छायाचित्र चौकट',
          x: 20,
          y: 80,
          width: 90,
          height: 65,
          zIndex: maxZ + 1,
          locked: false,
          paddingMm: 0,
          backgroundColor: 'transparent',
          borderWidth: 0,
          borderColor: '#cbd5e1',
          borderStyle: 'none',
          borderRadiusMm: 0,
          image: {
            src: uploadedImage?.src || '',
            isPlaceholder: !uploadedImage,
            placeholderLabel: uploadedImage ? uploadedImage.name : 'नवीन छायाचित्र जागा',
            aspectRatioLabel: computeAspectRatioLabel(90, 65),
            alt: uploadedImage?.name || 'संपादकीय छायाचित्र जागा',
            caption: 'छायाचित्र वर्णन येथे लिहा.',
            showCaption: true,
            fit: 'cover',
            aspectLocked: false,
            naturalWidth: uploadedImage?.width,
            naturalHeight: uploadedImage?.height,
            crop: { xPct: 50, yPct: 50, zoom: 1 },
            captionStyle: {
              fontFamily: 'Noto Sans Devanagari',
              fontSizePt: 8.5,
              fontWeight: 700,
              lineHeight: 1.3,
              align: 'center',
              color: '#1e293b',
            },
          },
        };
        if (uploadedImage) {
          storage
            .saveAsset({
              id: createId('asset'),
              projectId: project.id,
              name: uploadedImage.name,
              mimeType: 'image/jpeg',
              dataUrl: uploadedImage.src,
              width: uploadedImage.width,
              height: uploadedImage.height,
              createdAt: new Date().toISOString(),
            })
            .catch(() => {});
        }
      } else if (kind === 'ad') {
        newEl = {
          id: createId('ad'),
          type: 'ad',
          label: 'जाहिरात चौकट',
          x: 20,
          y: 120,
          width: 110,
          height: 85,
          zIndex: maxZ + 1,
          locked: false,
          paddingMm: 3,
          backgroundColor: '#fffbeb',
          borderWidth: 1.5,
          borderColor: '#b45309',
          borderStyle: 'solid',
          borderRadiusMm: 0,
          ad: {
            kicker: 'विशेष जाहिरात',
            title: 'आपल्या व्यवसायाची जाहिरात येथे द्या',
            body: 'आकर्षक डिझाइन व प्रभावी वितरणासाठी आजच संपर्क साधा.',
            contact: 'संपर्क : ०२२-२०००-००००',
            accentColor: '#b45309',
            titleStyle: {
              fontFamily: 'Noto Serif Devanagari',
              fontSizePt: 16,
              fontWeight: 800,
              lineHeight: 1.25,
              align: 'center',
              color: '#78350f',
            },
            bodyStyle: {
              fontFamily: 'Noto Serif Devanagari',
              fontSizePt: 9.5,
              fontWeight: 400,
              lineHeight: 1.45,
              align: 'center',
              color: '#451a03',
            },
          },
        };
      } else if (kind === 'masthead') {
        newEl = {
          id: createId('mast'),
          type: 'masthead',
          label: 'वृत्तपत्र मास्टहेड',
          x: 11,
          y: 10,
          width: widthMm - 22,
          height: 50,
          zIndex: maxZ + 1,
          locked: false,
          paddingMm: 0,
          backgroundColor: 'transparent',
          borderWidth: 0,
          borderColor: '#cbd5e1',
          borderStyle: 'none',
          borderRadiusMm: 0,
          masthead: {
            tagline: project.tagline,
            email: project.email,
            title: project.newspaperTitle,
            editorText: `संपादक : ${project.editorName}`,
            rniText: project.rniNumber,
            metaItems: [
              'वर्ष : १५',
              'अंक : २',
              'मुंबई',
              'साप्ताहिक',
              project.editionInfo,
              'मुल्य : २ रुपये',
              `पृष्ठ - ${project.pages.length}`,
            ],
            titleStyle: {
              fontFamily: 'Noto Serif Devanagari',
              fontSizePt: 46,
              fontWeight: 800,
              lineHeight: 1.2,
              align: 'center',
              color: '#D41724',
            },
            metaStyle: {
              fontFamily: 'Noto Sans Devanagari',
              fontSizePt: 8.5,
              fontWeight: 700,
              lineHeight: 1.2,
              align: 'center',
              color: '#ffffff',
            },
            barBackgroundColor: '#111111',
            barTextColor: '#ffffff',
          },
        };
      } else if (kind === 'running-header') {
        newEl = {
          id: createId('rh'),
          type: 'running-header',
          label: 'पान शीर्षक पट्टी',
          x: 11,
          y: 10,
          width: widthMm - 22,
          height: 12,
          zIndex: maxZ + 1,
          locked: false,
          paddingMm: 0,
          backgroundColor: 'transparent',
          borderWidth: 0,
          borderColor: '#cbd5e1',
          borderStyle: 'none',
          borderRadiusMm: 0,
          runningHeader: {
            pageNumberText: String(activePage.pageNumber),
            paperTitle: project.newspaperTitle,
            dateText: project.editionInfo,
            style: {
              fontFamily: 'Noto Sans Devanagari',
              fontSizePt: 11,
              fontWeight: 700,
              lineHeight: 1.2,
              align: 'left',
              color: '#111111',
            },
            showBottomRule: true,
          },
        };
      } else if (kind === 'imprint') {
        newEl = {
          id: createId('imp'),
          type: 'imprint',
          label: 'प्रकाशन तळटीप',
          x: 11,
          y: 365,
          width: widthMm - 22,
          height: 39,
          zIndex: maxZ + 1,
          locked: false,
          paddingMm: 3,
          backgroundColor: '#111111',
          borderWidth: 0,
          borderColor: '#cbd5e1',
          borderStyle: 'none',
          borderRadiusMm: 0,
          imprint: {
            text: `हे साप्ताहिक मालक, मुद्रक, प्रकाशक व संपादक ${project.editorName} यांनी प्रकाशित केले आहे. ${project.rniNumber}.`,
            emailLine: `Email : ${project.email}`,
            style: {
              fontFamily: 'Noto Sans Devanagari',
              fontSizePt: 8.6,
              fontWeight: 500,
              lineHeight: 1.45,
              align: 'center',
              color: '#ffffff',
            },
          },
        };
      } else if (kind === 'divider') {
        newEl = {
          id: createId('div'),
          type: 'divider',
          label: 'विभाजक रेषा',
          x: 11,
          y: 140,
          width: widthMm - 22,
          height: 2,
          zIndex: maxZ + 1,
          locked: false,
          paddingMm: 0,
          backgroundColor: 'transparent',
          borderWidth: 0,
          borderColor: '#111111',
          borderStyle: 'none',
          borderRadiusMm: 0,
          divider: {
            orientation: 'horizontal',
            thicknessPt: 1.2,
            color: '#111111',
            lineStyle: 'solid',
          },
        };
      } else {
        newEl = {
          id: createId('box'),
          type: 'frame',
          label: 'संपादकीय / माहिती चौकट',
          x: 15,
          y: 60,
          width: 80,
          height: 110,
          zIndex: 1,
          locked: false,
          paddingMm: 2,
          backgroundColor: '#ffffff',
          borderWidth: 1.2,
          borderColor: '#1f2937',
          borderStyle: 'solid',
          borderRadiusMm: 1.5,
        };
      }

      applyProjectChange((prev) => ({
        ...prev,
        pages: prev.pages.map((pg) =>
          pg.id === activePage.id ? { ...pg, elements: [...pg.elements, newEl] } : pg
        ),
      }));
      setSelectedElementId(newEl.id);
    },
    [activePage, applyProjectChange, project]
  );

  const handleUploadImageForElement = useCallback(
    (elementId: string, file: File) => {
      const target = activePage?.elements.find((e) => e.id === elementId);
      if (!target?.image) return;
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result);
        const img = new Image();
        img.onload = () => {
          const assetId = createId('asset');
          storage
            .saveAsset({
              id: assetId,
              projectId: project.id,
              name: file.name,
              mimeType: file.type || 'image/jpeg',
              dataUrl,
              width: img.naturalWidth,
              height: img.naturalHeight,
              createdAt: new Date().toISOString(),
            })
            .catch(() => {});

          handleUpdateElement(
            {
              ...target,
              image: {
                ...target.image!,
                src: dataUrl,
                isPlaceholder: false,
                assetId,
                naturalWidth: img.naturalWidth,
                naturalHeight: img.naturalHeight,
                crop: { xPct: 50, yPct: 50, zoom: 1 },
              },
            },
            true
          );
        };
        img.src = dataUrl;
      };
      reader.readAsDataURL(file);
    },
    [activePage, handleUpdateElement, project.id]
  );

  const handleCreateContinuation = useCallback(
    (sourceId: string) => {
      const source = activePage?.elements.find((e) => e.id === sourceId);
      if (!source?.article) return;

      const contId = createId('art');
      const continuationFrame: NewspaperElement = {
        id: contId,
        type: 'article',
        label: `${source.article.headline || 'बातमी'} (पुढील भाग)`,
        x: Math.min(160, source.x + 15),
        y: Math.min(280, source.y + 20),
        width: Math.min(130, source.width),
        height: 85,
        zIndex: Math.max(2, ...activePage.elements.map((e) => e.zIndex)) + 1,
        locked: false,
        paddingMm: source.paddingMm,
        backgroundColor: '#ffffff',
        borderWidth: 0.6,
        borderColor: '#cbd5e1',
        borderStyle: 'solid',
        borderRadiusMm: 0,
        article: {
          headline: source.article.headline ? `${source.article.headline} (पुढील)` : '',
          body: '',
          columns: Math.min(3, source.article.columns) as 1 | 2 | 3,
          columnGapMm: source.article.columnGapMm,
          columnRule: source.article.columnRule,
          columnRuleColor: source.article.columnRuleColor,
          headlineStyle: source.article.headlineStyle,
          subheadlineStyle: source.article.subheadlineStyle,
          bylineStyle: source.article.bylineStyle,
          bodyStyle: source.article.bodyStyle,
          continuedFromId: sourceId,
          continuationInLabel: `पान ${activePage.pageNumber} वरून`,
        },
      };

      applyProjectChange((prev) => ({
        ...prev,
        pages: prev.pages.map((pg) =>
          pg.id === activePage.id
            ? {
                ...pg,
                elements: [
                  ...pg.elements.map((el) =>
                    el.id === sourceId && el.article
                      ? {
                          ...el,
                          article: {
                            ...el.article,
                            linkedToId: contId,
                            continuationOutLabel: 'पुढे पहा',
                          },
                        }
                      : el
                  ),
                  continuationFrame,
                ],
              }
            : pg
        ),
      }));
      setSelectedElementId(contId);
    },
    [activePage, applyProjectChange]
  );

  // Page Actions
  const buildTemplateMeta = () => ({
    newspaperTitle: project.newspaperTitle,
    tagline: project.tagline,
    email: project.email,
    editorName: project.editorName,
    rniNumber: project.rniNumber,
    editionInfo: project.editionInfo,
    pageSize: project.pageSize,
    orientation: project.orientation,
  });

  const handleAddPageFromTemplate = (templateId: string) => {
    const tpl = getTemplateById(templateId);
    const nextNum = project.pages.length + 1;
    const newPage = tpl.buildPage(nextNum, buildTemplateMeta());
    applyProjectChange((prev) => ({
      ...prev,
      pages: [...prev.pages, newPage],
    }));
    setActivePageId(newPage.id);
    setSelectedElementId(null);
  };

  const handleApplyTemplateToCurrent = (templateId: string) => {
    if (!activePage) return;
    const execute = () => {
      const tpl = getTemplateById(templateId);
      const rebuilt = tpl.buildPage(activePage.pageNumber, buildTemplateMeta());
      rebuilt.id = activePage.id;
      applyProjectChange((prev) => ({
        ...prev,
        pages: prev.pages.map((p) => (p.id === activePage.id ? rebuilt : p)),
      }));
      setSelectedElementId(null);
      showToast('पानाचा टेम्पलेट बदलला.');
    };
    if (activePage.elements.length > 0) {
      setConfirmDialog({
        title: 'टेम्पलेट बदलायचा का?',
        message: 'सध्याच्या पानावरील घटक बदलून नवीन टेम्पलेट लागू होईल. आवश्यक असल्यास Undo वापरता येईल.',
        onConfirm: execute,
      });
    } else {
      execute();
    }
  };

  const handleDuplicatePage = (pageId: string) => {
    const target = project.pages.find((p) => p.id === pageId);
    if (!target) return;
    const cloned: NewspaperPage = JSON.parse(JSON.stringify(target));
    cloned.id = createId('page');
    cloned.elements = cloned.elements.map((e) => ({ ...e, id: createId(e.type.slice(0, 3)) }));
    const idx = project.pages.findIndex((p) => p.id === pageId);
    const nextPages = [...project.pages];
    nextPages.splice(idx + 1, 0, cloned);
    const renumbered = nextPages.map((p, i) => ({
      ...p,
      pageNumber: i + 1,
      name: p.name.replace(/^पान \d+/, `पान ${i + 1}`),
      elements: p.elements.map((el) =>
        el.type === 'running-header' && el.runningHeader
          ? { ...el, runningHeader: { ...el.runningHeader, pageNumberText: String(i + 1) } }
          : el
      ),
    }));
    applyProjectChange((prev) => ({ ...prev, pages: renumbered }));
    setActivePageId(cloned.id);
  };

  const handleDeletePage = (pageId: string) => {
    if (project.pages.length <= 1) return;
    setConfirmDialog({
      title: 'पान हटवायचे का?',
      message: 'हे पान प्रकल्पातून काढले जाईल. आवश्यकता भासल्यास Undo ने परत मिळवता येईल.',
      onConfirm: () => {
        const filtered = project.pages
          .filter((p) => p.id !== pageId)
          .map((p, i) => ({
            ...p,
            pageNumber: i + 1,
            name: p.name.replace(/^पान \d+/, `पान ${i + 1}`),
            elements: p.elements.map((el) =>
              el.type === 'running-header' && el.runningHeader
                ? { ...el, runningHeader: { ...el.runningHeader, pageNumberText: String(i + 1) } }
                : el
            ),
          }));
        applyProjectChange((prev) => ({ ...prev, pages: filtered }));
        if (activePageId === pageId) {
          setActivePageId(filtered[0]?.id || '');
        }
        setSelectedElementId(null);
      },
    });
  };

  const handleMovePage = (pageId: string, dir: 'up' | 'down') => {
    const idx = project.pages.findIndex((p) => p.id === pageId);
    if (idx < 0) return;
    const swapIdx = dir === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= project.pages.length) return;
    const next = [...project.pages];
    [next[idx], next[swapIdx]] = [next[swapIdx], next[idx]];
    const renumbered = next.map((p, i) => ({
      ...p,
      pageNumber: i + 1,
      elements: p.elements.map((el) =>
        el.type === 'running-header' && el.runningHeader
          ? { ...el, runningHeader: { ...el.runningHeader, pageNumberText: String(i + 1) } }
          : el
      ),
    }));
    applyProjectChange((prev) => ({ ...prev, pages: renumbered }));
  };

  const handleChangePageSize = (nextSize: PageSizeId, nextOrientation: Orientation) => {
    if (nextSize === project.pageSize && nextOrientation === project.orientation) return;
    applyProjectChange((prev) => ({
      ...prev,
      pageSize: nextSize,
      orientation: nextOrientation,
      pages: prev.pages.map((pg) =>
        scalePageToDimensions(pg, prev.pageSize, prev.orientation, nextSize, nextOrientation)
      ),
    }));
  };

  // Keyboard shortcuts (Undo/Redo/Copy/Paste/Duplicate/Delete)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        if (isInput) return;
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        if (isInput) return;
        e.preventDefault();
        handleRedo();
        return;
      }
      if (isInput) return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'c' && selectedElement) {
        e.preventDefault();
        setClipboardElement(JSON.parse(JSON.stringify(selectedElement)));
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'v' && clipboardElement) {
        e.preventDefault();
        const maxZ = Math.max(1, ...activePage.elements.map((el) => el.zIndex));
        const pasted: NewspaperElement = JSON.parse(JSON.stringify(clipboardElement));
        pasted.id = createId(pasted.type.slice(0, 3));
        pasted.x = Math.round((pasted.x + 6) * 10) / 10;
        pasted.y = Math.round((pasted.y + 6) * 10) / 10;
        pasted.zIndex = maxZ + 1;
        pasted.locked = false;
        applyProjectChange((prev) => ({
          ...prev,
          pages: prev.pages.map((pg) =>
            pg.id === activePage.id ? { ...pg, elements: [...pg.elements, pasted] } : pg
          ),
        }));
        setSelectedElementId(pasted.id);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd' && selectedElement) {
        e.preventDefault();
        handleDuplicateElement(selectedElement.id);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedElement) {
        e.preventDefault();
        handleDeleteElement(selectedElement.id);
      } else if (e.key === 'Escape') {
        setEditingElementId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activePage,
    applyProjectChange,
    clipboardElement,
    handleDeleteElement,
    handleDuplicateElement,
    handleRedo,
    handleUndo,
    selectedElement,
  ]);

  const handleInsertNews = useCallback(
    (news: NewsDraft) => {
      if (!activePage) return;
      const result = insertNewsIntoPage(activePage, news, project);
      if (!result.ok || !result.page) {
        showToast(result.message);
        return;
      }
      applyProjectChange((prev) => ({
        ...prev,
        pages: prev.pages.map((pg) => (pg.id === activePage.id ? result.page! : pg)),
      }));
      if (result.insertedElementId) {
        setSelectedElementId(result.insertedElementId);
      }
      setShowNewsManager(false);
      showToast(result.message);
    },
    [activePage, project, applyProjectChange, showToast]
  );

  const handleSmartBalancePages = useCallback(() => {
    const drafts = readNewsDrafts();
    const res = balanceAndFillProjectPages(project, drafts, flowMap);
    if (res.placedCount > 0 || res.fixedImagesCount > 0) {
      applyProjectChange(() => res.project, true);
    }
    showToast(res.summaryMessage);
  }, [project, flowMap, applyProjectChange, showToast]);
  const cropTargetElement = useMemo(
    () => activePage?.elements.find((e) => e.id === cropElementId) ?? null,
    [activePage, cropElementId]
  );

  const exportDims = getPageDimensionsMm(project.pageSize, project.orientation);

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#eceef2]">
      <TopToolbar
        projectName={project.name}
        saveStatusText={saveStatusText}
        canUndo={past.length > 0}
        canRedo={future.length > 0}
        pageSize={project.pageSize}
        orientation={project.orientation}
        previewMode={previewMode}
        onRenameProject={(name) => applyProjectChange((prev) => ({ ...prev, name }), false)}
        onNewProject={() => setProjectModalTab('new')}
        onOpenProjects={() => setProjectModalTab('open')}
        onManualSave={async () => {
          const stamped = { ...project, updatedAt: new Date().toISOString() };
          await storage.saveProject(stamped);
          await refreshSummaries();
          setSaveStatusText(`✓ Saved · ${new Date().toLocaleTimeString('mr-IN')}`);
        }}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onChangePageSize={handleChangePageSize}
        onAddPage={() => setTemplateModalMode('add-page')}
        onTogglePreview={() => {
          setPreviewMode((p) => !p);
          setSelectedElementId(null);
          setEditingElementId(null);
        }}
        onExportPdf={() => setShowPdfModal(true)}
        onOpenNewsManager={() => setShowNewsManager(true)}
      />

      <div className="flex-1 flex min-h-0 overflow-hidden">
        {!previewMode && (
          <LeftSidebar
            pages={project.pages}
            activePageId={activePage.id}
            pageSize={project.pageSize}
            orientation={project.orientation}
            flowMap={flowMap}
            onSelectPage={(id) => {
              setActivePageId(id);
              setSelectedElementId(null);
              setEditingElementId(null);
            }}
            onAddPageWithPicker={() => setTemplateModalMode('add-page')}
            onDuplicatePage={handleDuplicatePage}
            onDeletePage={handleDeletePage}
            onMovePage={handleMovePage}
            onAddPageFromTemplate={handleAddPageFromTemplate}
            onApplyTemplateToCurrent={handleApplyTemplateToCurrent}
            onAddElement={handleAddElement}
          />
        )}

        <NewspaperCanvas
          page={activePage}
          allPages={project.pages}
          totalPages={project.pages.length}
          pageSize={project.pageSize}
          orientation={project.orientation}
          selectedElementId={selectedElementId}
          editingElementId={editingElementId}
          flowMap={flowMap}
          zoom={zoom}
          showRulers={showRulers}
          showGuides={showGuides}
          previewMode={previewMode}
          onZoomChange={setZoom}
          onToggleRulers={() => setShowRulers((r) => !r)}
          onToggleGuides={() => setShowGuides((g) => !g)}
          onTogglePreview={() => {
            setPreviewMode((p) => !p);
            setSelectedElementId(null);
            setEditingElementId(null);
          }}
          onPrevPage={() => {
            const idx = project.pages.findIndex((p) => p.id === activePage.id);
            if (idx > 0) {
              setActivePageId(project.pages[idx - 1].id);
              setSelectedElementId(null);
            }
          }}
          onNextPage={() => {
            const idx = project.pages.findIndex((p) => p.id === activePage.id);
            if (idx >= 0 && idx < project.pages.length - 1) {
              setActivePageId(project.pages[idx + 1].id);
              setSelectedElementId(null);
            }
          }}
          onSelectElement={setSelectedElementId}
          onStartEdit={setEditingElementId}
          onUpdateElement={handleUpdateElement}
          onUpdatePage={handleUpdatePage}
          onCommitHistory={commitDeferredHistory}
          onDuplicateElement={handleDuplicateElement}
          onDeleteElement={handleDeleteElement}
          onMoveLayer={handleMoveLayer}
          onCreateContinuation={handleCreateContinuation}
          onSmartBalancePages={handleSmartBalancePages}
          onOpenNewsManager={() => setShowNewsManager(true)}
        />

        {!previewMode && (
          <RightSidebar
            page={activePage}
            allPages={project.pages}
            pageSize={project.pageSize}
            orientation={project.orientation}
            selectedElement={selectedElement}
            flowMap={flowMap}
            onUpdateElement={handleUpdateElement}
            onUpdatePage={handleUpdatePage}
            onUpdateAllPages={(updater) =>
              applyProjectChange(
                (prev) => ({
                  ...prev,
                  pages: updater(prev.pages),
                }),
                true
              )
            }
            onChangePageSize={handleChangePageSize}
            onDuplicateElement={handleDuplicateElement}
            onDeleteElement={handleDeleteElement}
            onMoveLayer={handleMoveLayer}
            onOpenImageCrop={(id) => setCropElementId(id)}
            onUploadImageForElement={handleUploadImageForElement}
            onCreateContinuation={handleCreateContinuation}
            onOpenTemplateGallery={() => setTemplateModalMode('replace-current')}
          />
        )}
      </div>

      {showNewsManager && (
        <NewsManagerModal
          pages={project.pages}
          activePageNumber={activePage.pageNumber}
          onClose={() => setShowNewsManager(false)}
          onInsert={handleInsertNews}
        />
      )}

      {/* Template Picker Modal */}
      {templateModalMode && (
        <TemplateGalleryModal
          mode={templateModalMode}
          onClose={() => setTemplateModalMode(null)}
          onSelectTemplate={(tplId) => {
            if (templateModalMode === 'add-page') {
              handleAddPageFromTemplate(tplId);
            } else {
              handleApplyTemplateToCurrent(tplId);
            }
          }}
        />
      )}

      {/* Project Manager Modal */}
      {projectModalTab && (
        <ProjectManagerModal
          activeProject={project}
          summaries={summaries}
          initialTab={projectModalTab}
          onClose={() => setProjectModalTab(null)}
          onCreateProject={async (opts) => {
            const now = new Date().toISOString();
            const tpl = getTemplateById(opts.firstTemplateId);
            const meta = {
              newspaperTitle: opts.newspaperTitle,
              tagline: 'खऱ्या माहितीचा शोध घेणारे मराठी साप्ताहिक',
              email: 'editor@newspaper.example',
              editorName: 'संपादक नाव',
              rniNumber: 'RNI REG/2026/00001',
              editionInfo: 'सोमवार : विशेष अंक',
              pageSize: opts.pageSize,
              orientation: opts.orientation,
            };
            const firstPage = tpl.buildPage(1, meta);
            const created: NewspaperProject = {
              id: `proj-${Date.now().toString(36)}`,
              name: opts.name,
              ...meta,
              pages: [firstPage],
              createdAt: now,
              updatedAt: now,
              schemaVersion: 1,
            };
            await storage.saveProject(created);
            await storage.setActiveProjectId(created.id);
            setProject(created);
            setActivePageId(firstPage.id);
            setSelectedElementId(null);
            setPast([]);
            setFuture([]);
            await refreshSummaries();
          }}
          onOpenProject={async (id) => {
            const loaded = await storage.getProject(id);
            if (!loaded) return;
            const { upgraded, didUpgrade } = upgradeSampleProjectToEightPages(loaded);
            if (didUpgrade) {
              await storage.saveProject(upgraded);
              await refreshSummaries();
            }
            await storage.setActiveProjectId(upgraded.id);
            setProject(upgraded);
            setActivePageId(upgraded.pages[0]?.id || '');
            setSelectedElementId(null);
            setPast([]);
            setFuture([]);
          }}
          onDuplicateProject={async (id) => {
            const src = await storage.getProject(id);
            if (!src) return;
            const copy: NewspaperProject = JSON.parse(JSON.stringify(src));
            copy.id = `proj-${Date.now().toString(36)}`;
            copy.name = `${src.name} (Copy)`;
            copy.updatedAt = new Date().toISOString();
            await storage.saveProject(copy);
            await refreshSummaries();
          }}
          onRenameProject={async (id, newName) => {
            if (id === project.id) {
              setProject((p) => ({ ...p, name: newName }));
            } else {
              const target = await storage.getProject(id);
              if (target) {
                await storage.saveProject({
                  ...target,
                  name: newName,
                  updatedAt: new Date().toISOString(),
                });
              }
            }
            await refreshSummaries();
          }}
          onDeleteProject={(id) => {
            setConfirmDialog({
              title: 'प्रकल्प हटवायचा का?',
              message: 'हा वृत्तपत्र प्रकल्प आणि त्यातील छायाचित्रे कायमची हटवली जातील.',
              onConfirm: async () => {
                await storage.deleteProject(id);
                const remaining = await storage.listProjects();
                if (id === project.id) {
                  if (remaining.length > 0) {
                    const next = await storage.getProject(remaining[0].id);
                    if (next) {
                      setProject(next);
                      setActivePageId(next.pages[0]?.id || '');
                      await storage.setActiveProjectId(next.id);
                    }
                  } else {
                    const fresh = createSampleEightPageProject();
                    await storage.saveProject(fresh);
                    await storage.setActiveProjectId(fresh.id);
                    setProject(fresh);
                    setActivePageId(fresh.pages[0]?.id || '');
                  }
                }
                await refreshSummaries();
                showToast('प्रकल्प हटवला.');
              },
            });
          }}
          onExportJson={async () => {
            const jsonText = await exportProjectBundle(project);
            const blob = new Blob([jsonText], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${project.id}.newspaper.json`;
            a.click();
            URL.revokeObjectURL(url);
            showToast('JSON Backup डाउनलोड झाले.');
          }}
          onImportJson={async (file) => {
            try {
              const text = await file.text();
              const imported = await importProjectBundle(text);
              setProject(imported);
              setActivePageId(imported.pages[0]?.id || '');
              setSelectedElementId(null);
              await refreshSummaries();
              setProjectModalTab(null);
              showToast('JSON Backup यशस्वीपणे Restore झाले.');
            } catch (err) {
              showToast(err instanceof Error ? err.message : 'अवैध JSON Backup फाइल.');
            }
          }}
          onResetToSample={async () => {
            const sample = createSampleEightPageProject();
            await storage.saveProject(sample);
            await storage.setActiveProjectId(sample.id);
            setProject(sample);
            setActivePageId(sample.pages[0]?.id || '');
            setSelectedElementId(null);
            await refreshSummaries();
            setProjectModalTab(null);
            showToast('८-पानांचा पूर्ण संदर्भ अंक उघडला.');
          }}
        />
      )}

      {/* Image Crop & Position Modal */}
      {cropTargetElement?.image && (
        <ImageCropModal
          element={cropTargetElement}
          onClose={() => setCropElementId(null)}
          onApply={(updated) => handleUpdateElement(updated, true)}
        />
      )}

      {/* PDF & Prepress Export Modal */}
      {showPdfModal && (
        <PdfExportModal
          project={project}
          flowMap={flowMap}
          renderPageElement={renderPageForPdf}
          onApplyBalancedProject={(balanced) => {
            applyProjectChange(() => balanced, true);
            showToast('संतुलित केलेले प्रकल्प बदल जतन झाले.');
          }}
          onOpenNewsManager={() => {
            setShowPdfModal(false);
            setShowNewsManager(true);
          }}
          onClose={() => {
            setShowPdfModal(false);
            setExportRenderState(null);
          }}
        />
      )}

      {/* Offscreen 1:1 Print Stage for Pixel-Perfect High-DPI Hybrid PDF Capture */}
      {exportRenderState && (
        <div
          aria-hidden="true"
          style={{
            position: 'fixed',
            left: '-99999px',
            top: 0,
            pointerEvents: 'none',
            zIndex: -1,
          }}
        >
          <div
            ref={exportStageRef}
            className="export-stage relative"
            style={{
              width: exportDims.widthMm * MM_TO_PX,
              height: exportDims.heightMm * MM_TO_PX,
              backgroundColor:
                exportRenderState.layerMode === 'text-only'
                  ? 'transparent'
                  : exportRenderState.page.backgroundColor || '#ffffff',
              overflow: 'hidden',
            }}
          >
            {[...exportRenderState.page.elements]
              .sort((a, b) => a.zIndex - b.zIndex)
              .map((el) => (
                <div
                  key={el.id}
                  style={{
                    position: 'absolute',
                    left: el.x * MM_TO_PX,
                    top: el.y * MM_TO_PX,
                    width: el.width * MM_TO_PX,
                    height: el.height * MM_TO_PX,
                    zIndex: el.zIndex,
                  }}
                >
                  <ElementRenderer
                    element={el}
                    flowResult={el.type === 'article' ? flowMap.get(el.id) : undefined}
                    exportLayerMode={exportRenderState.layerMode}
                  />
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Non-blocking Confirmation Modal */}
      {confirmDialog && (
        <div className="fixed inset-0 z-[60] bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-md p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900">{confirmDialog.title}</h3>
            <p className="text-xs text-slate-600 leading-relaxed">{confirmDialog.message}</p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDialog(null)}
                className="px-4 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                रद्द करा
              </button>
              <button
                type="button"
                onClick={() => {
                  const fn = confirmDialog.onConfirm;
                  setConfirmDialog(null);
                  fn();
                }}
                className="px-4 py-1.5 rounded-lg bg-[#D41724] hover:bg-[#b5121d] text-white text-xs font-bold"
              >
                होय, पुढे जा
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[70] bg-slate-900 text-white px-4 py-2 rounded-lg shadow-lg text-xs font-semibold border border-slate-700">
          {toastMessage}
        </div>
      )}
    </div>
  );
}

export default App;
