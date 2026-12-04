import { ArgumentsHost, Catch, HttpStatus } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';

//Erros conhecidos do banco (Prisma/MySQL) que escapam das validações das regras de negócio — por
//exemplo, dois cadastros simultâneos com o mesmo valor único, ou um campo único que ninguém
//validou antes. Sem este filtro viram "500 Internal server error" com o texto bruto do MySQL, que
//não ajuda quem está usando o sistema. Aqui viram 409/404 com uma mensagem clara.
//
//Identifica o erro pelo "code" (P2002...) em vez de "instanceof": não depende de qual cópia do
//Prisma Client gerou o erro (o client deste serviço é gerado em src/generated/prisma).
//Qualquer outra exceção segue o tratamento padrão do Nest (BaseExceptionFilter).
@Catch()
export class PrismaExceptionFilter extends BaseExceptionFilter {
    catch(exception: any, host: ArgumentsHost) {
        const traduzido = this.traduzir(exception);

        if (!traduzido) {
            super.catch(exception, host);
            return;
        }

        //O erro original continua indo para o log do servidor — é ele que diz a coluna/chave exata.
        console.warn(`[banco] ${exception.code}: ${exception.message}`);

        const resposta = host.switchToHttp().getResponse();
        resposta.status(traduzido.status).json({
            statusCode: traduzido.status,
            message: traduzido.mensagem,
            error: traduzido.status === HttpStatus.NOT_FOUND ? 'Not Found' : 'Conflict',
        });
    }

    private traduzir(exception: any): { status: number; mensagem: string } | null {
        switch (exception?.code) {
            case 'P2002': {
                //"Duplicate entry '123' for key 'numero'" — o valor repetido vem na mensagem do MySQL.
                const valor = /Duplicate entry '(.+?)' for key/.exec(String(exception.message))?.[1];
                return {
                    status: HttpStatus.CONFLICT,
                    mensagem: valor
                        ? `O valor "${valor}" já está cadastrado em outro registro. Revise os dados informados.`
                        : 'Já existe um registro com um dos valores informados. Revise os dados e tente novamente.',
                };
            }
            case 'P2003':
                return {
                    status: HttpStatus.CONFLICT,
                    mensagem: 'Este registro está vinculado a outros e a operação não pôde ser concluída.',
                };
            case 'P2025':
                return { status: HttpStatus.NOT_FOUND, mensagem: 'Registro não encontrado.' };
            default:
                return null;
        }
    }
}
