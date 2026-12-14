import type { NewsBoxFormat, NewsCategory, NewsLengthVariant } from '../types/newspaper';

export type NewsAiAction =
  | 'generate-article'
  | 'rewrite-headline'
  | 'generate-subheadline'
  | 'expand-article'
  | 'summarize-article';

export interface NewsAiStatus {
  available: boolean;
  model: string | null;
}

export interface NewsAiRequest {
  action: NewsAiAction;
  language: 'Marathi' | 'Hindi' | 'English';
  category: NewsCategory;
  lengthVariant: NewsLengthVariant;
  boxFormat?: NewsBoxFormat;
  topic?: string;
  headline?: string;
  subheadline?: string;
  body?: string;
  existingHeadlines?: string[];
}

export interface NewsAiResponse {
  headline: string;
  subheadline: string;
  byline: string;
  body: string;
  category: NewsCategory;
  publicationDate: string;
  verificationStatus: 'ai-sample';
  verificationLabel: string;
  approvalStatus: 'pending';
  model: string;
}

export async function checkNewsAiStatus(): Promise<NewsAiStatus> {
  try {
    const res = await fetch('/api/news/ai/status', { method: 'GET' });
    if (!res.ok) {
      return { available: false, model: null };
    }
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return { available: false, model: null };
    }
    const data = (await res.json()) as { available?: boolean; model?: string };
    return {
      available: Boolean(data.available),
      model: data.model ?? null,
    };
  } catch {
    return { available: false, model: null };
  }
}

export async function runNewsAiAction(payload: NewsAiRequest): Promise<NewsAiResponse> {
  const res = await fetch('/api/news/ai', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const contentType = res.headers.get('content-type') || '';
  if (!res.ok) {
    if (contentType.includes('application/json')) {
      const errBody = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errBody.error || `AI सेवा त्रुटी (${res.status})`);
    }
    if (res.status === 404) {
      throw new Error(
        'AI News Assistant सर्व्हरवर उपलब्ध नाही (Static Host वर बॅकएंड API सक्रिय नसते).'
      );
    }
    throw new Error(`AI सेवा उपलब्ध नाही (${res.status}).`);
  }

  if (!contentType.includes('application/json')) {
    throw new Error('AI सर्व्हरकडून वैध JSON प्रतिसाद मिळाला नाही.');
  }

  return (await res.json()) as NewsAiResponse;
}
