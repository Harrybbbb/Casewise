import type { SimulatedFault } from "@reviewer/contracts";

export class SimulatedFaultError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SimulatedFaultError";
  }
}

/**
 * Dev-only fault injection, honoured only when ALLOW_FAULT_INJECTION=true (the API refuses to
 * start with it on in production). Wraps a single agent attempt.
 */
export function faultWrapper(fault: SimulatedFault) {
  return async (attempt: number, run: () => Promise<unknown>, signal: AbortSignal): Promise<unknown> => {
    switch (fault) {
      case "timeout":
        // never resolves; the per-attempt timeout aborts it
        return new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason), { once: true }));
      case "throw":
        throw new SimulatedFaultError("simulated exception");
      case "invalid_output":
        return { simulated: "this is not the agent's output schema" };
      case "flaky_once":
        if (attempt === 1) throw new SimulatedFaultError("simulated transient failure");
        return run();
    }
  };
}
