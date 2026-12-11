# Kikau’s Retrosaria — site + loja

Site em português, em HTML, CSS e JavaScript, inspirado no universo de linhas, rendas e botões do perfil **@kikaus.retrosaria**. Para além das páginas de apresentação, inclui uma **loja digital completa** com carrinho, contas de cliente e um **painel privado para a dona da loja** (produtos, encomendas, gastos e lucros).

## Abrir

1. Extraia o ZIP.
2. Abra `index.html` num navegador (duplo clique). Tudo funciona offline.
3. Para publicar, envie todos os ficheiros e a pasta `assets/` para um alojamento estático (Netlify, Vercel, GitHub Pages, cPanel…). Mantenha a mesma estrutura de pastas.

## Acessos de demonstração

| Quem | Email | Palavra-passe |
| --- | --- | --- |
| **Dona da loja** (painel) | `kikau@kikaus.pt` | `kikaus2026` |
| Cliente (exemplo) | `ana.marques@exemplo.pt` | `cliente123` |

- Painel: **`admin.html`** (também há um botão "Entrar com estes dados").
- Conta de cliente: **`conta.html`**.
- A palavra-passe da dona pode ser alterada em **Painel → Definições → Segurança**.

## Páginas

| Ficheiro | Conteúdo |
| --- | --- |
| `index.html` | Início, com uma montra de artigos em destaque |
| `colecoes.html` | Visão geral das coleções |
| `linhas-e-fios.html` | Coleção: linhas e fios |
| `fitas-e-rendas.html` | Coleção: fitas e rendas |
| `botoes-com-historia.html` | Coleção: botões |
| `pequenos-essenciais.html` | Coleção: pequenos essenciais |
| `loja.html` | Loja: catálogo com filtros, pesquisa e ordenação |
| `produto.html` | Página de um artigo (`produto.html?id=p1`) |
| `carrinho.html` | Carrinho + checkout (entrega e pagamento simulados) |
| `encomenda.html` | Confirmação da encomenda (`encomenda.html?ref=KC-2026-0040`) |
| `conta.html` | Entrar / criar conta / as minhas encomendas |
| `admin.html` | Painel da dona da loja |
| `sobre.html` | A nossa história |
| `inspiracao.html` | Inspiração e ligações ao Instagram |
| `contactos.html` | Contactos e mensagens |
| `pesquisa.html` | Pesquisa local de coleções |
| `privacidade.html` | Privacidade |

## Modo claro e modo escuro

- O botão no cabeçalho (ícone de lua / sol) alterna entre os dois temas em qualquer página.
- No telemóvel, o botão aparece dentro do menu (última linha: "Modo escuro" / "Modo claro").
- A escolha fica guardada no navegador (`localStorage`, chave `kikaus.tema`) e é aplicada antes de a página desenhar, para não haver flash.
- O tema escuro está todo em `tema.css`, ativado por `[data-theme="dark"]` no `<html>`. Para ajustar cores, basta editar as variáveis no topo desse ficheiro.
- Se apagar a chave, o site volta ao modo claro por omissão.

## Texto não interativo

O texto do site não se seleciona nem se arrasta (comporta-se como numa aplicação):

```css
/* styles.css */
body { user-select: none; }
input, textarea, select, [contenteditable="true"] { user-select: text; }
img, svg { -webkit-user-drag: none; }
```

Os campos de formulário continuam a funcionar normalmente (escrever, selecionar e copiar dentro deles). Para voltar a permitir a seleção de texto, apague essas linhas de `styles.css`.

## O que a dona pode fazer no painel (`admin.html`)

- **Resumo** — receita, lucro bruto, gastos e lucro líquido; gráfico dos últimos 6 meses; ticket médio; artigos vendidos; alertas de stock baixo; últimas encomendas e produtos mais vendidos.
- **Produtos** — criar, editar e eliminar artigos; definir preço de venda, custo de compra (para calcular margem), stock, categoria, imagem, descrição, etiquetas; esconder ou destacar na loja.
- **Encomendas** — filtrar por estado, procurar por número/cliente/cidade, mudar o estado (nova → em preparação → enviada → concluída/cancelada), marcar pagamento e ver o detalhe com a margem estimada.
- **Gastos** — registar compras, embalagens, portes, marketing, feiras… com data, categoria e valor; ver o histórico e o total.
- **Definições** — nome da loja, email, portes e valor de portes grátis; alterar palavra-passe; **exportar/importar cópia de segurança** em JSON; repor os dados de demonstração.

### Como se calculam os números

- **Receita** = soma das encomendas não canceladas (com portes).
- **Custo dos produtos vendidos (CMV)** = custo de compra × unidades vendidas.
- **Lucro bruto** = receita − CMV.
- **Lucro líquido** = lucro bruto − gastos registados.

Os valores de exemplo são fictícios e servem para mostrar o painel a funcionar.

## Como funcionam os dados

Tudo é guardado **no próprio navegador** (`localStorage`), sem servidor, sem base de dados e sem serviços externos:

- Os dados ficam apenas no computador/telefone onde a loja é usada.
- Limpar os dados do navegador apaga a loja.
- Cada dispositivo tem o seu próprio catálogo e as suas encomendas.
- Para mover os dados, use **Definições → Descarregar cópia (.json)** e depois **Importar cópia**.

Isto é ideal para testar e mostrar. Para uma loja **verdadeira** — vários clientes a comprar ao mesmo tempo, a dona a gerir de outro computador, pagamentos reais — é necessário um servidor com base de dados (por exemplo Node/Express + SQLite, ou Supabase/Firebase) e um serviço de pagamentos (Stripe, MB Way/Easypay). O aspeto visual e as páginas podem ser reaproveitados tal como estão.

## Personalizar

- **Cores, tipografia, espaçamentos:** `styles.css` (base do site), `pages.css` (páginas), `loja.css` (loja e painel), `tema.css` (modo escuro).
- **Produtos, encomendas e gastos iniciais:** `store.js` (objeto `SEED_PRODUCTS`, `SEED_EXPENSES`, função `buildSeedOrders`).
- **Lógica da loja:** `store.js` (dados, carrinho, contas, estatísticas), `loja.js` (catálogo, produto, carrinho, conta), `painel.js` (painel da dona).
- **Tema claro/escuro:** `tema.css` + o bloco de alternância no fim de `script.js`.
- **Imagens:** pasta `assets/`. Para trocar a foto de um produto, em **Painel → Produtos → Editar** escreva o caminho da imagem (ex.: `assets/minha-foto.webp`) ou substitua o ficheiro.
- **Textos das páginas:** diretamente nos ficheiros `.html`.

O cabeçalho e o rodapé estão repetidos em cada página para que todas funcionem isoladamente. Se alterar o menu, atualize as páginas todas.

## Notas

- Loja de demonstração: preços, stock, encomendas e pagamentos são fictícios; nenhum valor é cobrado.
- As fotografias são ilustrativas.
- O formulário de contactos não envia emails: prepara o texto para copiar e enviar por Instagram.
