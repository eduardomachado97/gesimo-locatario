import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';

import {
  CreateLocatarioDto,
  TipoPessoa,
} from './dto/create-locatario.dto';

import { UpdateLocatarioDto } from './dto/update-locatario.dto';
import { QueryLocatarioDto } from './dto/query-locatario.dto';

import { CpfPipe } from '../common/pipes/cpf.pipe';
import { CnpjPipe } from '../common/pipes/cnpj.pipe';

@Injectable()
export class LocatarioService {
  constructor(private readonly prisma: PrismaService) {}

  //----------------------------------------
  // BUSCA
  //----------------------------------------

  // Cada palavra digitada vira uma condição "E"; dentro dela, basta casar com um dos campos.
  // A comparação de texto ignora maiúsculas/minúsculas e acentos conforme a collation do MySQL.
  // CPF/CNPJ são gravados só com dígitos, então termos como "123.456" também são testados só com dígitos.
  montarFiltrosDeBusca(busca?: string) {
    const palavras = (busca ?? '').trim().split(/\s+/).filter(Boolean).slice(0, 5);

    // O Prisma não escapa os curingas do LIKE: sem isso, "%" ou "_" casariam com qualquer registro
    const escaparLike = (texto: string) => texto.replace(/[\\%_]/g, '\\$&');

    return palavras.map((palavra) => {
      const digitos = palavra.replace(/\D/g, '');
      const pareceDocumento = digitos.length > 0 && /^[\d.\-/]+$/.test(palavra);
      const termo = escaparLike(palavra);
      const termoDocumento = pareceDocumento ? digitos : termo;

      return {
        OR: [
          { email: { contains: termo } },
          { telefone: { contains: termo } },
          { pessoaFisica: { is: { nome: { contains: termo } } } },
          { pessoaFisica: { is: { cpf: { contains: termoDocumento } } } },
          { pessoaJuridica: { is: { razaoSocial: { contains: termo } } } },
          { pessoaJuridica: { is: { cnpj: { contains: termoDocumento } } } },
        ],
      };
    });
  }

  //----------------------------------------
  // LISTAR
  //----------------------------------------

  async findAll(query: QueryLocatarioDto) {
    const page = Number(query.page) || 1;
    const limit = Number(query.limit) || 10;
    const skip = (page - 1) * limit;

    const where = {
      // Sem "status" informado na query, esconde os inativados (exclusão lógica) por padrão —
      // "status=INATIVO" explícito é usado pela tela de reativação do ADMIN.
      status: (query.status ?? 'ATIVO') as any,
      email: query.email
        ? {
            contains: query.email,
          }
        : undefined,
      AND: this.montarFiltrosDeBusca(query.busca),
    };

    const [data, total] = await Promise.all([
      this.prisma.locatario.findMany({
        skip,
        take: limit,
        where,
        include: {
          pessoaFisica: true,
          pessoaJuridica: true,
        },
        orderBy: {
          id: 'desc',
        },
      }),

      this.prisma.locatario.count({
        where,
      }),
    ]);

    return {
      data,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  //----------------------------------------
  // BUSCAR POR ID
  //----------------------------------------

  async findOne(id: bigint) {
    const locatario = await this.prisma.locatario.findUnique({
      where: {
        id,
      },
      include: {
        pessoaFisica: true,
        pessoaJuridica: true,
      },
    });

    if (!locatario) {
      throw new NotFoundException('Locatário não encontrado');
    }

    return locatario;
  }

  //----------------------------------------
  // CRIAR
  //----------------------------------------

  async create(data: CreateLocatarioDto) {
    const cpfPipe = new CpfPipe();
    const cnpjPipe = new CnpjPipe();

    if (data.tipo === TipoPessoa.FISICA) {
      if (!data.nome || !data.cpf) {
        throw new BadRequestException(
          'Pessoa Física requer nome e CPF',
        );
      }

      data.cpf = cpfPipe.transform(data.cpf);
    }

    if (data.tipo === TipoPessoa.JURIDICA) {
      if (!data.razaoSocial || !data.cnpj) {
        throw new BadRequestException(
          'Pessoa Jurídica requer Razão Social e CNPJ',
        );
      }

      data.cnpj = cnpjPipe.transform(data.cnpj);
    }

    return this.prisma.$transaction(async (tx) => {
      /**
       * TEMPORÁRIO
       *
       * Amanhã, quando o professor colocar
       * AUTO_INCREMENT no banco,
       * este bloco será removido.
       */
      const ultimo = await tx.locatario.findFirst({
        orderBy: {
          id: 'desc',
        },
      });

      const novoId = ultimo
        ? BigInt(ultimo.id) + BigInt(1)
        : BigInt(1);

      const locatario = await tx.locatario.create({
        data: {
          id: novoId,
          email: data.email,
          endereco: data.endereco,
          telefone: data.telefone,
        },
      });

      if (data.tipo === TipoPessoa.FISICA) {
        await tx.pessoaFisica.create({
          data: {
            locatarioId: locatario.id,
            nome: data.nome!,
            cpf: data.cpf!,
            rg: data.rg,
            orgaoExpedidor: data.orgaoExpedidor,
            estadoExpedidor: data.estadoExpedidor,
            estadoCivil: data.estadoCivil,
            profissaoRamo: data.profissaoRamo,
          },
        });
      } else {
        await tx.pessoaJuridica.create({
          data: {
            locatarioId: locatario.id,
            razaoSocial: data.razaoSocial!,
            cnpj: data.cnpj!,
            inscricaoEstadual: data.inscricaoEstadual,
          },
        });
      }

      return tx.locatario.findUnique({
        where: {
          id: locatario.id,
        },
        include: {
          pessoaFisica: true,
          pessoaJuridica: true,
        },
      });
    });
  }

  //----------------------------------------
  // ATUALIZAR
  //----------------------------------------

  async update(
    id: bigint,
    data: UpdateLocatarioDto,
  ) {
    await this.findOne(id);

    // O front envia o formulário inteiro, mas só e-mail/endereço/telefone/status são colunas de
    // "locatario": os dados de pessoa física/jurídica vivem em tabelas próprias e são separados aqui.
    // CPF, CNPJ e "tipo" ficam de fora de propósito: identificam a pessoa (único + validação) e não
    // são alterados pela edição.
    const {
      tipo: _tipo,
      cpf: _cpf,
      cnpj: _cnpj,
      nome,
      rg,
      orgaoExpedidor,
      estadoExpedidor,
      estadoCivil,
      profissaoRamo,
      razaoSocial,
      inscricaoEstadual,
      ...dadosDoLocatario
    } = data;

    return this.prisma.$transaction(async (tx) => {
      await tx.locatario.update({ where: { id }, data: dadosDoLocatario });

      // updateMany: se o locatário não é daquele tipo, simplesmente não casa nenhuma linha.
      await tx.pessoaFisica.updateMany({
        where: { locatarioId: id },
        data: { nome, rg, orgaoExpedidor, estadoExpedidor, estadoCivil, profissaoRamo },
      });
      await tx.pessoaJuridica.updateMany({
        where: { locatarioId: id },
        data: { razaoSocial, inscricaoEstadual },
      });

      return tx.locatario.findUnique({
        where: { id },
        include: { pessoaFisica: true, pessoaJuridica: true },
      });
    });
  }

  //----------------------------------------
  // SOFT DELETE (DESATIVAR)
  //----------------------------------------

  async softDelete(id: bigint) {
    await this.findOne(id); // Garante que existe ou joga 404

    return this.prisma.locatario.update({
      where: {
        id,
      },
      data: {
        status: 'INATIVO',
      },
    });
  }

  //----------------------------------------
  // REATIVAR
  //----------------------------------------

  async reativar(id: bigint) {
    await this.findOne(id); // Garante que existe ou joga 404

    return this.prisma.locatario.update({
      where: {
        id,
      },
      data: {
        status: 'ATIVO',
      },
    });
  }

  //----------------------------------------
  // REMOVER (HARD DELETE)
  //----------------------------------------

  async remove(id: bigint) {
    await this.findOne(id);

    return this.prisma.locatario.delete({
      where: {
        id,
      },
    });
  }
}