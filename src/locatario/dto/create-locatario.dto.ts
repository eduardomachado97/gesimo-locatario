import {
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
  MaxLength,
} from 'class-validator';

export enum TipoPessoa {
  FISICA = 'FISICA',
  JURIDICA = 'JURIDICA',
}

export class CreateLocatarioDto {
  @IsEmail()
  email: string;

  @IsString()
  @IsNotEmpty()
  endereco: string;

  @IsOptional()
  @IsString()
  telefone?: string;

  @IsEnum(TipoPessoa)
  tipo: TipoPessoa;

  // ===========================
  // Pessoa Física
  // ===========================

  @IsOptional()
  @IsString()
  nome?: string;

  @IsOptional()
  @IsString()
  cpf?: string;

  @IsOptional()
  @IsString()
  rg?: string;

  // Órgão expedidor do RG (ex.: SSP) e UF dele — opcionais, como o RG.
  @IsOptional()
  @IsString()
  @MaxLength(20)
  orgaoExpedidor?: string;

  @IsOptional()
  @IsString()
  @Length(2, 2)
  estadoExpedidor?: string;

  @IsOptional()
  @IsString()
  estadoCivil?: string;

  @IsOptional()
  @IsString()
  profissaoRamo?: string;

  // ===========================
  // Pessoa Jurídica
  // ===========================

  @IsOptional()
  @IsString()
  razaoSocial?: string;

  @IsOptional()
  @IsString()
  cnpj?: string;

  @IsOptional()
  @IsString()
  inscricaoEstadual?: string;
}