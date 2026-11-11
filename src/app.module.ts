import { Module } from '@nestjs/common';
import { HealthModule } from './health/health.module';

import { ConfigModule } from './config/config.module';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './common/auth/auth.module';

import { LocatarioModule } from './locatario/locatario.module';
import { PessoafisicaModule } from './pessoafisica/pessoafisica.module';
import { PessoajuridicaModule } from './pessoajuridica/pessoajuridica.module';
import { ContaBancariaModule } from './conta-bancaria/conta-bancaria.module';

@Module({
  imports: [
    ConfigModule,
    PrismaModule,
    AuthModule,
    LocatarioModule,
    PessoafisicaModule,
    PessoajuridicaModule,
    ContaBancariaModule,
    HealthModule
  ],
})
export class AppModule {}