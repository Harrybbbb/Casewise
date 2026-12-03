import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import type { NextFunction, Request, Response } from "express";
import helmet from "helmet";
import { AllExceptionsFilter } from "./common/filters/all-exceptions.filter";

export function configureApp(app: INestApplication) {
  app.use(helmet());
  app.use((req: Request & { id?: string }, res: Response, next: NextFunction) => {
    const incoming = req.header("x-request-id");
    req.id = incoming && /^[\w-]{8,64}$/.test(incoming) ? incoming : `req_${randomUUID().slice(0, 12)}`;
    res.setHeader("x-request-id", req.id);
    next();
  });
  app.setGlobalPrefix("v1");
  app.useGlobalFilters(new AllExceptionsFilter());
  app.enableShutdownHooks();
}
