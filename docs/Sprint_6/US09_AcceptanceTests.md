# US09 - Usabilidade - Testes de Aceitação

## Critérios de Aceitação (GWT)

### 1. Tempo para Realizar Primeiro Agendamento (≤ 3 min)
**Dado**: Usuário novo, representativo do público-alvo, sem auxílio, utilizando a plataforma pela primeira vez  
**Quando**: Realizar o fluxo de agendamento de uma coleta em teste com usuários reais  
**Então**: Deve conseguir concluir o agendamento em até 3 minutos  

**Testes**: Teste de usabilidade manual (não automatizado)  
- Cenário: Login → Dashboard → "Agendar Coleta" → Preencher ponto, data/hora, volume, tipo → Confirmar
- Métrica: Tempo total do fluxo
- Participantes: 5+ usuários representativos (estabelecimentos reais)
- Ferramenta: Stopwatch / UserTesting / Maze

### 2. Linguagem Simples na Interface (Português Claro)
**Dado**: Usuário navegando pela plataforma  
**Quando**: Visualizar textos, botões ou mensagens de erro  
**Então**: Elementos devem utilizar linguagem simples e evitar termos técnicos  

**Testes**: Revisão manual de copy (não automatizado)  
- Checklist:
  - [ ] Labels: "Nome completo", "E-mail", "Senha", "Confirmar senha" (não "Full Name", "Credentials")
  - [ ] Botões: "Agendar", "Confirmar", "Cancelar", "Salvar" (ações claras)
  - [ ] Erros: "O CNPJ deve ter 14 dígitos" (não "Invalid CNPJ format"), "Senha deve ter pelo menos 8 caracteres"
  - [ ] Status: "Agendada", "Atribuída", "A caminho", "Em andamento", "Concluída", "Cancelada" (português)
  - [ ] Tooltips/ajuda contextual onde necessário
- Arquivos: `frontend/src/app/**/*.tsx`, `frontend/src/components/**/*.tsx`

### 3. Dashboard Coletor - Informações Relevantes
**Dado**: Coletor autenticado  
**Quando**: Visualizar dashboard (`/collector`)  
**Então**: Vê apenas informações relevantes para ele  

**Testes**: `CollectionScheduleServiceTest.getSchedulesForCollector_ReturnsAvailablePendingSchedulesInRegion()`  
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionScheduleServiceTest.java:200`  
- Frontend: `../../frontend/src/app/collector/page.tsx` (filtros data/cidade/estado, lista + mapa)
- Verificações manuais:
  - [ ] Só vê agendamentos atribuídos a ele + disponíveis (PENDING sem coletor) na região
  - [ ] Filtros: Data, Cidade, Estado funcionam
  - [ ] Cards/linhas mostram: Ponto, Endereço, Horário, Status, Volume estimado
  - [ ] Ações contextuais: "Aceitar" (PENDING), "Iniciar" (ASSIGNED), "Cheguei" (EN_ROUTE), "Concluir" (IN_PROGRESS)

### 4. Mensagens de Erro Claras e Acionáveis
**Dado**: Usuário comete erro em formulário  
**Quando**: Submete formulário com dados inválidos  
**Então**: Recebe mensagem de erro clara, apontando campo e como corrigir  

**Testes**: `AuthServiceTest.register_WeakPassword_*()`, `register_CollectorWithInvalidCpfFormat_ThrowsException()`, `CollectionScheduleServiceTest.createSchedule_WithPastDate_ThrowsException()`, `createSchedule_WithZeroVolume_ThrowsException()`  
- Arquivos: `../../backend/src/test/java/com/oilcollection/service/AuthServiceTest.java`, `CollectionScheduleServiceTest.java`
- Frontend: Validação inline (React Hook Form + Zod) mostra erro abaixo do campo
- Exemplos:
  - "O CNPJ deve conter 12 caracteres alfanuméricos seguidos de 2 dígitos"
  - "Data do agendamento não pode ser no passado"
  - "Volume estimado deve ser maior que zero"

### 5. Responsividade (Mobile/Tablet/Desktop)
**Dado**: Usuário acessando a versão web  
**Quando**: Visualizar em tela de celular, tablet ou computador  
**Então**: Interface adapta-se sem perda de funcionalidade  

**Testes**: Testes visuais responsivos (Playwright) - a implementar  
- Breakpoints: 375px (mobile), 768px (tablet), 1280px+ (desktop)
- Páginas críticas: `/login`, `/register`, `/schedules/new`, `/collector`, `/records`, `/collector/complete/[id]`
- Verificações:
  - [ ] Menu hambúrguer em < 1024px
  - [ ] Tabelas → cards em mobile
  - [ ] Botões touch-friendly (≥ 44x44px)
  - [ ] Formulários single-column em mobile
  - [ ] Mapa ocupa tela cheia em mobile

### 6. Consistência de Navegação
**Dado**: Usuário navegando pelo sistema  
**Quando**: Acessa diferentes páginas  
**Então**: Fluxo consistente e previsível  

**Testes**: Testes E2E Playwright - a implementar  
- Verificações:
  - [ ] Header fixo com logo, usuário, logout em todas páginas autenticadas
  - [ ] Sidebar/menu lateral consistente
  - [ ] Breadcrumbs em páginas profundas
  - [ ] Botão "Voltar" funcional em formulários
  - [ ] Loading states em ações assíncronas

---

## Cobertura
- ✅ Backend: Validações de entrada (senha, CPF/CNPJ, datas, volumes) cobertas em testes
- ✅ Frontend: Páginas acessíveis (7 testes Playwright user-stories.spec.ts)
- ⬜ Teste usabilidade 3 min: Manual
- ⬜ Revisão linguagem PT-BR: Manual
- ⬜ Testes responsividade: Playwright visual regression (a implementar)
- ⬜ Testes consistência navegação: Playwright E2E (a implementar)