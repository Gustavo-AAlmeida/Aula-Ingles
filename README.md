# Lyglush

O [roteiro da aula 01](ROTEIRO.md) organiza 60 minutos em 30 telas de conteúdo, um treino e uma prova com revisão.

## Como usar

1. Gu entra com senha e escolhe **Abrir aula** na Aula 01. O botão **Abrir ao vivo** publica a apresentação na área da Ly. Uma aula permanece disponível por até 24 horas ou até o Gu clicar em **Confirmar aula encerrada**. Voltar ao menu mantém a sala aberta. Entre novamente com a senha para retomá-la.
2. Ly entra sem senha e escolhe a sala ao vivo ou uma aula concluída no histórico. Na aula ao vivo, Gu troca os slides. Na revisão, Ly navega por conta própria. Quem tiver o endereço do site poderá entrar pelo perfil da Ly, inclusive para ver o histórico. Evite material privado.
3. Nas 30 telas de aula, ouça os exemplos e alterne entre áudio normal e lento. O site lê a frase inteira sem pausas artificiais entre palavras. Escolha uma voz em inglês no seletor. As opções dependem do navegador e do aparelho. Para comparar a pronúncia, grave até 15 segundos em **Treinar pronúncia**. A gravação fica na memória da aba e é descartada ao fechar o treino.
4. A tela de treino tem cinco respostas escritas. Use Enter ou **Enviar resposta** para conferir o modelo e três outras expressões. Letras maiúsculas e apóstrofos não alteram a nota. A verificação usa alternativas cadastradas. Confiram juntos se uma forma válida não cadastrada receber aviso de revisão.
5. A prova é uma lista com cinco lacunas e cinco frases para ordenar. Clique nos blocos da frase para devolvê-los. Antes de enviar, a Ly pode conferir o que escreveu. Cada questão vale um ponto. Depois do envio, **Ver resultados** exibe as correções. **OK** fecha a janela. A tentativa fica na sessão do navegador de cada participante. Na sala ao vivo, o Gu vê o cursor, os rascunhos do chat, o treino e as respostas da prova enquanto a Ly trabalha. O guia da Aula 01 fica disponível para a Ly no histórico quando o Gu confirmar o encerramento após a atividade.
6. Gu deve aguardar a Ly terminar a prova e a revisão antes de concluir a aula. A conclusão guarda os slides para novas tentativas. Não arquiva notas pessoais, conversas ou áudio.

## Importar e adaptar

Clique em **Importar slides** e escolha [aula-01.json](public/aula-01.json). Esse é o formato editável da aula interativa. Você pode baixar uma cópia pelo próprio site. Altere uma cópia em um editor de texto e salve em UTF-8. O arquivo pode ter até 250 KB e 80 slides. A estrutura aceita está em [lib/content.ts](lib/content.ts). Em exercícios, cada questão tem um enunciado em `task`, respostas em `answers` (a primeira é o modelo), a explicação em `why` e três ou mais exemplos em `more`. O áudio de uma questão de escuta vem de `listen`.

Também é possível abrir um PDF sem senha com até 100 páginas e 2,9 MB. Se usar PowerPoint, exporte como PDF. Cada página vira um slide com navegação e chat. Recursos de áudio, notas e correção automática usam o formato JSON. A importação substitui a apresentação atual para toda a sala. Para voltar, escolha **Restaurar a aula inicial**.

## Publicar na Vercel

1. Envie o conteúdo desta pasta para um repositório. Não envie arquivos de segredos nem as pastas `node_modules` e `.next`.
2. Importe o repositório em [Vercel](https://vercel.com/new). Use a pasta que contém `package.json` como raiz do projeto, a configuração Next.js e Node.js 24. O comando `npm run build` já prepara o leitor de PDF.
3. Defina **GU_PASSWORD** nas variáveis de ambiente do servidor. Use uma senha exclusiva. No [Marketplace da Vercel](https://vercel.com/marketplace/upstash), selecione **Upstash for Redis**, crie ou escolha um banco e conecte ao projeto. Confira as variáveis de produção `UPSTASH_REDIS_REST_URL` e `UPSTASH_REDIS_REST_TOKEN`. O código também aceita `KV_REST_API_URL` e `KV_REST_API_TOKEN`. Use o token de leitura e escrita e mantenha ambos no servidor. Veja o [guia da integração](https://upstash.com/docs/redis/howto/vercelintegration).
4. Faça o deploy com essas variáveis. Se o projeto já foi publicado, faça um novo deploy. Sem o Redis, a apresentação individual funciona e o botão de convite explica o que falta.
5. Na URL de produção, abra **Convidar** e teste o link em uma janela anônima. Confira a troca de mensagens e a mudança de slide. O microfone precisa de HTTPS ou localhost.

O histórico persiste no Redis sem prazo automático de exclusão. Acompanhe as cotas de armazenamento e requisições do Redis e da Vercel.

## Executar no computador

Use Node.js 24 com npm. No terminal desta pasta, rode `npm ci` e depois `npm run dev`. Abra [localhost](http://localhost:3000). Sem credenciais, o servidor local usa memória temporária. Você pode testar os dois papéis em janelas separadas no mesmo computador. Um convite com endereço localhost só funciona no computador que executa o site.

O histórico local fica em `~/.lyglush` e a senha deste computador está configurada fora do projeto. Em outro computador, crie `.env.local` com GU_PASSWORD e reinicie o servidor. Não envie credenciais ao repositório. Na Vercel, conecte o banco e defina GU_PASSWORD antes de usar os perfis.

Para conferir a versão de produção, rode `npm run build` e depois `npm test` com Chrome instalado. Os testes iniciam uma instância isolada na porta 3194 com uma senha temporária. Para abrir o pacote compilado, execute `npm start`.

## Referências de ensino

O [Conselho da Europa](https://www.coe.int/en/web/common-European-framework-reference-languages/table-1-cefr-3.3-common-reference-levels-global-scale) descreve as habilidades do nível A1. O [British Council](https://learnenglish.britishcouncil.org/grammar/a1-a2-grammar/present-simple-be) apresenta a ordem das palavras e as contrações com to be. Para conferir os sons, consulte [Hello](https://dictionary.cambridge.org/pronunciation/english/hello) e [Hi](https://dictionary.cambridge.org/pronunciation/english/hi) no Cambridge Dictionary.

