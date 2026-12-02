"use client"

import { memo, useEffect, useMemo, useRef, useState } from "react"
import ReactMarkdown, { type Components } from "react-markdown"
import remarkGfm from "remark-gfm"
import remarkBreaks from "remark-breaks"
import { AlertCircle, ChevronDown, ChevronUp, Loader2, Sparkles } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { CopyButton } from "@/components/common/CopyButton"
import type { AiSearchResult, AiSelectedSummary } from "@/features/search/api"

const CITE_PREFIX = "#cite-"
const REMARK_PLUGINS = [remarkGfm, remarkBreaks]

// 代码块（含流式输出中尚未闭合的）与行内代码
const CODE_SEGMENT_RE = /(^|\n)( {0,3})(```|~~~)[\s\S]*?(?:\n {0,3}\3[^\n]*(?=\n|$)|$)|`[^`\n]+`/g

/** 将 [1]、[1, 2] 形式的引用转换为可点击链接，已是 Markdown 链接的 [x](...) 与代码中的内容不处理 */
function linkCitations(text: string) {
  const link = (s: string) => s.replace(/\[(\d+(?:\s*[,，、]\s*\d+)*)\](?![(:])/g, (_, ids: string) =>
    ids.split(/[,，、]/).map(id => `[${id.trim()}](${CITE_PREFIX}${id.trim()})`).join(""),
  )
  let out = ""
  let last = 0
  for (const m of text.matchAll(CODE_SEGMENT_RE)) {
    out += link(text.slice(last, m.index)) + m[0]
    last = m.index + m[0].length
  }
  return out + link(text.slice(last))
}

function hastText(node: unknown): string {
  if (!node || typeof node !== "object") return ""
  const n = node as { type?: string, value?: string, children?: unknown[] }
  if (n.type === "text") return n.value ?? ""
  return n.children?.map(hastText).join("") ?? ""
}

const CodeBlock: Components["pre"] = ({ node, children }) => {
  const code = node?.children[0]
  const className = code && "properties" in code ? code.properties.className : undefined
  const lang = Array.isArray(className)
    ? className.map(String).find(c => c.startsWith("language-"))?.slice("language-".length)
    : undefined
  const text = hastText(code).replace(/\n$/, "")

  return (
    <div className="my-3 overflow-hidden rounded-lg border bg-muted/50">
      <div className="flex h-8 items-center justify-between border-b bg-muted/60 pl-3 pr-2 text-xs text-muted-foreground">
        <span className="font-mono">{lang || "code"}</span>
        <CopyButton
          text={text}
          title="复制代码"
          className="rounded p-1 opacity-70 hover:bg-background hover:opacity-100 [&_svg]:size-3.5"
        />
      </div>
      <pre className="overflow-x-auto p-3 font-mono text-[13px] leading-6 [&_code]:bg-transparent [&_code]:p-0">
        {children}
      </pre>
    </div>
  )
}

interface SummaryMarkdownProps {
  content: string
  results: AiSearchResult[]
  onCite: (id: number) => void
}

const SummaryMarkdown = memo(function SummaryMarkdown({ content, results, onCite }: SummaryMarkdownProps) {
  const linkedContent = useMemo(() => linkCitations(content), [content])
  const components = useMemo<Components>(() => ({
    a({ href, children }) {
      if (href?.startsWith(CITE_PREFIX)) {
        const id = Number(href.slice(CITE_PREFIX.length))
        const result = results.find(r => r.id === id)
        return (
          <button
            type="button"
            onClick={() => onCite(id)}
            title={result ? `${result.title}\n${result.url}` : undefined}
            className="mx-0.5 inline-flex h-4 min-w-4 -translate-y-0.5 items-center justify-center rounded-full bg-muted px-1 align-middle text-[10px] font-medium text-muted-foreground hover:bg-primary hover:text-primary-foreground"
          >
            {children}
          </button>
        )
      }
      return <a href={href} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">{children}</a>
    },
    pre: CodeBlock,
    table({ children }) {
      return (
        <div className="my-3 overflow-x-auto rounded-lg border">
          <table className="w-full border-collapse text-xs">{children}</table>
        </div>
      )
    },
  }), [results, onCite])

  return (
    <div className="max-w-none text-sm leading-7 [&_p]:my-1.5 [&_ul]:my-1.5 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-1.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_h1]:mt-4 [&_h1]:mb-1 [&_h1]:text-base [&_h1]:font-semibold [&_h2]:mt-4 [&_h2]:mb-1 [&_h2]:text-[15px] [&_h2]:font-semibold [&_h3]:mt-4 [&_h3]:mb-1 [&_h3]:font-semibold [&_h4]:mt-3 [&_h4]:font-semibold [&>*:first-child]:mt-0 [&_strong]:font-semibold [&_:not(pre)>code]:rounded [&_:not(pre)>code]:bg-muted [&_:not(pre)>code]:px-1.5 [&_:not(pre)>code]:py-0.5 [&_:not(pre)>code]:font-mono [&_:not(pre)>code]:text-[0.85em] [&_blockquote]:my-2 [&_blockquote]:border-l-2 [&_blockquote]:pl-3 [&_blockquote]:text-muted-foreground [&_th]:border-b [&_th]:bg-muted/60 [&_th]:px-3 [&_th]:py-1.5 [&_th]:text-left [&_th]:font-medium [&_td]:border-t [&_td]:px-3 [&_td]:py-1.5 [&_hr]:my-3">
      <ReactMarkdown remarkPlugins={REMARK_PLUGINS} components={components}>
        {linkedContent}
      </ReactMarkdown>
    </div>
  )
})

const COLLAPSED_HEIGHT = 240

/** 内容高度超过 COLLAPSED_HEIGHT 时默认折叠，避免长总结把搜索结果挤出视野 */
function Collapsible({ children }: { children: React.ReactNode }) {
  const contentRef = useRef<HTMLDivElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const [overflowing, setOverflowing] = useState(false)
  const [expanded, setExpanded] = useState(false)

  useEffect(() => {
    const el = contentRef.current
    if (!el) return
    const observer = new ResizeObserver(() => setOverflowing(el.scrollHeight > COLLAPSED_HEIGHT + 24))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const collapse = () => {
    setExpanded(false)
    // 收起后让总结顶部回到视野内，避免停留在下方空白处
    const container = containerRef.current
    if (container && container.getBoundingClientRect().top < 0) {
      container.scrollIntoView({ block: "start", behavior: "smooth" })
    }
  }

  const collapsed = overflowing && !expanded

  return (
    <div ref={containerRef} className="scroll-mt-24">
      <div
        className={cn("relative", collapsed && "overflow-hidden")}
        style={collapsed ? { maxHeight: COLLAPSED_HEIGHT } : undefined}
      >
        <div ref={contentRef}>{children}</div>
        {collapsed && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-linear-to-t from-background to-transparent" />
        )}
      </div>
      {overflowing && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="mt-1 h-7 px-2 text-xs text-muted-foreground"
          onClick={() => expanded ? collapse() : setExpanded(true)}
          aria-expanded={expanded}
        >
          {expanded ? <><ChevronUp />收起</> : <><ChevronDown />展开全部</>}
        </Button>
      )}
    </div>
  )
}

function Progress({ text }: { text: string }) {
  return (
    <div role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
      <Loader2 className="size-4 animate-spin" />
      {text}
    </div>
  )
}

function ErrorText({ text }: { text: string }) {
  return (
    <div role="alert" className="flex items-start gap-2 rounded-md bg-destructive/10 p-3 text-sm text-destructive">
      <AlertCircle className="mt-0.5 size-4 shrink-0" />
      {text}
    </div>
  )
}

export type SummaryTab = "default" | "selected"

interface SummaryPanelProps {
  tab: SummaryTab
  onTabChange: (tab: SummaryTab) => void
  results: AiSearchResult[]
  onCite: (id: number) => void

  summary: string
  searching: boolean
  /** 搜索已确认完成（收到 result 事件或从历史加载） */
  confirmed: boolean
  progress: string

  selectedSummary: AiSelectedSummary | null
  selectedDraft: string
  selectedStreaming: boolean
  selectedProgress: string
  selectedError: string
  selectedCount: number
  onSummarizeSelected: () => void
  canSummarize: boolean
}

export function SummaryPanel({
  tab,
  onTabChange,
  results,
  onCite,
  summary,
  searching,
  confirmed,
  progress,
  selectedSummary,
  selectedDraft,
  selectedStreaming,
  selectedProgress,
  selectedError,
  selectedCount,
  onSummarizeSelected,
  canSummarize,
}: SummaryPanelProps) {
  const selectedContent = selectedStreaming ? selectedDraft : selectedSummary?.summary ?? ""
  const copyText = tab === "default" ? summary : selectedContent

  return (
    <section className="rounded-2xl border bg-linear-to-b from-muted/60 to-background p-4 sm:p-5 shadow-xs">
      <Tabs value={tab} onValueChange={(v) => onTabChange(v as SummaryTab)} className="gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-1.5 font-semibold">
            <Sparkles className="size-4" />
            AI 总结
          </span>
          <TabsList className="h-8">
            <TabsTrigger value="default" className="text-xs">综合总结</TabsTrigger>
            <TabsTrigger value="selected" className="text-xs">
              所选结果总结
              {selectedStreaming && <Loader2 className="size-3 animate-spin" />}
            </TabsTrigger>
          </TabsList>
          <div className="ml-auto">
            {copyText && !(tab === "default" ? searching : selectedStreaming) && <CopyButton text={copyText} className="text-muted-foreground hover:text-foreground" />}
          </div>
        </div>

        <TabsContent value="default" className="space-y-2">
          {summary && <Collapsible><SummaryMarkdown content={summary} results={results} onCite={onCite} /></Collapsible>}
          {searching && <Progress text={progress || "正在搜索…"} />}
          {!searching && !summary && confirmed && (
            <p className="text-sm text-muted-foreground">
              {results.length ? "本次搜索未生成自动总结，可勾选下方结果生成总结。" : "没有找到相关结果，换个问题试试。"}
            </p>
          )}
        </TabsContent>

        <TabsContent value="selected" className="space-y-2">
          {selectedContent && <Collapsible><SummaryMarkdown content={selectedContent} results={results} onCite={onCite} /></Collapsible>}
          {selectedStreaming && <Progress text={selectedProgress || "正在总结…"} />}
          {selectedError && <ErrorText text={`总结失败：${selectedError}`} />}
          {!selectedStreaming && selectedSummary && (
            <div className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
              基于结果
              {selectedSummary.result_ids.map(id => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onCite(id)}
                  className="rounded-full bg-muted px-1.5 hover:bg-primary hover:text-primary-foreground"
                >
                  {id}
                </button>
              ))}
              {selectedSummary.truncated_ids.length > 0 && (
                <span>· 结果 {selectedSummary.truncated_ids.join("、")} 的正文过长，已截取部分内容</span>
              )}
            </div>
          )}
          {!selectedStreaming && !selectedContent && (
            <p className="text-sm text-muted-foreground">勾选下方搜索结果，AI 将读取所选网页并单独生成总结。</p>
          )}
          {!selectedStreaming && (
            <Button size="sm" variant="outline" onClick={onSummarizeSelected} disabled={!canSummarize}>
              <Sparkles />
              {selectedCount ? `总结所选 ${selectedCount} 条结果` : "请先勾选结果"}
            </Button>
          )}
        </TabsContent>
      </Tabs>
    </section>
  )
}
