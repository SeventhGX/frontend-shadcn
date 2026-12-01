"use client"

import { Checkbox } from "@/components/ui/checkbox"
import { cn } from "@/lib/utils"
import type { AiSearchResult } from "@/features/search/api"

export const resultElementId = (id: number) => `ai-search-result-${id}`

function displayUrl(url: string) {
  try {
    const { hostname, pathname } = new URL(url)
    const path = pathname === "/" ? "" : decodeURIComponent(pathname).split("/").filter(Boolean).join(" › ")
    return { hostname, path }
  } catch {
    return { hostname: url, path: "" }
  }
}

interface ResultListProps {
  results: AiSearchResult[]
  selectedIds: number[]
  onToggle: (id: number, checked: boolean) => void
  highlightId: number | null
  selectable: boolean
}

export function ResultList({ results, selectedIds, onToggle, highlightId, selectable }: ResultListProps) {
  return (
    <ol className="space-y-1">
      {results.map(result => {
        const { hostname, path } = displayUrl(result.url)
        const checked = selectedIds.includes(result.id)
        const description = result.snippet || result.summary
        return (
          <li
            key={result.id}
            id={resultElementId(result.id)}
            className={cn(
              "group flex scroll-mt-24 gap-3 rounded-xl px-3 py-3 transition-colors",
              checked ? "bg-muted/60" : "hover:bg-muted/30",
              highlightId === result.id && "ring-2 ring-primary/40",
            )}
          >
            <div className="flex flex-col items-center gap-2 pt-0.5">
              <span className="flex size-5 items-center justify-center rounded-full bg-muted text-[10px] font-medium text-muted-foreground">
                {result.id}
              </span>
              <Checkbox
                checked={checked}
                disabled={!selectable}
                onCheckedChange={(value) => onToggle(result.id, value === true)}
                aria-label={`选择结果 ${result.id}`}
                title={selectable ? "勾选后可生成所选结果总结" : "搜索完成后可勾选"}
              />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <a
                href={result.url}
                target="_blank"
                rel="noopener noreferrer"
                className="block truncate text-xs text-muted-foreground"
                title={result.url}
              >
                <span className="text-foreground/80">{hostname}</span>
                {path && <span> › {path}</span>}
              </a>
              <a
                href={result.url}
                target="_blank"
                rel="noopener noreferrer"
                className="block text-lg leading-snug font-medium text-blue-700 hover:underline dark:text-blue-400"
              >
                {result.title || result.url}
              </a>
              {description && (
                <p className="line-clamp-3 text-sm leading-6 text-muted-foreground">{description}</p>
              )}
            </div>
          </li>
        )
      })}
    </ol>
  )
}
