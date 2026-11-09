# Política de Privacidade do Huddle

**Versão** 1.0 · **Vigência** a partir de 8 de novembro de 2026

## Resumo

- O Huddle é um app de chat, voz e compartilhamento de tela feito para um grupo de amigos. Ele é para **maiores de 18 anos**.
- Guardamos o que é preciso para o app funcionar: sua conta, seu perfil e o que você escreve e envia.
- **Não vendemos** seus dados e **não usamos** seus dados para publicidade.
- Os servidores ficam no **Brasil** (São Paulo). Alguns serviços de apoio ficam fora do país (veja a seção 6).
- O texto das mensagens fica **criptografado** no banco de dados, mas o Huddle **não tem criptografia de ponta a ponta**: quem administra o servidor tem, tecnicamente, como acessar o conteúdo.
- Você pode **baixar seus dados** e **excluir sua conta** a qualquer momento em *Configurações > Privacidade e dados*.

## 1. Quem é o responsável pelos seus dados

O Huddle é mantido por **Davi Santana** (pessoa física, Brasil), que é o **controlador** dos dados tratados pelo app (Lei nº 13.709/2018, a LGPD, Art. 5º, VI).

Contato para qualquer assunto sobre seus dados: **{{CONTATO}}**.

O Huddle é um projeto pessoal, sem fins lucrativos. Mesmo assim, ele segue a LGPD como boa prática.

## 2. Quais dados guardamos e por quê

| Dados | Para quê | Base legal (LGPD) |
|---|---|---|
| **Conta**: e-mail, @username, nome de exibição, senha (guardada só como um código irreversível, scrypt) | Criar sua conta, fazer login, recuperar acesso e confirmar o e-mail | Execução de contrato (Art. 7º, V) |
| **Perfil**: foto, banner, pronomes, "sobre mim", status, cores e temas | Mostrar seu perfil para as pessoas com quem você conversa | Execução de contrato (Art. 7º, V) |
| **Conteúdo**: mensagens, anexos, reações, enquetes, respostas em tópicos, mensagens fixadas | Entregar suas mensagens a quem pode lê-las | Execução de contrato (Art. 7º, V) |
| **Relações**: amizades, pedidos, bloqueios, notas pessoais (visíveis só para você), servidores, cargos e apelidos | Fazer o app funcionar como você configurou | Execução de contrato (Art. 7º, V) |
| **Atividade** (opcional): jogo que você está jogando e música do Spotify | Mostrar "jogando" ou "ouvindo" no seu perfil, se você ativar | Consentimento (Art. 7º, I): você liga e desliga nas configurações |
| **Feedback** (opcional): o que você escrever em "Feedback e sugestões", o tipo e a versão do app | Receber suas sugestões e relatos de problemas (só o administrador lê; guardado criptografado e apagado junto com a conta) | Consentimento (Art. 7º, I): você só envia se quiser |
| **Segurança**: datas de login e das sessões, tentativas de login, registro de pedidos de privacidade | Proteger sua conta, impedir abuso e provar o atendimento aos seus pedidos | Legítimo interesse (Art. 7º, IX) e exercício de direitos (Art. 7º, VI) |

**Voz, vídeo e tela não são gravados.** Eles vão direto entre os participantes da chamada (ou pelo nosso servidor de retransmissão, que não guarda nada).

**No seu computador** ficam: o login salvo, suas preferências e um registro de erros (`huddle.log`) que só sai do seu PC se você mesmo enviar.

## 3. Como os dados são tratados e por quanto tempo

- **Onde**: servidor da Oracle Cloud em São Paulo, Brasil.
- **Proteção**: conexão sempre criptografada (HTTPS/TLS); texto das mensagens, respostas, enquetes e dados de anexos criptografados no banco (AES-256-GCM, com a chave guardada fora do banco e dos backups); backups criptografados; senhas guardadas só como código irreversível.
- **Por quanto tempo**:
  - conta, perfil e conteúdo: enquanto sua conta existir. O que você apaga (uma mensagem, por exemplo) sai do banco na hora;
  - ao **excluir a conta**: tudo é apagado do banco na hora. Cópias de backup criptografadas somem em até **14 dias**;
  - sessões de login: vencem após **30 dias** sem uso;
  - códigos de verificação de e-mail: vencem em minutos;
  - registros técnicos do servidor: até **30 dias**;
  - registro de pedidos de privacidade: **5 anos**, sem identificar você (guardamos só um código irreversível no lugar da sua conta), para comprovar que o pedido foi atendido.

## 4. Quem pode ver seus dados

- **As pessoas com quem você conversa** veem seu perfil, suas mensagens e sua presença nos lugares onde vocês estão juntos.
- **Quem está numa chamada com você** pode ver o endereço IP da sua conexão, porque a voz vai direto entre os participantes. Para evitar isso, ligue *Ocultar meu IP nas chamadas* em *Configurações > Privacidade e dados*.
- **O administrador do servidor do Huddle** tem acesso técnico ao banco de dados. Esse acesso é usado só para manter o serviço funcionando, resolver problemas ou cumprir a lei.

## 5. Com quem compartilhamos (operadores)

| Serviço | O que recebe | Para quê | Onde |
|---|---|---|---|
| Oracle Cloud | todos os dados acima (armazenamento) | hospedar o servidor | Brasil |
| Supabase e Brevo | seu e-mail e o código de verificação | enviar o e-mail de confirmação | fora do Brasil |
| Giphy e KLIPY | o termo pesquisado (enviado pelo servidor do Huddle, sem dados seus) e o IP do seu PC ao carregar as imagens dos GIFs | buscar e mostrar GIFs | EUA |
| Apple (iTunes) | nome da música e do artista | mostrar a capa da música, se a atividade do Spotify estiver ligada | EUA |
| Steam (CDN) | o IP do seu PC | baixar as capas dos jogos | fora do Brasil |

Não vendemos nem alugamos seus dados. Só entregamos dados a autoridades quando a lei obrigar (Art. 7º, II).

## 6. Transferência internacional

Alguns dos serviços acima ficam fora do Brasil. A transferência acontece só quando é necessária para fazer o que você pediu, como enviar o e-mail de confirmação ou buscar um GIF (LGPD, Art. 33, IX).

## 7. Seus direitos (LGPD, Art. 18)

Você pode, a qualquer momento:

- **confirmar** que tratamos seus dados e **acessá-los**: *Configurações > Privacidade e dados > Baixar meus dados*;
- **corrigir** dados incompletos ou errados: direto no seu perfil e na sua conta;
- pedir **anonimização, bloqueio ou eliminação** de dados desnecessários;
- **portar** seus dados: o arquivo baixado é um JSON aberto;
- **eliminar** seus dados: *Configurações > Privacidade e dados > Excluir minha conta*;
- saber **com quem compartilhamos** (seção 5) e as **consequências de não consentir** (as funções opcionais só deixam de funcionar);
- **revogar o consentimento** das funções opcionais, desligando-as nas configurações.

Pedidos que não dá para fazer pelo app vão para o contato da seção 1 e são respondidos em até **15 dias** (Art. 19, II). Você também pode reclamar com a **Autoridade Nacional de Proteção de Dados (ANPD)**: https://www.gov.br/anpd

## 8. Crianças e adolescentes

O Huddle é só para **maiores de 18 anos**, e todo cadastro exige essa confirmação. Se percebermos que uma conta é de menor de idade, ela será excluída. Se você é responsável por um menor que usou o app, escreva para o contato da seção 1.

## 9. Segurança e incidentes

Tomamos medidas técnicas para proteger seus dados (seção 3), mas nenhum sistema é 100% seguro. Se acontecer um incidente de segurança que possa trazer risco ou dano relevante a você, avisaremos você e a ANPD em até **3 dias úteis** (Resolução CD/ANPD nº 15/2024).

## 10. Cookies

O app não usa cookies de rastreamento nem ferramentas de análise ou publicidade. O que fica guardado no seu computador (login e preferências) serve só para o app funcionar.

## 11. Mudanças nesta política

Se esta política mudar de forma importante, o app pedirá que você leia e aceite a nova versão antes de continuar.

**Histórico**

- 1.0 (8/11/2026): primeira versão.
