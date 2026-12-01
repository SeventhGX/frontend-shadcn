"use client"

import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { AlertCircle, FileText, Loader2, Sparkles, Star } from "lucide-react"
import { AuthGuard } from "@/components/common/auth-guard"
import { Button } from "@/components/ui/button"
import { readSseStream } from "@/lib/sse"
import { cn } from "@/lib/utils"
import {
  aiSearchByStream,
  getAiSearchErrorMessage,
  getAiSearchRecord,
  setAiSearchFavorite,
  summarizeSelectedByStream,
  type AiSearchCall,
  type AiSearchHistoryItem,
  type AiSearchRecord,
  type AiSearchResult,
  type AiSearchStreamEvent,
  type AiSelectedSummary,
} from "@/features/search/api"
import { SearchBox } from "./search-box"
import { emptySearchOptions, SearchOptionsPopover, toAiSearchOptions } from "./search-options"
import { SummaryPanel, type SummaryTab } from "./summary-panel"
import { ResultList, resultElementId } from "./result-list"

const examples = [
  "有哪些关于钠离子电池寿命的新研究？",
  "工业机器人行业 2026 年的主要发展趋势",
  "数字孪生在制造业中的典型应用案例",
]

function progressText(event: Extract<AiSearchStreamEvent<unknown>, { type: "progress" }>) {
  const step = event.index && event.total ? `（${event.index}/${event.total}）` : ""
  switch (event.stage) {
    case "planning":
      return "正在分析问题，规划搜索…"
    case "searching":
      return `正在搜索网页${step}…`
    case "fetching":
      return `正在读取网页${event.result_id ? ` [${event.result_id}]` : ""}${step}…`
    case "summarizing":
      return "正在生成总结…"
    default:
      return "处理中…"
  }
}

function ErrorAlert({ children }: { children: React.ReactNode }) {
  return (
    <div role="alert" className="flex items-start gap-2 rounded-md bg-destructive/10 p-3 text-sm text-destructive">
      <AlertCircle className="mt-0.5 size-4 shrink-0" />
      <span>{children}</span>
    </div>
  )
}

export default function AiSearchPage() {
  const [input, setInput] = useState("")
  const [optionsForm, setOptionsForm] = useState(emptySearchOptions)

  // 当前展示的搜索记录
  const [question, setQuestion] = useState("")
  const [recordId, setRecordId] = useState<string | null>(null)
  const [favorite, setFavorite] = useState(false)
  const [calls, setCalls] = useState<AiSearchCall[]>([])
  const [results, setResults] = useState<AiSearchResult[]>([])
  const [summary, setSummary] = useState("")
  const [searching, setSearching] = useState(false)
  const [loadingRecord, setLoadingRecord] = useState(false)
  const [progress, setProgress] = useState("")
  const [searchError, setSearchError] = useState("")

  // AI 总结 tab 与勾选结果的二次总结
  const [tab, setTab] = useState<SummaryTab>("default")
  const [selectedIds, setSelectedIds] = useState<number[]>([])
  const [selectedSummary, setSelectedSummary] = useState<AiSelectedSummary | null>(null)
  const [selectedDraft, setSelectedDraft] = useState("")
  const [selectedStreaming, setSelectedStreaming] = useState(false)
  const [selectedProgress, setSelectedProgress] = useState("")
  const [selectedError, setSelectedError] = useState("")
  const [highlightId, setHighlightId] = useState<number | null>(null)
  // 每次切换展示内容时递增，使总结面板重新挂载并恢复默认折叠
  const [viewKey, setViewKey] = useState(0)

  const searchAbortRef = useRef<AbortController | null>(null)
  const summaryAbortRef = useRef<AbortController | null>(null)
  const loadRequestRef = useRef(0)
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // 离开页面时中止仍在进行中的请求
  useEffect(() => () => {
    searchAbortRef.current?.abort()
    summaryAbortRef.current?.abort()
    if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current)
  }, [])

  const confirmed = recordId !== null

  /** 中止进行中的请求并清空当前展示 */
  const resetView = () => {
    searchAbortRef.current?.abort()
    searchAbortRef.current = null
    summaryAbortRef.current?.abort()
    summaryAbortRef.current = null
    loadRequestRef.current++
    setViewKey(k => k + 1)
    setRecordId(null)
    setFavorite(false)
    setCalls([])
    setResults([])
    setSummary("")
    setSearching(false)
    setLoadingRecord(false)
    setProgress("")
    setSearchError("")
    setTab("default")
    setSelectedIds([])
    setSelectedSummary(null)
    setSelectedDraft("")
    setSelectedStreaming(false)
    setSelectedProgress("")
    setSelectedError("")
  }

  const applyRecord = (record: AiSearchRecord) => {
    setRecordId(record.id)
    setQuestion(record.question)
    setFavorite(record.favorite)
    setCalls(record.search_data.calls ?? [])
    setResults(record.search_data.results ?? [])
    setSummary(record.search_data.summary ?? "")
    setSelectedSummary(record.selected_summary)
    setSelectedIds(record.selected_summary?.result_ids ?? [])
  }

  const handleSearch = async (text = input) => {
    const q = text.trim()
    if (!q) return
    resetView()
    const controller = new AbortController()
    searchAbortRef.current = controller
    setInput(q)
    setQuestion(q)
    setSearching(true)
    setProgress("正在分析问题，规划搜索…")

    let gotResult = false
    let streamError = ""
    try {
      const response = await aiSearchByStream(q, toAiSearchOptions(optionsForm), controller.signal)
      await readSseStream<AiSearchStreamEvent<AiSearchRecord>>(response, (event) => {
        if (controller.signal.aborted) return
        switch (event.type) {
          case "progress":
            setProgress(progressText(event))
            break
          case "search_results":
            setResults(prev => [...prev, ...event.data])
            break
          case "delta":
            setSummary(prev => prev + event.content)
            break
          case "result":
            gotResult = true
            applyRecord(event.data)
            break
          case "error":
            streamError = event.message || `错误 ${event.status}`
            break
        }
      })
      if (controller.signal.aborted) return
      if (streamError) {
        setSearchError(`搜索失败：${streamError}。已显示的内容未保存。`)
        toast.error(`搜索失败：${streamError}`)
      } else if (!gotResult) {
        setSearchError("连接已中断，本次搜索未确认完成，已显示的内容未保存。")
      }
    } catch (error) {
      if (controller.signal.aborted) return
      const message = getAiSearchErrorMessage(error)
      setSearchError(`搜索失败：${message}`)
      toast.error(`搜索失败：${message}`)
    } finally {
      if (searchAbortRef.current === controller) {
        searchAbortRef.current = null
        setSearching(false)
        setProgress("")
      }
    }
  }

  /** 从历史记录加载完整记录，不重新搜索 */
  const handleSelectHistory = async (item: AiSearchHistoryItem) => {
    resetView()
    const requestId = loadRequestRef.current
    setInput(item.question)
    setQuestion(item.question)
    setFavorite(item.favorite)
    setLoadingRecord(true)
    try {
      const res = await getAiSearchRecord(item.id)
      if (requestId !== loadRequestRef.current) return
      applyRecord(res.data)
    } catch (error) {
      if (requestId !== loadRequestRef.current) return
      setSearchError(`加载搜索记录失败：${getAiSearchErrorMessage(error)}`)
    } finally {
      if (requestId === loadRequestRef.current) setLoadingRecord(false)
    }
  }

  const handleSummarizeSelected = async () => {
    if (!recordId || selectedIds.length === 0) return
    summaryAbortRef.current?.abort()
    const controller = new AbortController()
    summaryAbortRef.current = controller
    const ids = [...selectedIds].sort((a, b) => a - b)
    setTab("selected")
    setSelectedStreaming(true)
    setSelectedDraft("")
    setSelectedError("")
    setSelectedProgress("正在读取所选网页…")

    let gotResult = false
    let streamError = ""
    try {
      const response = await summarizeSelectedByStream(recordId, ids, controller.signal)
      await readSseStream<AiSearchStreamEvent<AiSelectedSummary>>(response, (event) => {
        if (controller.signal.aborted) return
        switch (event.type) {
          case "progress":
            setSelectedProgress(progressText(event))
            break
          case "delta":
            setSelectedDraft(prev => prev + event.content)
            break
          case "result":
            gotResult = true
            setSelectedSummary(event.data)
            break
          case "error":
            streamError = event.message || `错误 ${event.status}`
            break
        }
      })
      if (controller.signal.aborted) return
      // 失败的二次总结不会改写已保存内容，界面上继续展示上一次成功的总结
      if (streamError) {
        setSelectedError(streamError)
        toast.error(`总结失败：${streamError}`)
      } else if (!gotResult) {
        setSelectedError("连接已中断，本次总结未确认完成")
      }
    } catch (error) {
      if (controller.signal.aborted) return
      const message = getAiSearchErrorMessage(error)
      setSelectedError(message)
      toast.error(`总结失败：${message}`)
    } finally {
      if (summaryAbortRef.current === controller) {
        summaryAbortRef.current = null
        setSelectedStreaming(false)
        setSelectedDraft("")
        setSelectedProgress("")
      }
    }
  }

  const toggleFavorite = async () => {
    if (!recordId) return
    const next = !favorite
    try {
      await setAiSearchFavorite(recordId, next)
      setFavorite(next)
    } catch (error) {
      toast.error(`${next ? "收藏" : "取消收藏"}失败：${getAiSearchErrorMessage(error)}`)
    }
  }

  const handleHistoryDelete = (id: string) => {
    if (id !== recordId) return
    resetView()
    setQuestion("")
    toast.info("当前搜索记录已删除")
  }

  const handleCite = (id: number) => {
    const el = document.getElementById(resultElementId(id))
    if (!el) return
    el.scrollIntoView({ behavior: "smooth", block: "center" })
    setHighlightId(id)
    if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current)
    highlightTimerRef.current = setTimeout(() => setHighlightId(null), 1600)
  }

  const toggleSelected = (id: number, checked: boolean) => {
    setSelectedIds(prev => checked ? [...prev.filter(i => i !== id), id] : prev.filter(i => i !== id))
  }

  const canSummarize = confirmed && !searching && !selectedStreaming && selectedIds.length > 0

  return (
    <AuthGuard>
      <div className="min-h-full">
        {/* 顶部搜索栏 */}
        <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur supports-backdrop-filter:bg-background/80">
          <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3">
            <div className="hidden w-28 shrink-0 items-center gap-1.5 font-semibold md:flex">
              <Sparkles className="size-5" />
              AI 搜索
            </div>
            <div className="min-w-0 max-w-3xl flex-1">
              <SearchBox
                value={input}
                onValueChange={setInput}
                onSubmit={() => handleSearch()}
                onSelectHistory={handleSelectHistory}
                onHistoryFavoriteChange={(id, value) => id === recordId && setFavorite(value)}
                onHistoryDelete={handleHistoryDelete}
                disabled={loadingRecord}
                submitting={searching}
                actions={<SearchOptionsPopover value={optionsForm} onChange={setOptionsForm} />}
              />
            </div>
          </div>
        </header>

        <div className="mx-auto max-w-6xl px-4 py-5 md:pl-36">
          <div className="max-w-3xl space-y-5">
            {!question ? (
              <div className="flex flex-col items-center gap-4 py-20 text-center">
                <div className="flex size-14 items-center justify-center rounded-2xl bg-muted">
                  <Sparkles className="size-7 text-muted-foreground" />
                </div>
                <div className="space-y-1">
                  <h1 className="text-2xl font-semibold">AI 搜索</h1>
                  <p className="text-sm text-muted-foreground">
                    输入问题，AI 会自动拆解查询、检索网页，并生成带引用来源的总结。
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2">
                  {examples.map(example => (
                    <Button
                      key={example}
                      variant="outline"
                      size="sm"
                      className="rounded-full font-normal"
                      onClick={() => handleSearch(example)}
                    >
                      {example}
                    </Button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-start gap-2">
                  <h1 className="flex-1 text-xl font-semibold leading-snug break-words">{question}</h1>
                  {confirmed && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={toggleFavorite}
                      aria-label={favorite ? "取消收藏" : "收藏"}
                      title={favorite ? "取消收藏" : "收藏"}
                    >
                      <Star className={cn(favorite && "fill-amber-400 text-amber-400")} />
                    </Button>
                  )}
                </div>

                {searchError && <ErrorAlert>{searchError}</ErrorAlert>}

                {loadingRecord ? (
                  <div role="status" className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
                    <Loader2 className="size-4 animate-spin" />
                    正在加载搜索记录…
                  </div>
                ) : (
                  <>
                    {(searching || summary || confirmed) && (
                      <SummaryPanel
                        key={viewKey}
                        tab={tab}
                        onTabChange={setTab}
                        results={results}
                        onCite={handleCite}
                        summary={summary}
                        searching={searching}
                        confirmed={confirmed}
                        progress={progress}
                        selectedSummary={selectedSummary}
                        selectedDraft={selectedDraft}
                        selectedStreaming={selectedStreaming}
                        selectedProgress={selectedProgress}
                        selectedError={selectedError}
                        selectedCount={selectedIds.length}
                        onSummarizeSelected={handleSummarizeSelected}
                        canSummarize={canSummarize}
                      />
                    )}

                    {results.length > 0 && (
                      <section className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2 px-3">
                          <FileText className="size-4" />
                          <span className="font-semibold">搜索结果（{results.length} 条）</span>
                          {searching && <Loader2 className="size-3.5 animate-spin text-muted-foreground" />}
                          {selectedIds.length > 0 && (
                            <span className="ml-auto flex items-center gap-1 text-sm text-muted-foreground">
                              已选 {selectedIds.length} 条
                              <Button variant="ghost" size="sm" className="h-7 px-2" onClick={() => setSelectedIds([])}>
                                清除
                              </Button>
                              <Button size="sm" className="h-7" onClick={handleSummarizeSelected} disabled={!canSummarize}>
                                <Sparkles />
                                总结所选
                              </Button>
                            </span>
                          )}
                        </div>
                        {calls.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 px-3 text-xs text-muted-foreground">
                            搜索词：
                            {calls.map((call, i) => (
                              <span key={i} className="rounded-full border px-2 py-0.5 break-all">{call.query}</span>
                            ))}
                          </div>
                        )}
                        <ResultList
                          results={results}
                          selectedIds={selectedIds}
                          onToggle={toggleSelected}
                          highlightId={highlightId}
                          selectable={confirmed && !searching}
                        />
                      </section>
                    )}
                  </>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </AuthGuard>
  )
}
