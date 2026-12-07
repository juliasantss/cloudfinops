/**
 * Mensagens de validação em português.
 *
 * O Zod traz mensagens em inglês por padrão ("Number must be greater
 * than 0"). Como elas chegam ao usuário final dentro de `details`, numa
 * API cujo restante está em português, a inconsistência apareceria na
 * tela. Em vez de repetir uma mensagem manual em cada campo de cada
 * esquema, este mapa traduz na origem: os validadores só escrevem
 * mensagem própria quando têm algo específico a dizer.
 *
 * Importado uma vez em `app.ts`, antes de qualquer rota.
 */
import { z, type ZodErrorMap } from 'zod';

const TIPOS: Record<string, string> = {
  string: 'texto',
  number: 'número',
  boolean: 'booleano',
  date: 'data',
  array: 'lista',
  object: 'objeto',
  integer: 'número inteiro',
  undefined: 'nada',
  null: 'nulo',
  nan: 'número inválido',
};

const nomeDoTipo = (t: unknown) => TIPOS[String(t)] ?? String(t);

const mapa: ZodErrorMap = (problema, contexto) => {
  switch (problema.code) {
    case z.ZodIssueCode.invalid_type:
      if (problema.received === 'undefined') return { message: 'Campo obrigatório.' };
      // `z.coerce.number()` transforma ausência e texto não-numérico em
      // NaN, então os dois casos chegam aqui como 'nan'. "Esperado
      // número, recebido número inválido" não ajudaria ninguém.
      if (problema.received === 'nan') return { message: 'Informe um número válido.' };
      return {
        message: `Esperado ${nomeDoTipo(problema.expected)}, recebido ${nomeDoTipo(problema.received)}.`,
      };

    case z.ZodIssueCode.invalid_enum_value:
      return {
        message: `Valor inválido. Use um destes: ${problema.options.join(', ')}.`,
      };

    case z.ZodIssueCode.too_small: {
      const min = problema.minimum;
      if (problema.type === 'string') {
        return min === 1
          ? { message: 'Não pode ficar em branco.' }
          : { message: `Use ao menos ${min} caracteres.` };
      }
      if (problema.type === 'array') return { message: `Informe ao menos ${min} item(ns).` };
      return problema.inclusive
        ? { message: `Use um valor maior ou igual a ${min}.` }
        : { message: `Use um valor maior que ${min}.` };
    }

    case z.ZodIssueCode.too_big: {
      const max = problema.maximum;
      if (problema.type === 'string') return { message: `Use no máximo ${max} caracteres.` };
      if (problema.type === 'array') return { message: `Informe no máximo ${max} item(ns).` };
      return problema.inclusive
        ? { message: `Use um valor menor ou igual a ${max}.` }
        : { message: `Use um valor menor que ${max}.` };
    }

    case z.ZodIssueCode.invalid_string: {
      if (problema.validation === 'email') return { message: 'Informe um e-mail válido.' };
      if (problema.validation === 'uuid') return { message: 'Identificador inválido.' };
      if (problema.validation === 'url') return { message: 'Informe uma URL válida.' };
      return { message: 'Formato inválido.' };
    }

    case z.ZodIssueCode.invalid_date:
      return { message: 'Data inválida.' };

    case z.ZodIssueCode.unrecognized_keys:
      return { message: `Campo(s) não reconhecido(s): ${problema.keys.join(', ')}.` };

    default:
      // Sem tradução prevista: devolve o texto padrão do Zod em vez de
      // uma mensagem genérica, que daria menos informação que o original.
      return { message: contexto.defaultError };
  }
};

z.setErrorMap(mapa);
