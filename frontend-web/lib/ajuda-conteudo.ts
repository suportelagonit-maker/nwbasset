/**
 * Conteúdo da Central de Ajuda do NWB Asset.
 *
 * Cada tópico é um procedimento: para que serve, a tela (captura em
 * /public/ajuda, feita com dados inventados), o passo a passo — onde clicar,
 * o que fazer e por quê — e dicas. Os nomes de menus, botões, etapas e campos
 * são os mesmos da tela; quando uma tela mudar, este arquivo precisa
 * acompanhar. `open` leva a pessoa direto para a tela do procedimento.
 */

export type AjudaPasso = {
  onde: string;
  acao: string;
  porque?: string;
  /** Tela do celular deste passo (550 x 1100). */
  imagem?: string;
};

export type AjudaTopico = {
  id: string;
  titulo: string;
  objetivo: string;
  imagem?: string;
  imagemLegenda?: string;
  open?: { href: string; label: string };
  pdf?: { href: string; label: string };
  requer?: string;
  passos: AjudaPasso[];
  dicas?: string[];
  palavras?: string[];
};

export type AjudaSecao = {
  id: string;
  titulo: string;
  descricao: string;
  icone: string;
  topicos: AjudaTopico[];
};

/** Procedimentos mais recentes, em destaque no alto da página. */
export const AJUDA_NOVIDADES = ['depreciacao-automatica', 'responsaveis', 'termo-celular', 'termo-entrega', 'termo-devolucao', 'bens-ficha', 'rascunho', 'bens-valor', 'transferencias'];

export const AJUDA_SECOES: AjudaSecao[] = [
  {
    id: 'primeiros-passos',
    titulo: 'Primeiros passos',
    descricao: 'Entrar no sistema, escolher a empresa e entender o painel.',
    icone: 'home',
    topicos: [
      {
        id: 'bem-ou-inventario',
        titulo: 'Bem patrimonial ou inventário: qual é a diferença?',
        objetivo: 'Bem é o cadastro de cada coisa que a instituição tem. Inventário é a conferência do que já está cadastrado.',
        passos: [
          { onde: 'Chegou coisa nova › Bens', acao: 'Comprou ou recebeu em doação? Cadastre em Bens › Novo bem, com produto, valor, local, responsável, foto e documento, e cole a etiqueta. Faz-se uma vez para cada bem.' },
          { onde: 'Quer conferir o que já temos › Inventário', acao: 'Abra um inventário, vá de sala em sala e leia as etiquetas com o celular. Faz-se de tempos em tempos, com todos os bens juntos.', porque: 'O sistema mostra o que foi encontrado, o que sumiu e o que está fora do lugar.' },
          { onde: 'Exemplo: um laptop novo', acao: 'Registre a etiqueta, cadastre o laptop em Bens e cole a etiqueta nele. Meses depois, no inventário, leia essa etiqueta para confirmar que ele continua na sala.' },
        ],
        dicas: [
          'Não abra um inventário para cadastrar um item: a etiqueta vai aparecer como "não identificada", porque o bem ainda não existe.',
          'Abra o inventário depois de cadastrar os bens. A lista é montada na hora em que ele é criado.',
        ],
        palavras: ['diferença', 'bem', 'inventário', 'cadastrar', 'conferir', 'inventariar', 'não identificado', 'produto novo'],
      },
      {
        id: 'entrar',
        titulo: 'Como entrar no sistema',
        objetivo: 'Acessar o NWB Asset com a sua conta NWB ID — o acesso é único, pelo crachá da equipe; não há senha própria do sistema.',
        imagem: '/ajuda/login.jpg',
        open: { href: '/login', label: 'Abrir a tela de login' },
        passos: [
          { onde: 'Tela de login › Entrar com NWB ID', acao: 'Clique em Entrar com NWB ID e use a sua conta NWB ID (o mesmo e-mail e senha dos outros sistemas da NWB). Quem pode abrir o NWB Asset é definido no portal NWB System, em Gestão de Acessos.', porque: 'Uma conta só para todos os sistemas: sair do NWB Asset também encerra a sessão no NWB ID.' },
          { onde: 'Primeiro acesso', acao: 'Não é preciso cadastro prévio: ao entrar pela primeira vez, a sua conta é criada com o nome e o e-mail do NWB ID. Se o administrador ainda não definiu o seu perfil, você entra só para consultar.', porque: 'A identidade vem do NWB ID; o que você pode fazer é definido pelo administrador do NWB Asset.' },
          { onde: 'Perfil e permissões', acao: 'Depois de entrar, o que você pode fazer é definido pelo seu perfil no NWB Asset (Super admin, Admin da empresa, Gestor patrimonial, Auditor ou Operador de inventário), cadastrado em Administração › Usuários.', porque: 'O NWB ID diz quem você é, o portal NWB System diz se você pode abrir o NWB Asset, e o próprio sistema diz o que você pode fazer aqui dentro.' },
          { onde: 'Pelo portal NWB System', acao: 'Quem já está no portal pode tocar no cartão NWB Asset: o sistema abre direto, sem pedir a senha de novo.' },
          { onde: 'Após entrar', acao: 'Se o seu usuário tiver acesso a mais de uma empresa, escolha a empresa na tela seguinte. Caso contrário, o Painel de Controle abre direto.', porque: 'Tudo o que você vê e cadastra é da empresa ativa. O nome dela aparece no começo do Painel de Controle.' },
        ],
        dicas: [
          'Esqueceu a senha? Use "Esqueceu a senha?" na tela do NWB ID — a senha é a mesma dos outros sistemas da NWB.',
          'Viu "Seu acesso ao NWB Asset ainda não foi liberado"? Peça a um administrador do NWB Asset para liberar você no portal NWB System.',
          'Para sair, clique no seu avatar (círculo com a inicial do nome) no canto superior direito e escolha Sair.',
        ],
        palavras: ['login', 'senha', 'acesso', 'entrar', 'sair', 'logout', 'nwb id', 'nwbid', 'keycloak', 'acessos', 'crachá'],
      },
      {
        id: 'termo-lgpd',
        titulo: 'Termo de Responsabilidade e LGPD (primeiro acesso)',
        objetivo: 'Entender o aceite obrigatório do Termo de Responsabilidade de Uso da Ferramenta e Proteção de Dados, e onde consultá-lo depois.',
        imagem: '/ajuda/termo.jpg',
        open: { href: '/perfil', label: 'Abrir meu Perfil' },
        passos: [
          { onde: 'Primeiro acesso', acao: 'Logo após o login, o sistema mostra o Termo. Role o documento até o fim, marque "Li e aceito o Termo" e clique em Aceitar e entrar no sistema.', porque: 'Sem o aceite o sistema não pode ser usado: qualquer tela volta para o termo.' },
          { onde: 'Registro do aceite', acao: 'O aceite fica gravado com o seu nome, e-mail, data, hora, endereço IP e a versão do texto aceito. Se você não concordar, use "Não aceito · sair".' },
          { onde: 'Avatar › Meu perfil › Termo de Responsabilidade e LGPD', acao: 'No seu perfil o termo fica disponível com o carimbo do aceite (nome, data e hora). Clique em Abrir termo para ler no visualizador e em Imprimir / salvar PDF se precisar de uma cópia.' },
          { onde: 'Nova versão', acao: 'Quando o termo for atualizado, o sistema pede um novo aceite no próximo acesso; os aceites anteriores continuam guardados.' },
        ],
        palavras: ['termo', 'lgpd', 'aceite', 'responsabilidade', 'privacidade', 'dados pessoais', 'carimbo'],
      },
      {
        id: 'menu',
        titulo: 'Como usar o menu',
        objetivo: 'Achar qualquer tela pelo menu da esquerda, que recolhe e abre sozinho.',
        imagem: '/ajuda/menu.jpg',
        imagemLegenda: 'Menu aberto, com o grupo Ativos à mostra.',
        passos: [
          { onde: 'Menu recolhido', acao: 'À esquerda ficam só os ícones, um para cada grupo: Corporativo, Ativos, Inventário, Depreciações, Movimentações, Relatórios e Administração.' },
          { onde: 'Abrir', acao: 'Passe o mouse sobre os ícones. O menu abre com os nomes, por cima da página.', porque: 'Assim a tela fica livre para as listas e os formulários.' },
          { onde: 'Escolher a tela', acao: 'Clique no grupo para ver as telas dele e depois na tela que você quer. Ao abrir um grupo, o outro fecha.' },
          { onde: 'Recolher', acao: 'Tire o mouse do menu ou escolha uma tela: ele recolhe sozinho.' },
          { onde: 'Buscar sistema ou tela', acao: 'No alto da página, digite o nome da tela para ir direto. O atalho é Ctrl + K.' },
        ],
        palavras: ['menu', 'sidebar', 'lateral', 'ícones', 'recolher', 'expandir', 'buscar tela', 'navegação'],
      },
      {
        id: 'trocar-empresa',
        titulo: 'Como trocar a empresa ativa',
        objetivo: 'Alternar entre as empresas às quais você tem acesso, ou abrir o Painel geral (visão consolidada, para Super admin).',
        requer: 'Acesso a mais de uma empresa ou perfil Super admin.',
        passos: [
          { onde: 'Computador › Empresa, no alto da página', acao: 'Abra a lista e escolha a empresa. A mesma tela recarrega só com os dados dela.', porque: 'Bens, inventários, relatórios e usuários são sempre da empresa escolhida.' },
          { onde: 'Celular › Empresa, no começo de cada tela', acao: 'Toque na lista e escolha a empresa.' },
          { onde: 'Antes de cadastrar', acao: 'Confira o nome da empresa, que também aparece no alto do formulário.', porque: 'O cadastro vai para a empresa escolhida e não muda de empresa depois.' },
          { onde: 'Todas (painel geral)', acao: 'Mostra os indicadores somados de todas as empresas às quais você tem acesso.' },
        ],
        dicas: ['Super admin pode escolher Painel geral para ver indicadores consolidados de todas as empresas.'],
        palavras: ['empresa ativa', 'multiempresa', 'painel geral', 'trocar'],
      },
      {
        id: 'painel',
        titulo: 'Entendendo o Painel de Controle',
        objetivo: 'Ler os indicadores da empresa ativa e chegar rápido aos módulos.',
        imagem: '/ajuda/painel.jpg',
        open: { href: '/dashboard/patrimonio', label: 'Abrir o Painel de Controle' },
        passos: [
          { onde: 'Indicadores (cartões do topo)', acao: 'Veja Bens patrimoniais, Valor patrimonial (com a parte recebida em doação), Bens depreciados, Sem plaqueta, Inventários abertos e Divergências. Cada cartão é clicável e leva ao módulo correspondente.', porque: 'A cor do texto abaixo do número indica o estado: verde em dia, âmbar atenção, vermelho pendência.' },
          { onde: 'Evolução do patrimônio', acao: 'Acompanhe o valor acumulado mês a mês, calculado pela data de aquisição dos bens.' },
          { onde: 'Saúde do patrimônio', acao: 'Três barras resumem Identificação (bens com plaqueta), Depreciação em dia (bens apurados até o mês anterior) e Conciliação (divergências em aberto ou, com inventário em andamento, quanto dele já foi encontrado).' },
          { onde: 'Bens por local / por departamento', acao: 'Gráficos de onde o patrimônio está alocado.' },
          { onde: 'Atalhos', acao: 'Use os cartões de atalho para ir direto a Bens, Plaquetas, Inventários, Transferências, Depreciações e Relatório BI.' },
        ],
        palavras: ['dashboard', 'indicadores', 'kpi', 'gráfico', 'início'],
      },
      {
        id: 'personalizar-painel',
        titulo: 'Como personalizar o painel',
        objetivo: 'Escolher quais seções aparecem no Painel de Controle. A escolha fica salva no seu navegador.',
        imagem: '/ajuda/painel-personalizar.jpg',
        open: { href: '/dashboard/patrimonio', label: 'Abrir o Painel de Controle' },
        passos: [
          { onde: 'Painel de Controle › botão Personalizar', acao: 'Clique em Personalizar, no canto superior direito do painel.' },
          { onde: 'Lista Seções do painel', acao: 'Marque ou desmarque Indicadores, Evolução do patrimônio, Saúde do patrimônio, Distribuição, Estrutura organizacional, Atalhos e Exportações.', porque: 'A mudança é imediata e vale só para o seu navegador — outros usuários não são afetados.' },
          { onde: 'Restaurar padrão', acao: 'Para voltar à configuração original, clique em Restaurar padrão no rodapé da lista.' },
        ],
        palavras: ['personalizar', 'seções', 'ocultar', 'exibir'],
      },
      {
        id: 'celular',
        titulo: 'Usando no celular',
        objetivo: 'Usar a barra de baixo, a câmera e instalar o NWB Asset como aplicativo.',
        imagem: '/ajuda/celular.jpg',
        imagemLegenda: 'Tela inicial, todas as telas em Mais e as opções da conta.',
        passos: [
          { onde: 'Barra de baixo', acao: 'Toque em Início, Bens ou Inventário para as telas do dia a dia. O botão do centro, Ler, abre a câmera para ler uma etiqueta.' },
          { onde: 'Mais', acao: 'Mostra todas as telas do sistema e, no fim, trocar de empresa, perfil, ajuda e sair.' },
          { onde: 'Mais › Instalar o aplicativo', acao: 'No Android, confirme a instalação. No iPhone, abra pelo Safari e use Compartilhar › Adicionar à Tela de Início.', porque: 'Instalado, abre em tela cheia, com ícone próprio, e pode enviar avisos.' },
          { onde: 'Sem internet', acao: 'Consultar e cadastrar precisam de rede. A contagem do inventário continua: as leituras ficam no aparelho e sobem quando a internet voltar.', porque: 'Abra a contagem uma vez com internet, em cada celular, antes de ir para um local sem sinal.' },
        ],
        palavras: ['mobile', 'celular', 'pwa', 'app', 'instalar', 'barra inferior', 'offline', 'sem conexão'],
      },
      {
        id: 'rascunho',
        titulo: 'Fechei sem salvar ou caiu a internet: como continuar',
        objetivo: 'O que você digita é guardado sozinho no aparelho. É só continuar de onde parou.',
        imagem: '/ajuda/rascunho.jpg',
        imagemLegenda: 'O aviso no formulário, o rascunho na lista e o formulário de volta.',
        passos: [
          { onde: 'Enquanto preenche', acao: 'O formulário mostra "Rascunho guardado" e a hora. Não há botão para tocar.' },
          { onde: 'Fechou, travou ou caiu a internet', acao: 'Abra a mesma tela de novo. O rascunho aparece acima da lista: toque em Continuar.', porque: 'No cadastro de bem, as fotos e os documentos também voltam.' },
          { onde: 'Não quer mais', acao: 'Toque em Descartar na lista, ou em Começar do zero dentro do formulário.' },
          { onde: 'Sem internet', acao: 'Continue preenchendo. Quando a conexão voltar, toque em Salvar.', porque: 'O sistema guarda, mas não envia sozinho.' },
        ],
        dicas: ['O rascunho fica só naquele aparelho, por 30 dias, e cada pessoa vê apenas os seus.', 'Senha, logo da empresa e planilha de etiquetas não são guardados.'],
        palavras: ['rascunho', 'auto save', 'autosave', 'salvar automático', 'perdi', 'fechei', 'sem internet', 'continuar', 'recuperar'],
      },
      {
        id: 'avisos-acesso',
        titulo: 'Como receber avisos de acesso no celular',
        objetivo: 'Ser avisado no aparelho quando sua conta for usada em um lugar novo — e, se você administra o sistema, quando alguém entra ou é criado aqui.',
        open: { href: '/perfil', label: 'Abrir o meu perfil' },
        passos: [
          { onde: 'Perfil › Avisos de acesso', acao: 'Toque em Ligar avisos neste aparelho e, quando o navegador perguntar, escolha Permitir.', porque: 'A permissão é por aparelho e por navegador: ligar no celular não liga no computador, e vice-versa.' },
          { onde: 'O que você quer receber', acao: 'Marque ou desmarque os assuntos. "Entrada na sua conta" é sobre você; os marcados como Administradores só aparecem para quem administra o sistema.' },
          { onde: 'Enviar aviso de teste', acao: 'Use o botão para confirmar que o aviso chega neste aparelho.', porque: 'Testar na hora evita descobrir semanas depois que a permissão estava bloqueada.' },
          { onde: 'Desligar', acao: 'Toque em Desligar neste aparelho. Os outros aparelhos continuam recebendo.' },
        ],
        dicas: [
          'Você só é avisado quando o acesso vem de um aparelho ou navegador que ainda não tinha entrado na sua conta — entrar todo dia do mesmo celular não gera aviso.',
          'No iPhone os avisos só funcionam com o NWB Asset instalado na tela de início (Compartilhar › Adicionar à Tela de Início).',
          'Recebeu um aviso de entrada que não foi você? Avise o administrador do sistema: o acesso é pelo NWB ID, e é lá que a conta é bloqueada.',
          'Se a tela disser que os avisos não foram habilitados no servidor, fale com o administrador — faltam as chaves de envio.',
        ],
        palavras: ['aviso', 'avisos', 'notificação', 'notificacao', 'push', 'alerta', 'acesso', 'login', 'entrada', 'segurança'],
      },
    ],
  },
  {
    id: 'corporativo',
    titulo: 'Corporativo',
    descricao: 'A estrutura organizacional: empresa, filiais, unidades, departamentos e locais.',
    icone: 'building',
    topicos: [
      {
        id: 'estrutura',
        titulo: 'Como funciona a estrutura organizacional',
        objetivo: 'Entender a hierarquia que todo bem precisa ter: Empresa › Filial › Unidade administrativa › Departamento › Local.',
        imagem: '/ajuda/locais.jpg',
        imagemLegenda: 'A lista de locais mostra o departamento, a filial e a unidade de cada sala.',
        passos: [
          { onde: 'Ordem de cadastro', acao: 'Cadastre nesta ordem: Filiais, depois Unidades Administrativas, depois Departamentos e por fim Locais.', porque: 'Cada nível depende do anterior: um Local pertence a um Departamento, que pertence a uma Unidade, que pertence a uma Filial.' },
          { onde: 'No cadastro do bem', acao: 'A etapa Estrutura do bem pede exatamente essa cadeia (Filial, Unidade administrativa, Departamento, Local) e só libera o próximo campo quando o anterior é escolhido.' },
        ],
        dicas: ['Uma empresa pequena pode ter uma única Filial (matriz), uma Unidade e um Departamento — mas eles precisam existir para o bem ser cadastrado.'],
        palavras: ['hierarquia', 'organização', 'matriz'],
      },
      {
        id: 'empresas',
        titulo: 'Como cadastrar uma empresa',
        objetivo: 'Criar uma nova empresa no ambiente multiempresa, com CNPJ, contato e logo.',
        imagem: '/ajuda/empresas.jpg',
        open: { href: '/dashboard/modulos/empresas', label: 'Abrir Empresas' },
        requer: 'Perfil Super admin.',
        passos: [
          { onde: 'Menu Corporativo › Empresas', acao: 'Clique em Nova empresa.' },
          { onde: 'Formulário', acao: 'Digite o CNPJ e clique em Consultar para preencher nome e endereço. Confira e envie o Logo.', porque: 'O logo sai impresso nas etiquetas e nos relatórios.' },
          { onde: 'Cadastrar empresa', acao: 'Clique em Cadastrar empresa. A filial matriz é criada junto. Para cadastrar bens nela, troque a empresa ativa.' },
        ],
        palavras: ['cnpj', 'razão social', 'nome fantasia', 'logo'],
      },
      {
        id: 'filiais',
        titulo: 'Como cadastrar uma filial',
        objetivo: 'Registrar a matriz e as filiais da empresa ativa.',
        imagem: '/ajuda/filiais-nova.jpg',
        open: { href: '/dashboard/modulos/filiais', label: 'Abrir Filiais' },
        passos: [
          { onde: 'Menu Corporativo › Filiais', acao: 'Clique em Nova filial.' },
          { onde: 'Dados do cadastro', acao: 'Preencha Nome da filial, CNPJ e endereço (CEP, número, complemento, bairro, cidade, estado). O Código do cadastro é gerado automaticamente ao salvar.', porque: 'A filial matriz representa a unidade principal; as demais são unidades adicionais.' },
          { onde: 'Cadastrar filial', acao: 'Clique em Cadastrar filial. Para editar depois, use o ícone de lápis na linha da tabela.' },
        ],
        palavras: ['matriz', 'filial', 'unidade'],
      },
      {
        id: 'unidades',
        titulo: 'Como cadastrar unidades administrativas',
        objetivo: 'Criar a estrutura administrativa vinculada a cada filial.',
        imagem: '/ajuda/unidades.jpg',
        open: { href: '/dashboard/modulos/unidades-administrativas', label: 'Abrir Unidades Administrativas' },
        passos: [
          { onde: 'Menu Corporativo › Unidades Administrativas', acao: 'Clique em Nova unidade, escolha a Filial e informe o nome.' },
          { onde: 'Salvar', acao: 'Confirme. A unidade fica disponível para receber Departamentos.' },
        ],
        palavras: ['unidade administrativa'],
      },
      {
        id: 'departamentos',
        titulo: 'Como cadastrar departamentos',
        objetivo: 'Criar os departamentos de cada unidade administrativa.',
        imagem: '/ajuda/departamentos.jpg',
        open: { href: '/dashboard/modulos/departamentos', label: 'Abrir Departamentos' },
        passos: [
          { onde: 'Menu Corporativo › Departamentos', acao: 'Clique em Novo departamento, escolha Filial e Unidade administrativa e informe o nome.' },
          { onde: 'Salvar', acao: 'Confirme. O departamento aparece no gráfico Bens por departamento do painel assim que receber bens.' },
        ],
        palavras: ['departamento', 'setor'],
      },
      {
        id: 'locais',
        titulo: 'Como cadastrar locais',
        objetivo: 'Registrar os locais físicos (salas, almoxarifado, pátio) onde os bens ficam.',
        imagem: '/ajuda/locais.jpg',
        open: { href: '/dashboard/modulos/locais', label: 'Abrir Locais' },
        passos: [
          { onde: 'Menu Corporativo › Locais', acao: 'Clique em Novo local, escolha Filial, Unidade administrativa e Departamento e informe o nome do local.' },
          { onde: 'Salvar', acao: 'Confirme. O local passa a aparecer na etapa Estrutura do cadastro de bens e no relatório Bens por local.' },
        ],
        dicas: ['Seja específico no nome (ex.: "Sala de TI - 2º andar"): é o que o operador vê no inventário.'],
        palavras: ['local', 'sala', 'localização'],
      },
    ],
  },
  {
    id: 'ativos',
    titulo: 'Ativos',
    descricao: 'Cadastro de bens, catálogo de tipos e identificação por plaqueta / QR Code.',
    icone: 'cube',
    topicos: [
      {
        id: 'tipos-bens',
        titulo: 'Como cadastrar tipos de bem e tipos de produto',
        objetivo: 'Montar o catálogo usado na classificação dos bens (ex.: Informática › Notebook).',
        imagem: '/ajuda/tipos-produtos.jpg',
        open: { href: '/dashboard/modulos/tipos-bens', label: 'Abrir Tipos de Bem' },
        passos: [
          { onde: 'Menu Ativos › Tipos de Bem Patrimonial', acao: 'Clique em Novo tipo de bem e informe o Nome do tipo de bem (ex.: Equipamentos, Informática, Mobiliário, Utensílios, Veículos, Imóveis).', porque: 'O tipo define a depreciação e os campos técnicos do bem. Tipo novo já nasce com regra de 10 anos (10% ao ano), que pode ser mudada em Depreciações.' },
          { onde: 'Menu Ativos › Tipos de Produto', acao: 'Clique em Novo produto, escolha o Tipo do bem e informe o Nome do produto (ex.: Notebook, Cadeira, Projetor). Use o filtro "Tipo do bem: todos" para navegar pelo catálogo.' },
        ],
        palavras: ['catálogo', 'categoria', 'tipo', 'produto', 'subtipo'],
      },
      {
        id: 'bens-cadastrar',
        titulo: 'Como cadastrar um bem patrimonial',
        objetivo: 'Registrar um novo bem com estrutura, identificação, valores e anexos, em quatro etapas.',
        imagem: '/ajuda/bens-novo.jpg',
        imagemLegenda: 'O cadastro tem quatro etapas. A primeira diz onde o bem fica.',
        open: { href: '/dashboard/modulos/bens', label: 'Abrir Bens Patrimoniais' },
        requer: 'Filial, Unidade administrativa, Departamento e Local já cadastrados.',
        passos: [
          { onde: 'Menu Ativos › Bens Patrimoniais', acao: 'Clique em Novo bem.' },
          { onde: 'Etapa 1 · Estrutura', acao: 'Escolha Filial, Unidade administrativa, Departamento, Local e Responsável. Clique em Continuar.', porque: 'Cada campo só libera depois do anterior, para o bem sempre ter uma localização válida.' },
          { onde: 'Etapa 2 · Identificação', acao: 'Escolha o Tipo do bem: logo abaixo aparece em quantos anos ele deprecia. Depois aparecem os campos do tipo (Produto, Marca, Modelo, Número de Série / Tag Service, e campos técnicos como Processador, Placa do veículo, Material...). Escolha o Número da plaqueta e escreva a Descrição.' },
          { onde: 'Etapa 3 · Valores e status', acao: 'Diga como o bem chegou: Compra ou Doação recebida. Na doação, informe quem doou e quanto custaria comprar um igual, no mesmo estado. Preencha também a data, a moeda, o valor, o status e o estado de conservação. Valor residual e Vida útil são calculados automaticamente pela regra de depreciação do tipo.' },
          { onde: 'Etapa 4 · Anexos', acao: 'Envie fotos do bem e o documento: nota fiscal, garantia ou termo de doação, em PDF ou foto. Clique em Concluir e confirme.' },
        ],
        dicas: [
          'O que você preenche é guardado sozinho neste aparelho, com as fotos. Se fechar ou cair a internet, toque em Continuar no rascunho que aparece acima da lista. Ele fica por 30 dias e não passa para outro aparelho.',
          'O nome que aparece nas listas é o Produto. Use a Descrição para observações.',
          'O número de patrimônio é o da plaqueta escolhida. Cadastre as plaquetas antes, em Ativos › Plaquetas / QR Code.',
          'Não tem número de série? Deixe em branco. Não escreva o código do modelo no lugar.',
          'A doação recebida soma no patrimônio, mas aparece separada no painel e no Relatório BI, porque não foi um gasto.',
        ],
        palavras: ['bem', 'ativo', 'cadastro', 'doação', 'doação recebida', 'termo de doação', 'compra', 'tombo', 'nota fiscal', 'foto', 'anexo', 'marca', 'modelo'],
      },
      {
        id: 'bens-valor',
        titulo: 'Como preencher o valor, em real ou em outra moeda',
        objetivo: 'Digitar o preço no formato brasileiro e converter compras feitas fora.',
        imagem: '/ajuda/bens-valor.jpg',
        imagemLegenda: 'Compra em dólar: o valor em reais é calculado sozinho.',
        open: { href: '/dashboard/modulos/bens', label: 'Abrir Bens Patrimoniais' },
        passos: [
          { onde: 'Valor em reais', acao: 'Digite 1190,10 e o campo mostra 1.190,10. Os pontos entram sozinhos; use a vírgula para os centavos.' },
          { onde: 'Comprou em outra moeda', acao: 'Em Moeda, troque Real por dólar, euro ou outra. Informe o valor na moeda da compra e a cotação do dia.', porque: 'O patrimônio é sempre somado em reais.' },
          { onde: 'Conferir', acao: 'Veja o Valor de aquisição em reais antes de continuar.', porque: 'Digite o preço de uma unidade, não o total da nota.' },
        ],
        palavras: ['valor', 'preço', 'real', 'dólar', 'euro', 'moeda', 'cotação', 'câmbio', 'centavos'],
      },
      {
        id: 'bens-ficha',
        titulo: 'Como ver a ficha de um bem, com foto e valor de hoje',
        objetivo: 'Abrir a foto grande, os dados, com quem está e quanto o bem vale.',
        imagem: '/ajuda/ficha-bem.jpg',
        imagemLegenda: 'Tocar no nome, ver a foto e conferir a depreciação.',
        open: { href: '/dashboard/modulos/bens', label: 'Abrir Bens Patrimoniais' },
        passos: [
          { onde: 'Lista de bens', acao: 'Toque no nome ou na foto do bem.' },
          { onde: 'Foto', acao: 'Toque na foto para ver a imagem inteira. Com mais de uma, escolha nas miniaturas.' },
          { onde: 'Onde está', acao: 'Mostra local, responsável e o termo de entrega. Toque no número do termo para abri-lo.' },
          { onde: 'Depreciação', acao: 'Mostra quanto o bem vale hoje, quanto perde por mês e até quando. Ver mês a mês abre a tabela completa.', porque: 'Se aparecer "Ainda sem cálculo", a regra do tipo foi desativada ou venceu. Veja em Depreciações.' },
          { onde: 'Fechar', acao: 'Toque no X, no alto. No rodapé ficam Duplicar e Editar.' },
        ],
        palavras: ['ficha', 'foto', 'visualizar', 'detalhes', 'vale hoje', 'valor atual', 'preview'],
      },
      {
        id: 'bens-duplicar',
        titulo: 'Como duplicar um bem do mesmo modelo',
        objetivo: 'Cadastrar outras peças iguais informando só a etiqueta e o número de série de cada uma.',
        open: { href: '/dashboard/modulos/bens', label: 'Abrir Bens Patrimoniais' },
        requer: 'O primeiro bem já cadastrado e uma etiqueta livre para cada cópia.',
        passos: [
          { onde: 'Lista de bens › Duplicar', acao: 'Ache o bem que já está cadastrado e clique em Duplicar.' },
          { onde: 'Nova etiqueta', acao: 'Escolha o número ou use Ler etiqueta com a câmera.' },
          { onde: 'Novo número de série', acao: 'Digite o número do aparelho ou use Ler número de série. Confira com o que está escrito depois de S/N.', porque: 'Em peças iguais, é o número de série que diz qual é qual.' },
          { onde: 'Adicionar outra cópia', acao: 'Repita para as demais peças, até 20 de uma vez, e clique em Criar cópias.' },
        ],
        dicas: [
          'São copiados produto, marca, modelo, descrição, local, responsável, origem, doador, data, valor, fotos e documentos.',
          'Etiqueta ou número de série já usado em outro bem é recusado, e nenhuma cópia é criada.',
          'Se a peça for para outra sala, faça uma Transferência depois de duplicar.',
        ],
        palavras: ['duplicar', 'copiar', 'clonar', 'repetir', 'igual', 'mesmo modelo', 'número de série', 'serial', 'lote'],
      },
      {
        id: 'bens-consultar',
        titulo: 'Como consultar, editar ou excluir um bem',
        objetivo: 'Localizar um bem na lista e manter o cadastro atualizado.',
        imagem: '/ajuda/bens.jpg',
        open: { href: '/dashboard/modulos/bens', label: 'Abrir Bens Patrimoniais' },
        passos: [
          { onde: 'Lista de bens', acao: 'Cada linha mostra foto, nome do produto, tombo, estrutura, local/responsável, valores e status. Para achar um bem, digite em Buscar nesta lista o nome, o número ou a sala.' },
          { onde: 'Coluna Ações', acao: 'Clique no olho, no nome ou na foto para ver a ficha completa, no lápis para editar, em Duplicar para cadastrar outra peça igual e na lixeira para excluir.', porque: 'A exclusão pede confirmação; para retirar um bem do patrimônio de forma auditável, prefira registrar uma Baixa Patrimonial.' },
          { onde: 'Edição', acao: 'A edição abre o mesmo assistente em quatro etapas; as etapas no alto mostram onde você está.' },
        ],
        palavras: ['editar', 'excluir', 'ficha', 'consulta'],
      },
      {
        id: 'plaquetas',
        titulo: 'Como cadastrar e vincular plaquetas (etiquetas)',
        objetivo: 'Registrar as etiquetas já impressas pela gráfica e vincular cada código de barras ao bem correto.',
        imagem: '/ajuda/plaquetas-nova.jpg',
        open: { href: '/dashboard/modulos/plaquetas', label: 'Abrir Plaquetas / QR Code' },
        passos: [
          { onde: 'Menu Ativos › Plaquetas / QR Code', acao: 'Clique em Nova etiqueta para cadastrar uma unidade: informe o Número da plaqueta e o Código de barras impresso e clique em Cadastrar etiqueta.' },
          { onde: 'Importar planilha', acao: 'Para lotes, clique em Importar planilha e envie um arquivo .csv, .txt ou .xlsx com as colunas numero_plaqueta e codigo_barras (também aceita numero, plaqueta, codigo_barras_conteudo, barcode, codigo e observacoes).', porque: 'É o caminho para cadastrar de uma vez todas as etiquetas de uma remessa da gráfica.' },
          { onde: 'Plaquetas cadastradas › Vincular ao bem', acao: 'Na linha da etiqueta, clique em Vincular ao bem e escolha o bem. O status muda de Em estoque para Vinculada; quando a etiqueta física for colada, marque como Aplicada.' },
          { onde: 'Modelo da etiqueta', acao: 'O bloco Modelo da etiqueta patrimonial mostra como a plaqueta fica (logo, "Patrimônio", código de barras e número).' },
        ],
        dicas: ['Para imprimir várias etiquetas de uma vez, use Imprimir várias, acima da lista.', 'Ao ler o código de barras ou QR pelo celular, abre-se a consulta pública do bem — útil no inventário em campo.'],
        palavras: ['etiqueta', 'plaqueta', 'qr code', 'código de barras', 'importar', 'planilha', 'vincular'],
      },
      {
        id: 'ler-etiqueta-camera',
        titulo: 'Como ler a etiqueta com a câmera do celular',
        objetivo: 'Usar a câmera do aparelho para preencher a plaqueta e localizar o bem, sem digitar o código.',
        imagem: '/ajuda/ler-etiqueta.jpg',
        imagemLegenda: 'A câmera aberta e a ficha do bem que aparece depois da leitura.',
        open: { href: '/patrimonio/consulta?ler=1', label: 'Abrir a leitura por câmera' },
        passos: [
          { onde: 'No celular › botão Ler', acao: 'Toque em Ler, no centro da barra de baixo, e aponte para a etiqueta. A ficha do bem abre na hora.' },
          { onde: 'Cadastro de bem › etapa Identificação', acao: 'No campo Número da plaqueta, toque em Ler etiqueta com a câmera e aponte para o código de barras ou o QR Code da plaqueta. Confira o número lido e toque em Usar este código.', porque: 'A plaqueta é escolhida na lista de etiquetas disponíveis, sem risco de digitar um número errado.' },
          { onde: 'Baixas, responsabilidade e divergências', acao: 'No campo Bem patrimonial, toque em Ler etiqueta com a câmera e leia a plaqueta colada no bem; o sistema descobre a qual bem ela pertence e preenche o campo.', porque: 'Em campo é mais rápido ler a etiqueta do que procurar o tombo na lista.' },
          { onde: 'Consulta pública da etiqueta', acao: 'Na página de consulta, toque em Ler etiqueta com a câmera para abrir a ficha do bem direto pela plaqueta — não é preciso estar logado.', porque: 'Serve para conferências rápidas no corredor, com qualquer celular.' },
          { onde: 'Fotos do bem (etapa Anexos)', acao: 'No celular, o botão Tirar foto abre a câmera traseira direto; o botão Adicionar continua levando à galeria e aos arquivos.' },
        ],
        dicas: [
          'Na primeira vez o navegador pede permissão para usar a câmera: toque em Permitir. Se tiver negado antes, libere a câmera para o site nas configurações do navegador.',
          'Etiqueta desbotada ou com pouca luz? Aproxime o celular, mantenha o código dentro da moldura e segure firme por um instante — o leitor tenta de novo sozinho.',
          'Se aparecer "nenhuma opção corresponde ao código", a etiqueta lida não está na lista daquele campo (por exemplo, uma plaqueta já vinculada a outro bem).',
        ],
        palavras: ['câmera', 'camera', 'ler', 'leitura', 'código de barras', 'qr code', 'scanner', 'etiqueta', 'plaqueta', 'foto'],
      },
      {
        id: 'etiqueta-imprimir',
        titulo: 'Como visualizar e imprimir a etiqueta de um bem',
        objetivo: 'Abrir a etiqueta patrimonial de uma plaqueta vinculada, pronta para impressão.',
        imagem: '/ajuda/plaquetas.jpg',
        open: { href: '/dashboard/modulos/plaquetas', label: 'Abrir Plaquetas / QR Code' },
        passos: [
          { onde: 'Plaquetas cadastradas', acao: 'Na linha da plaqueta, clique no ícone de etiqueta/impressão. Abre a página Etiqueta patrimonial com empresa, tombo, código de barras e leitura.' },
          { onde: 'Página da etiqueta', acao: 'Use o botão de imprimir (ou Ctrl+P). A página já vem formatada para impressão, sem menus.' },
        ],
        palavras: ['imprimir', 'etiqueta', 'impressão'],
      },
    ],
  },
  {
    id: 'inventario',
    titulo: 'Inventário',
    descricao: 'Planejar a contagem, tratar divergências e conciliar o patrimônio.',
    icone: 'clipboard',
    topicos: [
      {
        id: 'inventario-contar',
        titulo: 'Como fazer a contagem do inventário em campo',
        objetivo: 'Percorrer os locais com o celular, ler as etiquetas e fechar o inventário com as divergências apontadas.',
        imagem: '/ajuda/contagem.jpg',
        imagemLegenda: 'No celular: abrir a contagem, ler as etiquetas e ver o que falta.',
        open: { href: '/dashboard/modulos/inventarios', label: 'Abrir Inventários' },
        passos: [
          { onde: 'Menu Inventário › Inventários', acao: 'Crie o inventário (nome, filial e data de início). O sistema já monta a lista do que tem de ser contado — só os bens daquela filial, sem os já baixados.' },
          { onde: 'Coluna Contagem', acao: 'Clique em Contar em campo. A tela é feita para o celular.' },
          { onde: 'Onde você está contando', acao: 'Escolha o local antes de começar a ler as etiquetas daquela sala.', porque: 'É assim que o sistema descobre o bem que está fora do lugar — o achado mais comum de um inventário.' },
          { onde: 'Ler etiqueta', acao: 'Toque e aponte a câmera. Pode ler uma etiqueta atrás da outra, sem fechar a câmera. Cada leitura responde na hora: contado, já contado, em local diferente ou não identificado.' },
          { onde: 'Digitar o número', acao: 'Etiqueta rasgada ou ilegível? Digite o número da plaqueta (ou o tombo) no campo abaixo do botão.' },
          { onde: 'Contar só alguns locais', acao: 'Antes da primeira leitura, abra essa seção e marque os locais desta rodada — é o inventário rotativo. O que ficar de fora não entra na contagem nem vira divergência.', porque: 'Em empresa com muitos bens, contar tudo de uma vez não acontece: conta-se por partes até fechar o ciclo.' },
          { onde: 'Responsável conferido', acao: 'Informe com quem o bem foi encontrado. Se for pessoa diferente da cadastrada, o sistema aponta a divergência.' },
          { onde: 'Ler por aproximação (NFC)', acao: 'Em celular Android com NFC, toque no botão e encoste o aparelho na etiqueta — não precisa enquadrar o código.', porque: 'Etiqueta NFC é lida mesmo suja ou em local sem luz. O botão só aparece onde o aparelho suporta.' },
          { onde: 'Finalizar contagem e conciliar', acao: 'Ao terminar, finalize. O sistema gera a conciliação: total no sistema, total encontrado e as divergências.', porque: 'Os bens não lidos entram como Não encontrado, e os lidos fora do lugar entram como Local diferente.' },
        ],
        dicas: [
          'Sem sinal no almoxarifado? Continue contando. As leituras ficam guardadas no aparelho e sobem sozinhas quando a rede volta — a tela mostra quantas estão aguardando.',
          'Pode fechar o navegador no meio da contagem: a fila local sobrevive e é enviada no próximo acesso.',
          'Ler a mesma etiqueta duas vezes não conta duas vezes: o sistema avisa que aquele bem já tinha sido contado.',
          'Etiqueta que não corresponde a nenhum bem também fica registrada — é o que revela o bem que existe fisicamente e não está no cadastro.',
        ],
        palavras: ['inventário', 'inventario', 'contagem', 'contar', 'campo', 'coletor', 'etiqueta', 'offline', 'sem rede', 'conciliação', 'divergência'],
      },
      {
        id: 'inventario-fluxo',
        titulo: 'Fluxo completo de um inventário',
        objetivo: 'Entender as etapas: abrir o inventário, contar em campo, registrar divergências, conciliar e auditar.',
        imagem: '/ajuda/inventarios.jpg',
        passos: [
          { onde: '1. Inventários', acao: 'Crie o inventário (nome, filial, período). Status inicial: Aberto.' },
          { onde: '2. Contagem', acao: 'Em campo, leia a plaqueta de cada bem (QR/código de barras) ou confira pela lista. O status do inventário passa a Em andamento.' },
          { onde: '3. Divergências', acao: 'Registre o que não bateu: bem Não encontrado, Sem tombo, em Local diferente ou com Responsável diferente.' },
          { onde: '4. Conciliações', acao: 'Feche a contagem registrando a conciliação: total de bens encontrados e divergências.' },
          { onde: '5. Auditorias', acao: 'Registre a auditoria (data, auditor, observações) e finalize o inventário (status Finalizado).' },
        ],
        dicas: ['O Painel de Controle e o Relatório BI mostram a cobertura (itens encontrados ÷ itens previstos) e a taxa de divergência de cada inventário.'],
        palavras: ['contagem', 'inventário', 'fluxo', 'processo'],
      },
      {
        id: 'inventario-criar',
        titulo: 'Como abrir um inventário',
        objetivo: 'Planejar uma nova contagem patrimonial.',
        imagem: '/ajuda/inventarios-novo.jpg',
        open: { href: '/dashboard/modulos/inventarios', label: 'Abrir Inventários' },
        passos: [
          { onde: 'Menu Inventário › Inventários', acao: 'Clique em Novo inventário.' },
          { onde: 'Formulário', acao: 'Informe Filial, Nome do inventário, Data de início, Data de fim (opcional) e Status (Aberto, Em andamento ou Finalizado). Salve.' },
          { onde: 'Lista', acao: 'A tabela mostra Inventário, Filial, Período e Status. Edite pelo lápis conforme a contagem avança.' },
        ],
        palavras: ['novo inventário', 'abrir', 'período'],
      },
      {
        id: 'divergencias',
        titulo: 'Como registrar e tratar divergências',
        objetivo: 'Apontar e resolver diferenças entre o sistema e a contagem física.',
        imagem: '/ajuda/divergencias.jpg',
        open: { href: '/dashboard/modulos/divergencias', label: 'Abrir Divergências' },
        passos: [
          { onde: 'Menu Inventário › Divergências', acao: 'Clique em Nova divergência.' },
          { onde: 'Formulário', acao: 'Escolha o Inventário e o Bem patrimonial, o Tipo de divergência (Não encontrado, Sem tombo, Local diferente, Responsável diferente) e descreva o que foi observado. Salve.' },
          { onde: 'Automáticas', acao: 'Ao finalizar a contagem, o sistema cria sozinho as divergências. Lançar à mão serve para o que só a pessoa viu, como uma etiqueta arrancada.' },
          { onde: 'Tratamento', acao: 'Corrija a causa no módulo correspondente (Transferências para local errado, Responsáveis para custódia errada, Baixas para bens que não existem mais) e depois clique em Marcar como tratada, dizendo o que foi feito. Ela sai das pendências do Painel de Controle e do Relatório BI.', porque: 'O Relatório BI destaca em vermelho quando a taxa de divergência passa de 10% dos itens inventariados.' },
        ],
        palavras: ['divergência', 'não encontrado', 'sem tombo'],
      },
      {
        id: 'conciliacoes',
        titulo: 'Como conciliar e auditar um inventário',
        objetivo: 'Fechar a contagem e registrar a auditoria.',
        imagem: '/ajuda/conciliacoes.jpg',
        open: { href: '/dashboard/modulos/conciliacoes', label: 'Abrir Conciliações' },
        passos: [
          { onde: 'Menu Inventário › Conciliações', acao: 'Clique em Nova conciliação, escolha o Inventário, informe a Data da conciliação e salve. O sistema calcula os totais e finaliza o inventário.' },
          { onde: 'Menu Administração › Auditorias', acao: 'Clique em Nova auditoria, escolha o Inventário, informe Data da auditoria, Auditor e Observações. Salve.' },
          { onde: 'Atalho', acao: 'O botão Finalizar contagem e conciliar, na tela da contagem, faz a conciliação e finaliza o inventário de uma vez.' },
        ],
        palavras: ['conciliação', 'auditoria', 'finalizar'],
      },
    ],
  },
  {
    id: 'movimentacoes',
    titulo: 'Movimentações',
    descricao: 'Termos de entrega, responsáveis, transferências, baixas e histórico de localização.',
    icone: 'swap',
    topicos: [
      {
        id: 'responsaveis',
        titulo: 'Como cadastrar responsáveis e atribuir bens',
        objetivo: 'Registrar as pessoas que respondem pelos bens e o histórico de responsabilidade.',
        imagem: '/ajuda/responsaveis-novo.jpg',
        open: { href: '/dashboard/modulos/responsaveis', label: 'Abrir Responsáveis' },
        passos: [
          { onde: 'Menu Movimentações › Responsáveis', acao: 'Na aba Responsáveis, clique em Novo responsável, escolha filial e departamento e digite no campo Nome: parte do nome, sobrenome, telefone, e-mail ou CPF. Escolha a pessoa na lista do NWB System, que mostra telefone e e-mail, e ela já fica cadastrada com esses dados e com o CPF, quando ele existe lá.', porque: 'O CPF sai no termo de entrega e confirma quem assinou pelo celular.' },
          { onde: 'Responsável que ficou sem CPF', acao: 'Toque em editar e, no campo CPF, em Buscar CPF no NWB System. Se a pessoa não tiver CPF lá, digite o número.', porque: 'Só quem administra o NWB Asset no portal pode buscar.' },
          { onde: 'Dentro do Novo bem', acao: 'No campo Responsável, o mesmo botão Buscar no NWB System cadastra a pessoa e já a escolhe para o bem, sem sair da tela.' },
          { onde: 'Entregar bens à pessoa', acao: 'Use Movimentações › Termos de entrega. O bem passa para o nome dela quando o termo é assinado.' },
          { onde: 'Aba Responsabilidade de bens', acao: 'Mostra quem ficou com cada bem e em que período. Os termos assinados entram aqui sozinhos.', porque: 'Use Nova responsabilidade só para registrar períodos antigos, sem termo.' },
        ],
        dicas: ['O Relatório BI alerta quando uma única pessoa responde por 60% ou mais do valor patrimonial.'],
        palavras: ['responsável', 'custódia', 'termo de responsabilidade', 'matrícula'],
      },
      {
        id: 'termo-celular',
        titulo: 'Passo a passo: assinar o termo pelo celular com QR Code',
        objetivo: 'A pessoa lê o QR Code com o celular dela, confere os bens e assina com o dedo. Não precisa de login nem de papel.',
        requer: 'O CPF de quem recebe precisa estar em Responsáveis. Sem ele, o sistema não confirma quem assinou.',
        open: { href: '/dashboard/modulos/termos-entrega', label: 'Abrir Termos de entrega' },
        pdf: { href: '/ajuda/termo-pelo-celular.pdf', label: 'Passo a passo para imprimir (PDF)' },
        passos: [
          { onde: 'Você › Movimentações › Termos de entrega', acao: 'Toque em Novo termo. No celular, o menu fica em Mais.', imagem: '/ajuda/termo-1.jpg' },
          { onde: 'Você › Novo termo', acao: 'Marque os bens e escreva o que vai junto, como fonte e capa. Quem já está com o bem entra em Quem recebe; se for outra pessoa, troque. Toque em Criar termo.', porque: 'O setor e o local de cada bem entram sozinhos. Bem em cinza já está no termo de outra pessoa.', imagem: '/ajuda/termo-2.jpg' },
          { onde: 'Você › Assinar pelo celular (QR Code)', acao: 'Com o termo criado, toque neste botão.', imagem: '/ajuda/termo-3.jpg' },
          { onde: 'A pessoa › Ler o QR Code', acao: 'Mostre a tela. A pessoa abre a câmera do celular dela, aponta para o código e toca no link que aparece.', porque: 'O link vale 24 horas. Se vencer, toque em Assinar pelo celular de novo para gerar outro.', imagem: '/ajuda/termo-4.jpg' },
          { onde: 'A pessoa › Confirmar o CPF', acao: 'Ela digita o próprio CPF e toca em Abrir o termo.', porque: 'Depois de 5 CPFs errados o link é bloqueado.', imagem: '/ajuda/termo-5.jpg' },
          { onde: 'A pessoa › Ler', acao: 'Ela confere os bens e o compromisso, rolando a tela até o fim.', imagem: '/ajuda/termo-6.jpg' },
          { onde: 'A pessoa › Assinar', acao: 'Ela assina no quadro com o dedo, marca que leu e concorda, e toca em Assinar o termo. Se errar, usa Limpar e assinar de novo.', imagem: '/ajuda/termo-7.jpg' },
          { onde: 'Pronto', acao: 'A sua tela avisa sozinha, e os bens passam para o nome da pessoa. Ela toca em Salvar ou imprimir minha via para guardar o PDF.', porque: 'O link continua abrindo a via dela por 30 dias.', imagem: '/ajuda/termo-8.jpg' },
        ],
        dicas: [
          'A pessoa está longe? Toque em Copiar link e mande para ela. Vale o mesmo prazo e pede o mesmo CPF.',
          'Ela não tem celular? Toque em Assinar neste aparelho e entregue o seu para ela assinar, ou use o papel.',
          'Não assine no lugar da pessoa: ficam guardados data, hora, endereço de internet e aparelho.',
          'Depois de assinado, o termo não muda mais. Confira números de série e acessórios antes de mostrar o QR Code.',
        ],
        palavras: ['termo', 'qr code', 'qrcode', 'celular', 'assinar', 'assinatura', 'assinatura digital', 'eletrônica', 'cpf', 'link', 'dedo', 'entrega'],
      },
      {
        id: 'termo-entrega',
        titulo: 'Como assinar o termo no papel, em 2 vias',
        objetivo: 'Imprimir o termo preenchido em folha A4, colher a assinatura e guardar a foto.',
        imagem: '/ajuda/termo-papel.jpg',
        imagemLegenda: 'Peças iguais saem numa linha só, com todos os números de patrimônio.',
        open: { href: '/dashboard/modulos/termos-entrega', label: 'Abrir Termos de entrega' },
        passos: [
          { onde: 'Movimentações › Termos de entrega › Novo termo', acao: 'Escolha quem recebe, marque os bens, escreva os acessórios e toque em Criar termo.' },
          { onde: 'Imprimir 2 vias', acao: 'Abre o termo pronto. Toque em Imprimir ou salvar PDF: sai uma folha para a instituição e outra para a pessoa.' },
          { onde: 'Assinar', acao: 'As duas vias são assinadas. Uma fica com a instituição e a outra vai com a pessoa.' },
          { onde: 'Assinou no papel: enviar foto ou PDF', acao: 'Abra o termo no sistema e envie a foto da via da instituição.', porque: 'Só depois disso os bens passam para o nome da pessoa.' },
        ],
        dicas: ['O termo saiu errado e ainda não foi assinado? Use Cancelar termo e crie outro. Os bens ficam livres na hora.'],
        palavras: ['termo', 'entrega', 'responsabilidade', 'papel', 'imprimir', 'via', 'empréstimo', 'a4'],
      },
      {
        id: 'termo-devolucao',
        titulo: 'Como registrar a devolução e liberar um bem do termo',
        objetivo: 'Dar baixa no que voltou e deixar o bem livre para outra pessoa.',
        imagem: '/ajuda/termo-devolucao.jpg',
        imagemLegenda: 'Registrar a devolução, marcar o que voltou e, à direita, os bens em cinza que ainda estão em um termo.',
        open: { href: '/dashboard/modulos/termos-entrega', label: 'Abrir Termos de entrega' },
        passos: [
          { onde: 'Abrir o termo › Registrar devolução', acao: 'Marque os bens que voltaram, escreva o estado de cada um, a data e quem recebeu. O que não voltou continua no termo.' },
          { onde: 'Passar para outra pessoa sem devolver', acao: 'Use Movimentações › Transferências e escolha Quem fica responsável. O bem sai do termo antigo; no fim, toque em Gerar termo.' },
          { onde: 'Termo ainda sem assinatura', acao: 'Use Cancelar termo e escreva o motivo.' },
        ],
        dicas: ['Cada bem fica em um termo por vez. Trocar o responsável direto no cadastro do bem é recusado enquanto ele estiver em um termo.', 'Bem baixado também sai do termo.'],
        palavras: ['devolver', 'devolução', 'liberar', 'cinza', 'bloqueado', 'cancelar termo', 'termo'],
      },
      {
        id: 'termo-texto',
        titulo: 'Como mudar o texto do termo',
        objetivo: 'Ajustar as regras que a pessoa lê e assina.',
        imagem: '/ajuda/termo-texto.jpg',
        requer: 'Perfil Super admin ou Admin da empresa.',
        open: { href: '/dashboard/modulos/termos-entrega', label: 'Abrir Termos de entrega' },
        passos: [
          { onde: 'Termos de entrega › Texto do termo', acao: 'Edite o texto e toque em Salvar texto. Onde está {empresa}, sai o nome da empresa.', porque: 'Vale para os próximos termos. Os já emitidos guardam o texto da época.' },
          { onde: 'Voltar ao texto padrão', acao: 'Recupera o texto original. Só vale depois de salvar.' },
        ],
        dicas: ['Peça ao jurídico para revisar antes de usar, principalmente a parte de responsabilidade por dano.'],
        palavras: ['texto', 'modelo', 'cláusula', 'termo', 'jurídico'],
      },
      {
        id: 'transferencias',
        titulo: 'Como transferir um bem de pessoa, setor, local ou empresa',
        objetivo: 'Passar um ou vários bens para outra pessoa, outro setor, outro local ou outra empresa, e já sair com o termo.',
        imagem: '/ajuda/transferencias-nova.jpg',
        open: { href: '/dashboard/modulos/transferencias-bens', label: 'Abrir Transferências' },
        passos: [
          { onde: 'Movimentações › Transferências › Nova transferência', acao: 'Marque os bens. Pode buscar pelo nome, tombo ou sala, ou tocar em Ler etiqueta.', porque: 'De onde o bem sai, o sistema já sabe.' },
          { onde: 'Para onde vai', acao: 'Escolha o Setor, o Local e Quem fica responsável. O que não mudar, deixe como está.', porque: 'Para trocar só a pessoa, não mexa em Setor e Local.' },
          { onde: 'Outra empresa', acao: 'Troque o campo Empresa e escolha o setor, o local e a pessoa de lá.', porque: 'Só aparece para quem tem permissão nas duas empresas.' },
          { onde: 'Data e motivo', acao: 'Preencha e toque em Transferir.' },
          { onde: 'Gerar termo', acao: 'Toque no botão que aparece no fim. O termo já abre com os bens, a pessoa, o setor e o local, e com a transferência descrita: de onde veio e para onde foi.' },
        ],
        dicas: [
          'Entre empresas, o bem leva fotos, documentos e etiqueta. Termos, inventários e depreciação dos meses anteriores ficam na empresa de origem.',
          'Entre empresas, pergunte à contabilidade se é preciso documento de doação, cessão ou venda.',
          'Foi engano? Abra a transferência na lista e toque em Desfazer. O bem volta para onde estava.',
          'Bem em termo que falta assinar não muda de pessoa nem de empresa: assine ou cancele o termo antes.',
        ],
        palavras: ['trocar responsável', 'outra empresa', 'entre empresas', 'setor', 'passar para outra pessoa', 'transferência', 'mover', 'origem', 'destino', 'realocar'],
      },
      {
        id: 'baixas',
        titulo: 'Como dar baixa em um bem',
        objetivo: 'Retirar formalmente um bem do patrimônio (venda, doação, perda, obsolescência), mantendo o registro auditável.',
        imagem: '/ajuda/baixas-nova.jpg',
        open: { href: '/dashboard/modulos/baixas-bens', label: 'Abrir Baixas Patrimoniais' },
        passos: [
          { onde: 'Menu Movimentações › Baixas Patrimoniais', acao: 'Clique em Nova baixa.' },
          { onde: 'Formulário', acao: 'Escolha Filial e Bem patrimonial, informe Data da baixa, Motivo da baixa, Valor da baixa e Observações. Salve.', porque: 'Diferente de excluir o bem, a baixa preserva o histórico e aparece nas auditorias.' },
        ],
        palavras: ['baixa', 'descarte', 'doação', 'venda', 'obsoleto'],
      },
      {
        id: 'historico',
        titulo: 'Como consultar o histórico de localização',
        objetivo: 'Ver por onde um bem passou ao longo do tempo.',
        imagem: '/ajuda/historico.jpg',
        open: { href: '/dashboard/modulos/historico-localizacao-bens', label: 'Abrir Histórico de Localização' },
        passos: [
          { onde: 'Menu Movimentações › Histórico de Localização', acao: 'A lista mostra, para cada bem, unidade, departamento, local e o período (Data de início / Data de fim) em que esteve ali.' },
          { onde: 'Novo histórico', acao: 'Use apenas para registrar movimentações antigas, anteriores ao sistema. Movimentações novas devem ser feitas por Transferências, que geram o histórico sozinhas.' },
        ],
        palavras: ['histórico', 'rastreio', 'localização'],
      },
    ],
  },
  {
    id: 'depreciacao',
    titulo: 'Depreciação',
    descricao: 'Cálculo automático, regras por tipo de bem e fechamento do mês.',
    icone: 'trend',
    topicos: [
      {
        id: 'depreciacao-automatica',
        titulo: 'Como funciona a depreciação automática',
        objetivo: 'Depreciação é o valor que o bem perde com o tempo de uso. O sistema calcula sozinho: você só escolhe o tipo do bem e informa o valor e as datas.',
        open: { href: '/dashboard/modulos/bens', label: 'Abrir Bens Patrimoniais' },
        passos: [
          { onde: 'Criar um tipo de bem (só se ainda não existir)', acao: 'Em Ativos › Tipos de Bem Patrimonial, toque em Novo tipo de bem, escreva o nome (1) e salve (2). Ele já nasce com regra de 10 anos, 10% ao ano.', porque: 'Se o nome lembrar um tipo conhecido, usa o prazo dele: "Equipamentos de informática" fica com 5 anos. Terreno não deprecia.', imagem: '/ajuda/depreciacao-auto-1.jpg' },
          { onde: 'Cadastro do bem › Etapa 2 · Identificação', acao: 'Escolha o Tipo do bem. Logo abaixo aparece em quantos anos ele deprecia e a taxa por ano (1).', porque: 'Alguns produtos têm prazo próprio: caminhão, 4 anos; automóvel, 5.', imagem: '/ajuda/depreciacao-auto-2.jpg' },
          { onde: 'Cadastro do bem › Etapa 3 · Valores e status', acao: 'Preencha o valor, a data de aquisição e o Início de uso.', porque: 'A conta começa no mês do Início de uso. Se ficar vazio, começa na data de aquisição.' },
          { onde: 'Ficha do bem › Depreciação', acao: 'Toque no nome do bem. A ficha mostra quanto ele vale hoje, quanto perde por mês e até quando (1). Ver mês a mês (2) abre a conta completa.', imagem: '/ajuda/depreciacao-auto-3.jpg' },
          { onde: 'Mudar o prazo, se a contabilidade pedir', acao: 'No menu Depreciações, ache o tipo de bem e toque em Editar. Mude a Vida útil econômica (1) e toque em Salvar regra (2).', porque: 'A mudança vale também para os bens já cadastrados. Mês fechado não muda.', imagem: '/ajuda/depreciacao-auto-4.jpg' },
        ],
        dicas: [
          'Exemplo: uma câmera de R$ 3.000,00 com 10 anos de vida útil perde R$ 25,00 por mês.',
          'O mês entra na conta sozinho quando termina. Não é preciso clicar em Apurar.',
          'Os 10 anos são um ponto de partida, igual ao de equipamentos em geral na tabela da Receita. Confirme o prazo com a contabilidade.',
          'Apareceu "Sem regra de depreciação" no cadastro? A regra daquele tipo foi desativada ou venceu. Abra Depreciações e ative ou cadastre outra.',
        ],
        palavras: ['depreciação automática', 'depreciacao automatica', 'automático', 'tipo de bem', 'audiovisual', '10 anos', 'vida útil', 'taxa', 'perde por mês', 'vale hoje', 'sem regra', 'não deprecia'],
      },
      {
        id: 'depreciacao-apurar',
        titulo: 'Como apurar e fechar a depreciação do mês',
        objetivo: 'Calcular a depreciação de todos os bens no mês e congelar o valor que foi para a contabilidade.',
        imagem: '/ajuda/depreciacoes.jpg',
        imagemLegenda: 'A apuração fica no alto da tela Depreciações.',
        open: { href: '/dashboard/modulos/depreciacoes', label: 'Abrir Depreciação' },
        passos: [
          { onde: 'Menu Depreciações › Apuração mensal', acao: 'O sistema apura sozinho todo mês. Para apurar na hora, escolha a competência (mês/ano) e a base e clique em Apurar até esta competência.', porque: 'O sistema preenche de uma vez todos os meses em aberto, do mês em que cada bem entrou em uso até o que você escolheu.' },
          { onde: 'Base', acao: 'Fiscal segue a tabela da Receita (IN RFB 1.700/2017); Societária segue a vida útil real do bem (CPC 27). As duas convivem: cada uma tem o seu número por mês.' },
          { onde: 'Fechar mês', acao: 'Depois de conferir, clique em Fechar mês.', porque: 'Mês fechado não é recalculado nunca mais — nem se alguém mudar uma taxa depois. É o que garante que o número entregue ao contador não muda sozinho.' },
          { onde: 'Reabrir', acao: 'Na lista de competências fechadas, clique em Reabrir e descreva o motivo (fica registrado).', porque: 'Corrigir um mês já fechado é um ato que precisa de justificativa e rastro.' },
          { onde: 'Carregar tabela da Receita', acao: 'No primeiro uso, clique neste botão para trazer as taxas oficiais por tipo de bem, nas duas bases.', porque: 'A empresa começa com as taxas certas em vez de uma regra única para tudo. Suas regras já ajustadas não são alteradas.' },
        ],
        dicas: [
          'Meses abertos são sempre recalculados com a regra atual. Se o contador corrigir uma taxa, basta apurar de novo: o que estava fechado não muda.',
          'As taxas da Receita são o máximo dedutível. Se a realidade do seu bem for outra, edite a regra — o sistema aceita, e é você quem comprova a adequação.',
        ],
        palavras: ['depreciação', 'depreciacao', 'apurar', 'apuração', 'fechamento', 'competência', 'mês', 'fiscal', 'societária', 'cpc 27', 'receita federal'],
      },
      {
        id: 'depreciacao-memoria',
        titulo: 'Como conferir a depreciação de um bem, mês a mês',
        objetivo: 'Ver a memória de cálculo: qual regra foi aplicada, de onde ela veio e quanto cai em cada mês até zerar.',
        imagem: '/ajuda/memoria-calculo.jpg',
        open: { href: '/dashboard/modulos/bens', label: 'Abrir Bens Patrimoniais' },
        passos: [
          { onde: 'Lista de bens › ficha do bem', acao: 'Toque no nome ou na foto do bem: a ficha mostra quanto ele vale hoje. Toque em Ver mês a mês para a memória de cálculo.' },
          { onde: 'Cabeçalho', acao: 'Confira a regra aplicada, o método, a taxa, a base depreciável (aquisição menos residual) e o mês de início.', porque: 'É aqui que se explica o número para um auditor, sem precisar abrir planilha.' },
          { onde: 'Fiscal / Societária', acao: 'Alterne entre as duas bases para comparar.' },
          { onde: 'Tabela', acao: 'Cada linha é um mês: depreciação do mês, acumulado e valor contábil que sobra.' },
        ],
        dicas: [
          'A depreciação começa no mês em que o bem entrou em uso, não na data da nota. Preencha Início de uso no cadastro quando o bem demorou a ser instalado.',
          'O campo Produto no cadastro do bem define a taxa quando ela difere da do tipo: caminhão deprecia em 4 anos; automóvel, em 5.',
          'Bem baixado para de depreciar no mês da baixa — e terreno não deprecia.',
        ],
        palavras: ['memória de cálculo', 'memoria', 'conferir', 'cronograma', 'parcela', 'auditoria', 'valor contábil', 'acumulado'],
      },
      {
        id: 'depreciacao-eventos-valor',
        titulo: 'Como registrar benfeitoria, reavaliação, impairment ou baixa parcial',
        objetivo: 'Mudar o valor de um bem ao longo da vida e deixar a depreciação recalcular sozinha a partir do mês do evento.',
        open: { href: '/dashboard/modulos/bens', label: 'Abrir Bens Patrimoniais' },
        passos: [
          { onde: 'Lista de bens › ficha do bem', acao: 'Toque no nome do bem, depois em Ver mês a mês, e role até o bloco Eventos de valor.' },
          { onde: 'Registrar evento', acao: 'Escolha o tipo: Acréscimo/benfeitoria (quanto foi acrescido), Reavaliação (o novo valor contábil), Impairment (quanto reduzir) ou Baixa parcial (quanto do valor sai). Informe a competência e o valor.', porque: 'A depreciação é recalculada do mês do evento para a frente, sem mexer no que já passou (CPC 27).' },
          { onde: 'Nova vida útil (opcional)', acao: 'Na benfeitoria ou reavaliação, se a vida útil mudou, informe os novos anos; em branco, mantém o tempo que faltava.' },
          { onde: 'Conferir', acao: 'A memória acima recalcula na hora — a quota do mês do evento muda.' },
        ],
        dicas: [
          'Para retirar o bem inteiro do patrimônio, use a Baixa (total), não a baixa parcial.',
          'Removeu um evento por engano? A depreciação volta ao cálculo anterior assim que ele é excluído.',
          'Bem com evento de valor passa a depreciar o restante em linha reta — é o tratamento contábil para mudança de estimativa.',
        ],
        palavras: ['reavaliação', 'reavaliacao', 'impairment', 'benfeitoria', 'acréscimo', 'acrescimo', 'baixa parcial', 'cpc 27', 'cpc 01', 'evento de valor'],
      },
      {
        id: 'depreciacao-regras',
        titulo: 'Como configurar as regras de depreciação',
        objetivo: 'Definir, por tipo de bem, o método, a taxa anual, a vida útil e o valor residual usados nos cálculos.',
        imagem: '/ajuda/depreciacoes-regra.jpg',
        open: { href: '/dashboard/modulos/depreciacoes', label: 'Abrir Depreciações' },
        passos: [
          { onde: 'Menu Depreciações', acao: 'A tabela Regras de depreciação por tipo de bem mostra Tipo de bem, Base (Fiscal/Contábil), Método, Vida útil e Taxa. Clique em + Nova regra ou em Editar.' },
          { onde: 'Formulário da regra', acao: 'Escolha o Tipo de bem e a Base da regra (Fiscal ou Contábil), o Método de depreciação (ex.: Linha Reta) e a Vigência. Informe Vida útil (anos), Taxa anual (%) e Valor residual (%). Marque Depreciável, Regra ativa e, se quiser, Taxa automática (100 ÷ vida útil).', porque: 'O bloco Como a regra vai ficar mostra o efeito antes de salvar.' },
          { onde: 'Fontes de Consulta', acao: 'O botão Fontes de Consulta lista as referências fiscais/contábeis usadas nos presets (ex.: veículos e informática 5 anos / 20%, terrenos não depreciáveis).' },
        ],
        dicas: [
          'Tipo de bem novo já nasce com regra de 10 anos (10% ao ano). Confirme com a contabilidade e edite se for outra.',
          'A regra vale só para o seu tipo de bem. "Equipamentos" não vale para "Equipamento de áudio": cada tipo tem a sua.',
          'Regra nova ou corrigida vale também para os bens já cadastrados. Mês fechado não muda.',
          'Na ficha do bem apareceu "Ainda sem cálculo"? A regra do tipo dele foi desativada ou venceu. A vida útil quem define é a contabilidade.',
        ],
        palavras: ['depreciação', 'regra', 'taxa', 'vida útil', 'linha reta', 'valor residual', 'fiscal', 'contábil'],
      },
      {
        id: 'depreciacao-registros',
        titulo: 'Onde acompanhar a depreciação de todos os bens',
        objetivo: 'Ver quanto o patrimônio vale depois da depreciação.',
        imagem: '/ajuda/relatorios.jpg',
        open: { href: '/dashboard/modulos/relatorios', label: 'Abrir o Relatório BI' },
        passos: [
          { onde: 'Painel de Controle › Saúde do patrimônio', acao: 'A barra Depreciação em dia mostra quantos bens estão apurados até o mês anterior.', porque: 'A apuração é automática, todo mês. Não é preciso lançar bem por bem.' },
          { onde: 'Relatório BI › aba Depreciação', acao: 'Mostra, por bem, o depreciado e o valor contábil, e alerta quem está perto do fim da vida útil. CSV desta tabela baixa a lista.' },
          { onde: 'Um bem só', acao: 'Abra a ficha do bem e veja Vale hoje.' },
        ],
        palavras: ['valor contábil', 'depreciado', 'cálculo'],
      },
    ],
  },
  {
    id: 'relatorios',
    titulo: 'Relatórios',
    descricao: 'Painel BI, PDF do relatório e exportações.',
    icone: 'report',
    topicos: [
      {
        id: 'bi',
        titulo: 'Como usar o Relatório BI',
        objetivo: 'Analisar o patrimônio com indicadores, gráficos, alertas automáticos e tabelas detalhadas.',
        imagem: '/ajuda/relatorios.jpg',
        open: { href: '/dashboard/modulos/relatorios', label: 'Abrir o Relatório BI' },
        passos: [
          { onde: 'Menu Relatórios › Relatórios', acao: 'Use os filtros Filial (bens por local / responsável) e Inventário (divergências). Limpar filtros volta ao recorte completo.' },
          { onde: 'Indicadores', acao: 'Seis cartões: Bens patrimoniais, Valor do patrimônio (comprado e doado), Valor contábil líquido, Depreciação acumulada, Inventários abertos e Divergências.' },
          { onde: 'Gráficos', acao: 'Distribuição por local e Custódia por responsável (alterne Qtd. / Valor), Depreciação por bem, Andamento dos inventários e Divergências por tipo.' },
          { onde: 'Alertas e recomendações', acao: 'Leia os cartões: Ação necessária (vermelho), Atenção (âmbar), Informação (azul) e Em dia (verde). Cada um diz o que fazer e em qual módulo.', porque: 'São regras automáticas: concentração de valor em um local ou pessoa, bens sem local/responsável, bens no fim da vida útil, inventários com baixa cobertura e taxa de divergência.' },
          { onde: 'Detalhamento', acao: 'As abas Bens por local, Bens por responsável, Compras e doações, Depreciação, Inventário e Divergências trazem as tabelas; clique no título da coluna para ordenar.' },
        ],
        palavras: ['bi', 'relatório', 'análise', 'gráfico', 'alerta', 'tomada de decisão'],
      },
      {
        id: 'bi-doacoes',
        titulo: 'Como ver o que foi comprado e o que foi doado',
        objetivo: 'Separar compras e doações recebidas para a prestação de contas.',
        imagem: '/ajuda/relatorios-doacoes.jpg',
        open: { href: '/dashboard/modulos/relatorios', label: 'Abrir o Relatório BI' },
        passos: [
          { onde: 'Relatório BI › Compras e doações', acao: 'Desça até Dados analíticos do relatório e clique em Compras e doações. Cada bem mostra a origem, quem doou, a data e o valor.' },
          { onde: 'CSV desta tabela', acao: 'Baixa a lista para abrir no Excel.' },
          { onde: 'Painel de Controle › Valor patrimonial', acao: 'A linha de baixo mostra quanto do patrimônio veio de doação.', porque: 'A doação tem valor, mas não foi um gasto.' },
        ],
        palavras: ['doação', 'doador', 'compra', 'prestação de contas', 'origem'],
      },
      {
        id: 'bi-pdf',
        titulo: 'Como gerar o PDF do relatório BI',
        objetivo: 'Baixar um relatório completo e apresentável, com capa, indicadores, alertas, todos os gráficos e tabelas.',
        imagem: '/ajuda/relatorios.jpg',
        imagemLegenda: 'Os botões Atualizar, Imprimir e Baixar PDF do relatório BI ficam no canto superior direito.',
        open: { href: '/dashboard/modulos/relatorios', label: 'Abrir o Relatório BI' },
        passos: [
          { onde: 'Relatório BI › Baixar PDF do relatório BI', acao: 'Ajuste os filtros, aguarde os gráficos carregarem e clique em Baixar PDF do relatório BI. O arquivo relatorio-bi-patrimonial-<data>.pdf é baixado em alguns segundos.', porque: 'O PDF traz logo, empresa, CNPJ, data, recorte, indicadores, alertas, os cinco gráficos, as tabelas e rodapé com numeração de páginas.' },
          { onde: 'Imprimir', acao: 'Para imprimir direto do navegador, clique em Imprimir: menus e filtros ficam ocultos na impressão.' },
          { onde: 'Exportar (rodapé do Detalhamento)', acao: 'Baixe cada relatório em PDF, Excel ou CSV gerados pelo servidor, ou clique em CSV desta tabela para exportar exatamente a tabela que está na tela.' },
        ],
        palavras: ['pdf', 'imprimir', 'exportar', 'excel', 'csv', 'baixar'],
      },
      {
        id: 'exportacoes',
        titulo: 'Como baixar as exportações',
        objetivo: 'Baixar os arquivos padrão (PDF, Excel, CSV) sem passar pelo painel BI.',
        imagem: '/ajuda/exportacoes.jpg',
        open: { href: '/dashboard/modulos/exportacoes', label: 'Abrir Exportações' },
        passos: [
          { onde: 'Menu Relatórios › Exportações', acao: 'Escolha o arquivo (Bens por local em PDF/Excel/CSV, Bens por responsável, Depreciação, Inventário, Divergências em PDF) e clique em Baixar arquivo.', porque: 'Os arquivos respeitam a empresa ativa.' },
        ],
        palavras: ['exportação', 'download', 'arquivo'],
      },
    ],
  },
  {
    id: 'administracao',
    titulo: 'Administração',
    descricao: 'Usuários, permissões, auditorias e o seu perfil.',
    icone: 'users',
    topicos: [
      {
        id: 'usuarios',
        titulo: 'Como cadastrar usuários e definir permissões',
        objetivo: 'Criar acessos para a equipe, com perfil e permissões por caixas de seleção.',
        imagem: '/ajuda/usuarios-novo.jpg',
        imagemLegenda: 'Definir perfil: escolha a empresa e o que a pessoa vai fazer.',
        open: { href: '/users', label: 'Abrir Usuários' },
        requer: 'Perfil Super admin ou Admin da empresa.',
        passos: [
          { onde: 'Portal NWB System › Gestão de Acessos › Pessoas', acao: 'Ache a pessoa e toque em Dar no NWB Asset. Sem isso ela não entra, mesmo cadastrada aqui.', porque: 'O portal é a portaria: diz quem pode abrir cada sistema.' },
          { onde: 'Usuários › Liberados no portal, sem perfil', acao: 'Toque em Definir perfil e escolha a empresa e o que a pessoa vai fazer. Serve também para dar uma segunda empresa a quem já usa o sistema.', porque: 'Quem entra antes de receber um perfil fica só com leitura (Auditor) na empresa padrão.' },
          { onde: 'Menu Administração › Usuários', acao: 'Para já deixar a pessoa com o perfil certo antes do primeiro acesso, clique em Novo usuário.' },
          { onde: 'Formulário', acao: 'Informe nome e o mesmo e-mail que a pessoa usa no NWB ID e escolha o Perfil: Super admin, Admin da empresa, Gestor patrimonial, Auditor ou Operador de inventário. A senha não é usada para entrar (o acesso é pelo NWB ID).', porque: 'O perfil traz um conjunto padrão de permissões; você pode ajustar marcando ou desmarcando as caixas (bens, inventários, relatórios, usuários...).' },
          { onde: 'Salvar', acao: 'Confirme. O usuário fica vinculado à empresa ativa e já pode entrar.' },
        ],
        dicas: ['Em Administração › Permissões você vê a matriz completa de permissões padrão de cada perfil.'],
        palavras: ['usuário', 'perfil', 'permissão', 'acesso', 'senha', 'super admin'],
      },
      {
        id: 'trocar-senha',
        titulo: 'Como trocar a sua senha',
        objetivo: 'A senha é a do NWB ID, a mesma de todos os sistemas.',
        passos: [
          { onde: 'Portal NWB System › Minha conta', acao: 'Abra nwbsystemhub.igrejanovoscomecos.com.br, clique nas suas iniciais e em Minha conta, e troque a senha.', porque: 'Uma senha só: trocando lá, vale para todos os sistemas.' },
          { onde: 'Esqueceu a senha?', acao: 'Na tela do NWB ID, use Esqueceu a senha? ou peça ajuda a quem administra o portal.' },
        ],
        palavras: ['senha', 'alterar senha', 'trocar senha', 'esqueci'],
      },
      {
        id: 'perfil',
        titulo: 'Perfil e logo da empresa',
        objetivo: 'Ver os dados da sua sessão e enviar o logo da empresa ativa.',
        imagem: '/ajuda/perfil.jpg',
        open: { href: '/perfil', label: 'Abrir Perfil' },
        passos: [
          { onde: 'Avatar › Meu perfil', acao: 'Clique no círculo com a sua inicial, no canto superior direito, e escolha Meu perfil.' },
          { onde: 'Logo da empresa', acao: 'No bloco Logo da empresa, escolha o arquivo (PNG ou JPG) e envie. O logo passa a sair nas etiquetas e no termo de entrega.' },
        ],
        palavras: ['perfil', 'logo', 'sessão', 'avatar'],
      },
      {
        id: 'auditorias',
        titulo: 'Auditorias e trilha de eventos',
        objetivo: 'Registrar auditorias de inventário e consultar quem fez o quê no sistema.',
        imagem: '/ajuda/auditorias.jpg',
        imagemLegenda: 'A Trilha de eventos mostra quem fez o quê, e quando.',
        open: { href: '/dashboard/modulos/auditorias', label: 'Abrir Auditorias' },
        passos: [
          { onde: 'Menu Administração › Auditorias', acao: 'Clique em Nova auditoria para registrar uma auditoria de inventário (Inventário, Data da auditoria, Auditor, Observações).' },
          { onde: 'Menu Administração › Trilha de eventos', acao: 'As operações importantes (cadastros, alterações, baixas, logins) ficam registradas com usuário, data e empresa para consulta em auditorias.' },
        ],
        palavras: ['auditoria', 'trilha', 'log', 'rastreabilidade'],
      },
    ],
  },
];

/** Todos os tópicos em sequência, com a seção a que pertencem. */
export function listarTopicos() {
  return AJUDA_SECOES.flatMap((secao) => secao.topicos.map((topico) => ({ secao, topico })));
}
