import type { ReviewEvent } from "@reviewer/contracts";

/** Where the runtime writes its events. The API implements this with Prisma (write-ahead). */
export interface EventSink {
  emit(event: ReviewEvent, actor: string): Promise<void>;
}

export interface RecordedEvent {
  seq: number;
  type: ReviewEvent["type"];
  actor: string;
  payload: ReviewEvent;
}

/** In-memory sink for tests and local runs. Assigns a contiguous seq from 1. */
export class InMemoryEventSink implements EventSink {
  readonly events: RecordedEvent[] = [];
  async emit(event: ReviewEvent, actor: string): Promise<void> {
    this.events.push({ seq: this.events.length + 1, type: event.type, actor, payload: event });
  }
  types(): string[] {
    return this.events.map((e) => e.type);
  }
  ofType<T extends ReviewEvent["type"]>(type: T): Extract<ReviewEvent, { type: T }>[] {
    return this.events.filter((e) => e.type === type).map((e) => e.payload as Extract<ReviewEvent, { type: T }>);
  }
}
