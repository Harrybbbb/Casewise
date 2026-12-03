import { Body, Controller, Get, Inject, Param, ParseUUIDPipe, Post, Query, UploadedFile, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { OnboardingCase } from "@reviewer/contracts";
import { AppError } from "../../common/app-error";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { CasesService } from "./cases.service";

const MAX_UPLOAD_BYTES = 256 * 1024;

@Controller("cases")
export class CasesController {
  constructor(@Inject(CasesService) private readonly cases: CasesService) {}

  @Get()
  list(@Query("q") q?: string, @Query("type") type?: string, @Query("status") status?: string) {
    return this.cases.list({ q, type, status });
  }

  @Get("samples")
  samples() {
    return this.cases.samples();
  }

  @Post("samples/:reference")
  loadSample(@Param("reference") reference: string) {
    return this.cases.loadSample(reference);
  }

  @Post()
  create(@Body(new ZodValidationPipe(OnboardingCase)) body: OnboardingCase) {
    return this.cases.create(body, "form");
  }

  @Post("import")
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } }))
  import(@UploadedFile() file?: { buffer: Buffer; mimetype: string; originalname: string }) {
    if (!file) throw new AppError(422, "VALIDATION_FAILED", "Attach a JSON file in the 'file' field.");
    if (!/json/.test(file.mimetype) && !file.originalname.endsWith(".json")) {
      throw new AppError(422, "VALIDATION_FAILED", "Only .json files are accepted.");
    }
    return this.cases.import(file.buffer);
  }

  @Get(":caseId")
  get(@Param("caseId", ParseUUIDPipe) caseId: string) {
    return this.cases.get(caseId);
  }
}
