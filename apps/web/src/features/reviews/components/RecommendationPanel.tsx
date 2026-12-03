import { AGENT_META, type AgentId, type ReviewDetail } from "@reviewer/contracts";
import { InlineAlert } from "@/components/feedback/InlineAlert";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { TONE_CLASSES, VERDICT } from "../presentation";
import type { TraceView } from "../trace";
import { ConfidenceMeter } from "./ConfidenceMeter";
import { findingAnchor } from "./FindingList";

export function RecommendationPanel({ review, trace }: { review: ReviewDetail; trace: TraceView }) {
  const rec = review.recommendation;
  const failed = (Object.keys(trace.steps) as AgentId[]).filter((id) => trace.steps[id].status === "FAILED" && id !== "recommendation");
  const degraded = trace.steps.recommendation.degraded;

  return (
    <section aria-labelledby="rec-title" className="flex flex-col gap-4">
      <h2 id="rec-title" className="text-base font-semibold">Recommendation (AI)</h2>
      {failed.map((id) => (
        <InlineAlert key={id}>
          {AGENT_META[id].name} did not complete. The recommendation was made without it and can&apos;t be automated.
        </InlineAlert>
      ))}
      {degraded && (
        <InlineAlert>The model&apos;s output failed validation. This is a templated explanation built from the findings; it can&apos;t be automated.</InlineAlert>
      )}
      {!rec ? (
        review.status === "FAILED" ? (
          <InlineAlert tone="reject">No recommendation: {review.failureReason ?? "the review failed"}.</InlineAlert>
        ) : (
          <div className="flex flex-col gap-2" aria-label="Waiting for the recommendation">
            <Skeleton className="h-8 w-56" />
            <Skeleton className="h-3 w-40" />
            <Skeleton className="h-16 w-full" />
          </div>
        )
      ) : (
        <>
          <div>
            <p key={rec.verdict} className={cn("flex animate-verdict-in items-center gap-2 text-2xl font-semibold tracking-[-0.01em]", TONE_CLASSES[VERDICT[rec.verdict].tone].text)}>
              {(() => {
                const Icon = VERDICT[rec.verdict].icon!;
                return <Icon className="size-6" strokeWidth={1.75} aria-hidden />;
              })()}
              {VERDICT[rec.verdict].label}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Recommended by the recommendation agent · rule floor {rec.ruleFloor.toLowerCase()}
            </p>
          </div>
          <ConfidenceMeter value={rec.confidence} />
          <p className="animate-fade-in text-sm leading-6 [animation-delay:120ms]">{rec.summary}</p>
          <div>
            <h3 className="mb-1.5 text-sm font-semibold">Basis</h3>
            <ol className="stagger flex list-decimal flex-col gap-1.5 pl-5 text-[13px]">
              {rec.reasons.map((r, i) => (
                <li key={i} style={{ ["--i" as string]: i + 3 }}>
                  {r.text}{" "}
                  {r.findingIds.map((id) => (
                    <a key={id} href={`#${findingAnchor(id)}`} className="ml-0.5 rounded-sm bg-info-subtle px-1 font-mono text-xs text-info transition-colors hover:bg-info-border/60">
                      {trace.findingLabel[id] ?? id}
                    </a>
                  ))}
                </li>
              ))}
            </ol>
          </div>
        </>
      )}
    </section>
  );
}
