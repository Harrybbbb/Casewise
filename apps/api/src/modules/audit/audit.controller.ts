import { Controller, Get, Inject, Query } from "@nestjs/common";
import { AuditService } from "./audit.service";

@Controller("audit")
export class AuditController {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  @Get()
  list(@Query("type") type?: string, @Query("actor") actor?: string, @Query("cursor") cursor?: string) {
    return this.audit.list({ type, actor, cursor });
  }
}
