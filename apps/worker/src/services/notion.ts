const NOTION_API_BASE = 'https://api.notion.com/v1';
const NOTION_VERSION = '2026-03-11';

type NotionFetch = typeof fetch;

interface NotionPropertySchema {
  type: string;
}

interface NotionDataSource {
  id?: string;
  properties?: Record<string, NotionPropertySchema>;
}

interface NotionDatabase {
  data_sources?: Array<{ id?: string }>;
}

export interface NotionBookingInput {
  bookingId: string;
  customerName: string;
  lineUserId: string;
  menuName: string;
  staffName: string;
  startsAt: string;
  endsAt: string;
  customerNote?: string | null;
  googleMeetUrl?: string | null;
}

export interface NotionFormSubmissionInput {
  formId: string;
  formName: string;
  submissionId: string;
  customerName: string;
  lineUserId: string;
  answers: Record<string, unknown>;
  submittedAt: string;
}

const REQUIRED_PROPERTIES: Record<string, Record<string, unknown>> = {
  予約日時: { date: {} },
  メニュー: { rich_text: {} },
  担当者: { rich_text: {} },
  LINEユーザーID: { rich_text: {} },
  相談内容: { rich_text: {} },
  ステータス: {
    select: {
      options: [
        { name: '予約確定', color: 'green' },
        { name: 'キャンセル', color: 'red' },
      ],
    },
  },
  'Google Meet': { url: {} },
  予約ID: { rich_text: {} },
};

const FORM_REQUIRED_PROPERTIES: Record<string, Record<string, unknown>> = {
  フォーム名: { rich_text: {} },
  回答内容: { rich_text: {} },
  送信日時: { date: {} },
  フォーム回答ID: { rich_text: {} },
};

function richText(content: string): { rich_text: Array<{ text: { content: string } }> } {
  return { rich_text: [{ text: { content: content.slice(0, 2000) } }] };
}

export class NotionClient {
  constructor(
    private readonly token: string,
    private readonly dataSourceId: string,
    // Store a wrapper instead of the native fetch function itself. Cloudflare's
    // runtime checks fetch's receiver, so calling an unbound reference throws
    // "Illegal invocation" before the request reaches Notion.
    private readonly request: NotionFetch = (input, init) => fetch(input, init),
  ) {}

  private resolvedDataSourceId: string | null = null;

  private async call<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await this.request(`${NOTION_API_BASE}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${this.token}`,
        'Notion-Version': NOTION_VERSION,
        'Content-Type': 'application/json',
        ...init?.headers,
      },
    });
    const data = (await response.json().catch(() => ({}))) as T & { message?: string };
    if (!response.ok) {
      throw new Error(`Notion API error ${response.status}: ${data.message ?? 'unknown error'}`);
    }
    return data;
  }

  private async getDataSource(): Promise<NotionDataSource> {
    if (this.resolvedDataSourceId) {
      return this.call<NotionDataSource>(
        `/data_sources/${encodeURIComponent(this.resolvedDataSourceId)}`,
      );
    }

    try {
      const source = await this.call<NotionDataSource>(
        `/data_sources/${encodeURIComponent(this.dataSourceId)}`,
      );
      this.resolvedDataSourceId = source.id ?? this.dataSourceId;
      return source;
    } catch (sourceError) {
      // The value configured in older deployments may be the Notion database
      // (container) ID. Resolve its first data source for the current API.
      const database = await this.call<NotionDatabase>(
        `/databases/${encodeURIComponent(this.dataSourceId)}`,
      );
      const resolvedId = database.data_sources?.[0]?.id;
      if (!resolvedId) throw sourceError;
      this.resolvedDataSourceId = resolvedId;
      return this.call<NotionDataSource>(
        `/data_sources/${encodeURIComponent(resolvedId)}`,
      );
    }
  }

  private async ensureSchema(extraProperties: Record<string, Record<string, unknown>> = {}): Promise<string> {
    const source = await this.getDataSource();
    const dataSourceId = this.resolvedDataSourceId!;
    const properties = source.properties ?? {};
    const titleProperty = Object.entries(properties).find(([, property]) => property.type === 'title');
    if (!titleProperty) throw new Error('Notion data source requires a title property');

    const missing = Object.fromEntries(
      Object.entries({ ...REQUIRED_PROPERTIES, ...extraProperties }).filter(([name]) => !properties[name]),
    );
    if (Object.keys(missing).length > 0) {
      await this.call(`/data_sources/${encodeURIComponent(dataSourceId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ properties: missing }),
      });
    }
    return titleProperty[0];
  }

  async createBooking(input: NotionBookingInput): Promise<{ pageId: string; url: string | null }> {
    const titlePropertyName = await this.ensureSchema();
    const properties: Record<string, unknown> = {
      [titlePropertyName]: {
        title: [{ text: { content: input.customerName.slice(0, 2000) || 'LINE申込者' } }],
      },
      予約日時: { date: { start: input.startsAt, end: input.endsAt } },
      メニュー: richText(input.menuName),
      担当者: richText(input.staffName),
      LINEユーザーID: richText(input.lineUserId),
      相談内容: richText(input.customerNote ?? ''),
      ステータス: { select: { name: '予約確定' } },
      予約ID: richText(input.bookingId),
    };
    if (input.googleMeetUrl) properties['Google Meet'] = { url: input.googleMeetUrl };

    const page = await this.call<{ id?: string; url?: string }>('/pages', {
      method: 'POST',
      body: JSON.stringify({
        parent: { data_source_id: this.resolvedDataSourceId },
        properties,
      }),
    });
    if (!page.id) throw new Error('Notion create page response missing id');
    return { pageId: page.id, url: page.url ?? null };
  }

  /** フォーム回答として作った Notion ページに、予約確定情報を追記する。 */
  async updateFormSubmissionWithBooking(pageId: string, input: NotionBookingInput): Promise<void> {
    await this.ensureSchema();
    const properties: Record<string, unknown> = {
      予約日時: { date: { start: input.startsAt, end: input.endsAt } },
      メニュー: richText(input.menuName),
      担当者: richText(input.staffName),
      LINEユーザーID: richText(input.lineUserId),
      相談内容: richText(input.customerNote ?? ''),
      ステータス: { select: { name: '予約確定' } },
      予約ID: richText(input.bookingId),
    };
    if (input.googleMeetUrl) properties['Google Meet'] = { url: input.googleMeetUrl };

    await this.call(`/pages/${encodeURIComponent(pageId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ properties }),
    });
  }

  /** 旧バージョンで保存したフォーム行も、回答 ID から検索して予約情報を追記できる。 */
  async findFormSubmissionPage(submissionId: string): Promise<string | null> {
    await this.ensureSchema(FORM_REQUIRED_PROPERTIES);
    const result = await this.call<{ results?: Array<{ id?: string }> }>(
      `/data_sources/${encodeURIComponent(this.resolvedDataSourceId!)}/query`,
      {
        method: 'POST',
        body: JSON.stringify({
          filter: {
            property: 'フォーム回答ID',
            rich_text: { equals: submissionId },
          },
          page_size: 1,
        }),
      },
    );
    return result.results?.[0]?.id ?? null;
  }

  async createFormSubmission(input: NotionFormSubmissionInput): Promise<{ pageId: string; url: string | null }> {
    const titlePropertyName = await this.ensureSchema(FORM_REQUIRED_PROPERTIES);
    const answerText = Object.entries(input.answers)
      .map(([label, value]) => `${label}: ${Array.isArray(value) ? value.join(', ') : String(value ?? '')}`)
      .join('\n');
    const page = await this.call<{ id?: string; url?: string }>('/pages', {
      method: 'POST',
      body: JSON.stringify({
        parent: { data_source_id: this.resolvedDataSourceId },
        properties: {
          [titlePropertyName]: { title: [{ text: { content: `${input.formName} - ${input.customerName}`.slice(0, 2000) } }] },
          フォーム名: richText(input.formName),
          回答内容: richText(answerText),
          送信日時: { date: { start: input.submittedAt } },
          フォーム回答ID: richText(input.submissionId),
          LINEユーザーID: richText(input.lineUserId),
        },
      }),
    });
    if (!page.id) throw new Error('Notion create page response missing id');
    return { pageId: page.id, url: page.url ?? null };
  }
}
