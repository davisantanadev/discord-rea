# Transferências internacionais (LGPD Arts. 33-36, Res. CD/ANPD nº 19/2024)

O servidor principal fica no Brasil (Oracle Cloud, São Paulo, `sa-saopaulo-1`). Saem do Brasil só:

| Destino | Dados | Quando | Hipótese do Art. 33 |
|---|---|---|---|
| Supabase (função `email-otp`) e Brevo (UE) | e-mail e código de verificação | ao verificar ou trocar o e-mail, e no "Esqueci minha senha" | IX: necessária para executar o contrato (Art. 7º, V) |
| Giphy e KLIPY (EUA) | termo pesquisado (pelo servidor) e IP do PC ao carregar as imagens | quando o titular busca ou vê GIFs | IX |
| Apple iTunes (EUA) | música e artista | só com a atividade do Spotify ligada | IX (o titular ligou a função) |
| Steam CDN | IP | ao mostrar capas de jogos | IX |

O STUN público do Google deixou de ser usado quando há relé próprio configurado (1.2.27): o IP das chamadas fica no Brasil.

Pendente: confirmar a região do projeto Supabase e, se o volume crescer, firmar as cláusulas-padrão da Res. 19/2024 com os operadores (`vendors.md`).
