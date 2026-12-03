import type { PipeTransform } from "@nestjs/common";
import type { z } from "zod";
import { issuesToPaths } from "@reviewer/contracts";
import { AppError } from "../app-error";

export class ZodValidationPipe<T extends z.ZodTypeAny> implements PipeTransform {
  constructor(private readonly schema: T) {}
  transform(value: unknown): z.infer<T> {
    const parsed = this.schema.safeParse(value);
    if (!parsed.success) {
      throw new AppError(422, "VALIDATION_FAILED", "Request failed validation", issuesToPaths(parsed.error.issues));
    }
    return parsed.data;
  }
}
