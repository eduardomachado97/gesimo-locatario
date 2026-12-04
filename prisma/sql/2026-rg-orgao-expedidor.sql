-- Órgão expedidor e UF do RG do locatário (pessoa física). Opcionais: registros antigos ficam NULL.
-- Para bancos já existentes (o "prisma db push" faz o mesmo sozinho).
ALTER TABLE `pessoafisica`
  ADD COLUMN `orgao_expedidor` VARCHAR(20) NULL,
  ADD COLUMN `estado_expedidor` VARCHAR(2) NULL;
