import { Global, Inject, Module, type OnApplicationShutdown } from "@nestjs/common";
import { PrismaService, prismaProvider } from "./prisma.service";

@Global()
@Module({ providers: [prismaProvider], exports: [PrismaService] })
export class DatabaseModule implements OnApplicationShutdown {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}
  async onApplicationShutdown() {
    await this.prisma.$disconnect();
  }
}
