import { ApiError, fetcher } from '@/lib/fetcher'

// ==================== 通用 AI 搜索（/search/v1） ====================

interface ApiResponse<T> {
  code: number
  message: string
  data: T
}

/** 搜索筛选项，均可省略；显式值覆盖 AI 推断，数组传 [] 可清除该项 */
export interface AiSearchOptions {
  query?: string
  count?: number
  ori_question?: string | null
  localization?: string
  need_content?: boolean
  after?: string // YYYY-MM-DD
  before?: string // YYYY-MM-DD
  sites?: string[]
  exclude_sites?: string[]
  languages?: string[]
  exclude_words?: string[]
  exact_phrases?: string[]
  exclude_phrases?: string[]
}

/** 单条搜索结果，id 为本条记录内的整数编号，用于勾选来源和显示引用 [n] */
export interface AiSearchResult {
  id: number
  title: string
  url: string
  snippet: string
  summary: string
  content: string
}

export interface AiSearchCall {
  query: string
  ori_question?: string | null
  count?: number
  need_content?: boolean
}

export interface AiSelectedSummary {
  result_ids: number[]
  summary: string
  truncated_ids: number[]
}

/** 已保存的搜索记录，id 为记录 UUID */
export interface AiSearchRecord {
  id: string
  user_id: string
  question: string
  favorite: boolean
  create_time: string
  search_data: {
    options: AiSearchOptions
    calls: AiSearchCall[]
    results: AiSearchResult[]
    summary: string | null
  }
  selected_summary: AiSelectedSummary | null
}

export interface AiSearchHistoryItem {
  id: string
  question: string
  favorite: boolean
  create_time: string
}

export type AiSearchStage = 'planning' | 'searching' | 'fetching' | 'summarizing'

export type AiSearchStreamEvent<TResult> =
  | { type: 'progress'; stage: AiSearchStage; index?: number; total?: number; result_id?: number }
  | { type: 'search_results'; data: AiSearchResult[] }
  | { type: 'delta'; content: string }
  | { type: 'result'; data: TResult }
  | { type: 'error'; status: number; message: string }

/** 普通 HTTP 错误读取 detail；FastAPI 校验失败时 detail 为错误数组 */
export function getAiSearchErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    const detail = (error.data as { detail?: unknown } | null)?.detail
    if (typeof detail === 'string') return detail
    if (Array.isArray(detail)) {
      return detail.map(item => (item as { msg?: string })?.msg ?? JSON.stringify(item)).join('；')
    }
    return `请求失败（${error.status}）`
  }
  return error instanceof Error && error.message ? error.message : '未知错误'
}

/** 流式搜索，返回 text/event-stream 的 Response */
export async function aiSearchByStream(
  question: string,
  options: AiSearchOptions | undefined,
  signal?: AbortSignal,
): Promise<Response> {
  return fetcher('/search/v1/search?stream=true', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(options ? { question, options } : { question }),
    signal,
  })
}

/** 勾选结果再总结（流式），返回 text/event-stream 的 Response */
export async function summarizeSelectedByStream(
  recordId: string,
  resultIds: number[],
  signal?: AbortSignal,
): Promise<Response> {
  return fetcher(`/search/v1/history/${encodeURIComponent(recordId)}/summary?stream=true`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ result_ids: resultIds }),
    signal,
  })
}

export async function getAiSearchHistory(): Promise<ApiResponse<AiSearchHistoryItem[]>> {
  return fetcher('/search/v1/history')
}

export async function getAiSearchRecord(recordId: string): Promise<ApiResponse<AiSearchRecord>> {
  return fetcher(`/search/v1/history/${encodeURIComponent(recordId)}`)
}

export async function setAiSearchFavorite(
  recordId: string,
  favorite: boolean,
): Promise<ApiResponse<{ favorite: boolean }>> {
  return fetcher(`/search/v1/history/${encodeURIComponent(recordId)}/favorite`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ favorite }),
  })
}

export async function deleteAiSearchRecord(recordId: string): Promise<ApiResponse<null>> {
  return fetcher(`/search/v1/history/${encodeURIComponent(recordId)}`, { method: 'DELETE' })
}
