import { Global, Module } from "@nestjs/common";
import { type Env, loadEnv } from "./env.schema";

export const APP_ENV = Symbol("APP_ENV");
export type AppEnv = Env;

@Global()
@Module({ providers: [{ provide: APP_ENV, useFactory: () => loadEnv() }], exports: [APP_ENV] })
export class ConfigModule {}
