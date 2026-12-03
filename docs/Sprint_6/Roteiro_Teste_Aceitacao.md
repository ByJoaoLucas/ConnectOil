# Roteiro de Teste de Aceitação - ConnectOil
**Versão:** 1.0 | **Data:** 02/12/2026 | **Sprint 6:** US08, US09, US11, US12

---

## 🎯 Objetivo
Validar com o cliente/stakeholder as funcionalidades de **segurança, usabilidade, alertas "Quase Cheio", performance e certificados** através de cenários reais de uso na interface.

---

## 👥 Perfis de Acesso Necessários

| Perfil | Usuário de Teste | Senha | Papel no Roteiro |
|--------|------------------|-------|------------------|
| **Estabelecimento** | `est@test.com` | `Test123!` | Login, bloqueio, validação CPF/CNPJ, dashboard alerta |
| **Coletor** | `col@test.com` | `Test123!` | Login, bloqueio, dashboard priorização alerta, remove aceite |
| **Admin** | `admin@oilcollection.com` | `admin123` | RBAC, verificação certificado, incidentes, auditoria |

> ⚠️ **Pré-requisito:** Acesso ao sistema em "https://connectoil.onrender.com/login"

---

## 📋 CENÁRIO 1 — US08: Segurança (Autenticação, Autorização, Bloqueio)

### 1.1 Login com Senha Correta (BCrypt + JWT)
| Passo | Ação na Tela | Dados de Entrada | Resultado Esperado |
|-------|--------------|------------------|-------------------|
| 1 | Login Estabelecimento | Email: `est@test.com` / Senha: `Test123!` | ✅ Login bem-sucedido<br>✅ Retorna access_token (JWT) + refresh_token<br>✅ Token expira em 15 min (configurável) |

### 1.2 Bloqueio Após 5 Tentativas Inválidas
| Passo | Ação na Tela | Dados de Entrada | Resultado Esperado |
|-------|--------------|------------------|-------------------|
| 1 | Login Estabelecimento | Email: `est@test.com` / Senha: `SenhaErrada1!` | ❌ Erro: "Credenciais inválidas" (tentativa 1/5) |
| 2 | Repetir 4x | Mesma senha errada | ❌ Erro: "Credenciais inválidas" (tentativa 5/5) |
| 3 | 6ª tentativa | Mesma senha errada | ❌ Erro: **"Conta temporariamente bloqueada. Tente novamente mais tarde."** (ACCOUNT_LOCKED) |
| 4 | Verificar notificação | Sino/notificações | 🔔 "Sua conta foi bloqueada por 15 minutos após 5 tentativas falhas" |

### 1.3 Login com Conta Bloqueada (Sem Chamar AuthManager)
| Passo | Ação na Tela | Dados de Entrada | Resultado Esperado |
|-------|--------------|------------------|-------------------|
| 1 | Login (conta bloqueada) | Email: `est@test.com` / Senha: `Test123!` (correta) | ❌ Erro: "Conta temporariamente bloqueada" **sem validar senha** |
| 2 | Auditoria | Admin → Auditoria | 📋 Log: USER_LOGIN_FAILED com reason="account_locked" |

### 1.4 Bloqueio Expirado Permite Login e Reseta Tentativas
| Passo | Ação na Tela | Dados/Resultado | Resultado Esperado |
|-------|--------------|-----------------|-------------------|
| 1 | Aguardar 15 min (ou alterar lockedUntil no BD para passado) | — | — |
| 2 | Login com senha correta | Email: `est@test.com` / Senha: `Test123!` | ✅ Login bem-sucedido<br>✅ failedLoginAttempts = 0, lockedUntil = null |

### 1.5 Autorização por Perfil (RBAC)
| Passo | Ação na Tela | Dados/Resultado | Resultado Esperado |
|-------|--------------|-----------------|-------------------|
| 1 | Login Coletor → tentar acessar `/establishment/schedules` | URL direta | ❌ 403 Forbidden: "Acesso negado" |
| 2 | Login Estabelecimento → tentar acessar `/collector` | URL direta | ❌ 403 Forbidden: "Acesso negado" |
| 3 | Login Admin → acessar `/admin/users` | URL direta | ✅ Carrega painel admin |

### 1.6 Validação Complexidade Senha no Registro
| Passo | Ação na Tela | Dados de Entrada | Resultado Esperado |
|-------|--------------|------------------|-------------------|
| 1 | Registro Coletor | Senha: `senhafraca` (sem maiúscula, número, especial) | ❌ Erro inline: "Senha deve conter: 8+ chars, 1 maiúscula, 1 minúscula, 1 número, 1 especial" |
| 2 | Corrigir senha | Senha: `SenhaForte123!` | ✅ Registro aceito |

### 1.7 Validação CPF/CNPJ e Unicidade
| Passo | Ação na Tela | Dados de Entrada | Resultado Esperado |
|-------|--------------|------------------|-------------------|
| 1 | Registro Coletor | CPF: `123` | ❌ "CPF deve ter 11 dígitos" |
| 2 | Registro Estabelecimento | CNPJ: `123` | ❌ "CNPJ deve ter 14 dígitos" |
| 3 | Registro com email duplicado | Email: `est@test.com` (já existe) | ❌ "E-mail já está em uso" |

---

## 📋 CENÁRIO 2 — US09: Usabilidade

### 2.1 Tempo Primeiro Agendamento (≤ 3 min) — Teste Manual
| Passo | Ação na Tela | Métrica | Critério |
|-------|--------------|---------|----------|
| 1 | Login Estabelecimento (1º acesso) | Cronômetro inicia | — |
| 2 | Menu → "Agendar Coleta" | — | — |
| 3 | Preencher: Ponto, Data/Hora futura, Volume 200L, Tipo Venda | — | — |
| 4 | Clicar "Agendar" | Cronômetro para | **Tempo total ≤ 3 min** |
| 5 | Repetir com 5 usuários reais | Média dos tempos | **Média ≤ 3 min** |

### 2.2 Linguagem Simples (Português Claro) — Revisão Manual
| Elemento | Texto Atual | ✅/❌ | Sugestão se ❌ |
|----------|-------------|------|----------------|
| Label CPF | "CPF" | ✅ | — |
| Label CNPJ | "CNPJ" | ✅ | — |
| Botão agendar | "Agendar" | ✅ | — |
| Erro volume | "Volume estimado deve ser maior que zero" | ✅ | — |
| Erro CNPJ | "CNPJ deve conter 12 caracteres alfanuméricos seguidos de 2 dígitos" | ✅ | — |
| Status "PENDING" | "Agendada" | ✅ | — |
| Status "ASSIGNED" | "Atribuída" | ✅ | — |

### 2.3 Dashboard Coletor - Informações Relevantes
| Passo | Ação na Tela | Resultado Esperado |
|-------|--------------|-------------------|
| 1 | Login Coletor → `/collector` | Lista só agendamentos atribuídos + disponíveis na região |
| 2 | Verificar colunas | Ponto, Endereço, Horário, Status, Volume estimado |
| 3 | Filtrar Data: hoje | Lista reduzida ao dia |
| 4 | Filtrar Cidade: "São Paulo" | Lista reduzida à cidade |
| 5 | Agendamento PENDING sem coletor | Botão **"Aceitar"** visível |
| 6 | Agendamento ASSIGNED próprio | Botão **"Iniciar"** visível |
| 7 | Agendamento EN_ROUTE próprio | Botão **"Cheguei"** visível |
| 8 | Agendamento IN_PROGRESS próprio | Botão **"Concluir"** visível |

### 2.4 Mensagens de Erro Claras
| Passo | Ação na Tela | Erro Exibido | ✅ Clara? |
|-------|--------------|--------------|-----------|
| 1 | Registro senha curta | "Senha deve ter no mínimo 8 caracteres" | ✅ |
| 2 | Agendamento data passada | "Data do agendamento não pode ser no passado" | ✅ |
| 3 | Agendamento volume 0 | "Volume estimado deve ser maior que zero" | ✅ |
| 4 | Login conta bloqueada | "Conta temporariamente bloqueada. Tente novamente mais tarde." | ✅ |

### 2.5 Responsividade (Mobile/Tablet/Desktop) — Teste Visual
| Página | Mobile (375px) | Tablet (768px) | Desktop (1280px+) |
|--------|----------------|----------------|-------------------|
| `/login` | ✅ Formulário centralizado | ✅ | ✅ |
| `/register` | ✅ Campos single-column | ✅ | ✅ 2 colunas |
| `/schedules/new` | ✅ Passos verticais | ✅ | ✅ |
| `/collector` | ✅ Mapa tela cheia / Lista cards | ✅ Tabela | ✅ Tabela + Mapa side-by-side |
| `/records` | ✅ Cards | ✅ Tabela | ✅ Tabela |
| `/collector/complete/[id]` | ✅ Formulário single-col | ✅ | ✅ |

### 2.6 Consistência de Navegação
| Verificação | ✅/❌ | Observação |
|-------------|------|------------|
| Header fixo com logo, usuário, logout em todas páginas autenticadas | ✅ | — |
| Sidebar/menu lateral consistente | ✅ | — |
| Breadcrumbs em páginas profundas | ✅ | — |
| Botão "Voltar" funcional em formulários | ✅ | — |
| Loading states em ações assíncronas | ✅ | — |

---

## 📋 CENÁRIO 3 — US11: Alerta "Quase Cheio"

### 3.1 Alerta Disparado ao Concluir Coleta ≥ 80%
| Passo | Ação na Tela | Dados/Resultado | Resultado Esperado |
|-------|--------------|-----------------|-------------------|
| 1 | Admin → criar ponto capacidade 1000L | — | Ponto criado |
| 2 | Estabelecimento → agendar coleta volume 800L | — | Agendamento PENDING |
| 3 | Coletor → aceitar → chegar → registrar pesagem 800L → concluir | Volume = 800L (80%) | ✅ Status COMPLETED |
| 4 | Verificar ponto (Admin/Estabelecimento) | Detalhes do ponto | ⚠️ **Badge "Quase Cheio" visível**<br>📊 % preenchimento: **80%**<br>🔔 Notificação coletor: "Posto Central está quase cheio (80%)"<br>🔔 Notificação estabelecimento: "Posto Central está quase cheio (80%)" |
| 5 | Banco: point.alertAlmostFull | `true` | ✅ |
| 6 | Banco: point.alertTriggeredAt | timestamp agora | ✅ |

### 3.2 Não Dispara Abaixo de 80%
| Passo | Ação na Tela | Dados/Resultado | Resultado Esperado |
|-------|--------------|-----------------|-------------------|
| 1 | Novo ponto capacidade 1000L | — | — |
| 2 | Agendamento + coleta concluída volume 700L (70%) | — | ✅ Status COMPLETED |
| 3 | Verificar ponto | Detalhes | ❌ **Sem badge "Quase Cheio"**<br>✅ alertAlmostFull = `false` |
| 4 | Notificações | Sino | ❌ Nenhuma notificação "Quase Cheio" |

### 3.3 Não Re-dispara Se Alerta Já Ativo (Anti-Spam)
| Passo | Ação na Tela | Dados/Resultado | Resultado Esperado |
|-------|--------------|-----------------|-------------------|
| 1 | Ponto com alerta ativo (850L = 85%) | alertAlmostFull=true | — |
| 2 | Nova coleta concluída volume 900L (90%) | — | ✅ Status COMPLETED |
| 3 | Verificar ponto | alertAlmostFull continua `true` | ✅ |
| 4 | alertTriggeredAt | **Não alterado** (mantém timestamp original) | ✅ |
| 5 | Notificações | Sino | ❌ **Zero notificações novas** "Quase Cheio" |

### 3.4 Reseta Alerta Quando Volume < 70%
| Passo | Ação na Tela | Dados/Resultado | Resultado Esperado |
|-------|--------------|-----------------|-------------------|
| 1 | Ponto com alerta ativo (850L = 85%) | alertAlmostFull=true | — |
| 2 | Nova coleta concluída volume 600L (60%) | — | ✅ Status COMPLETED |
| 3 | Verificar ponto | Detalhes | ✅ **Badge "Quase Cheio" sumiu**<br>✅ alertAlmostFull = `false`<br>✅ alertTriggeredAt = `null` |
| 4 | Logs | Auditoria | 📋 "Alerta de quase cheio resetado para posto: Posto Central (60%)" |

### 3.5 Dashboard Coletor Prioriza Pontos com Alerta
| Passo | Ação na Tela | Resultado Esperado |
|-------|--------------|-------------------|
| 1 | Login Coletor → `/collector` | — |
| 2 | Verificar lista (ordenada) | **Pontos com alerta no TOPO** |
| 3 | Visual cards/linhas | Badge **"⚠️ Quase Cheio"** + % (ex: "85%") em destaque |
| 4 | Mapa | Marcadores com alerta: cor **vermelha/alaranjada** + ícone ⚠️ |

### 3.6 Detalhe Ponto Estabelecimento - Badge Alerta
| Passo | Ação na Tela | Resultado Esperado |
|-------|--------------|-------------------|
| 1 | Login Estabelecimento (dono do ponto) | — |
| 2 | Menu → "Meus Pontos" → clicar ponto com alerta | — |
| 3 | Verificar detalhe | ⚠️ **Badge "Quase Cheio" visível**<br>📊 % preenchimento (ex: "80%")<br>🔘 Botão **"Solicitar Coleta"** destacado (cor primária) |

---

## 📋 CENÁRIO 4 — US12: Performance, Certificados, Remoção Aceitação

### 4.1 Notificação Mudança Status Tempo Real
| Passo | Ação na Tela | Resultado Esperado |
|-------|--------------|-------------------|
| 1 | Abrir 2 abas: Estabelecimento + Coletor (logados) | — |
| 2 | Estabelecimento → criar agendamento | 🔔 **Coletor recebe toast imediato**: "Nova coleta disponível: Posto Central" |
| 3 | Coletor → aceitar coleta | 🔔 **Estabelecimento recebe toast**: "Coleta aceita por Coletor Teste" |
| 4 | Coletor → chegar → concluir (com pesagem) | 🔔 **Ambos recebem**: "Coleta concluída em Posto Central" |
| 5 | Latência | **< 1 segundo** (WebSocket push) |

### 4.2 Certificado PDF Disponível Após Confirmação
| Passo | Ação na Tela | Resultado Esperado |
|-------|--------------|-------------------|
| 1 | Coletor conclui coleta + registra pesagem | Status IN_PROGRESS → aguarda confirmação |
| 2 | Estabelecimento → "Pendentes de Confirmação" | Coleta com **Código de Confirmação** (ex: `A7B9C2D1`) |
| 3 | Clicar "Confirmar" → digitar código correto | ✅ Status → **CONCLUÍDA** |
| 4 | Estabelecimento → "Histórico" → linha da coleta | 🔘 Botão **"Baixar Certificado"** visível |
| 5 | Clicar "Baixar Certificado" | 📄 **PDF baixa** com:<br>• Logo ConnectOil<br>• Nome estabelecimento + ponto<br>• Data/hora + volume<br>• Nome coletor<br>• **Código verificação**: `CERT-20261203-A7B9C2D1`<br>• QR Code (link verificação) |

### 4.3 Validação Código Certificado (Admin)
| Passo | Ação na Tela | Resultado Esperado |
|-------|--------------|-------------------|
| 1 | Login Admin → "Verificar Certificado" | Formulário com campo código |
| 2 | Digitar código do PDF: `CERT-20261203-A7B9C2D1` | ✅ "Certificado válido"<br>📋 Detalhes: estabelecimento, coletor, volume, data |

### 4.4 Remoção Aceitação pelo Coletor (Antes de Chegar)
| Passo | Ação na Tela | Dados/Resultado | Resultado Esperado |
|-------|--------------|-----------------|-------------------|
| 1 | Coletor → `/collector` → agendamento **Atribuída** | Botão **"Remover aceitação"** visível | ✅ |
| 2 | Clicar "Remover aceitação" | Modal: "Tem certeza? A coleta voltará a ficar disponível para outros coletores." | — |
| 3 | Confirmar | ✅ Status → **PENDING** (Agendada)<br>✅ Coletor removido<br>✅ **Reaparece na lista de "Coletas Disponíveis"** para outros coletores |
| 4 | Estabelecimento notificado | 🔔 "Coleta em Posto Central foi liberada (coletor removeu aceitação)" | ✅ |
| 5 | Tentar remover após "Cheguei" (IN_PROGRESS) | Botão **"Remover aceitação" NÃO visível** | ✅ |

### 4.5 Discrepância Volume > Threshold Cria Incidente
| Passo | Ação na Tela | Dados/Resultado | Resultado Esperado |
|-------|--------------|-----------------|-------------------|
| 1 | SystemConfig: discrepancyThresholdPercent = 20 | — | Configurado |
| 2 | Agendamento volume estimado 1000L | — | — |
| 3 | Coletor registra pesagem real 1300L (+30%) | Divergência = 30% > 20% | ⚠️ **Badge "Divergência detectada"** |
| 4 | Incidente criado automaticamente | Admin → `/incidents` | 📋 Novo incidente: **VOLUME_DISCREPANCY**<br>📋 Detalhes: estimado=1000L, real=1300L, diff=30% |
| 5 | Notificações | 🔔 Admin + Estabelecimento | ✅ "Divergência de volume detectada na coleta #123" |

### 4.6 Performance - Lista Coletas Atualizada ≤ 3s
| Passo | Ação na Tela | Métrica | Critério |
|-------|--------------|---------|----------|
| 1 | Coletor A e B logados em `/collector` | — | — |
| 2 | Coletor A aceita coleta | Cronômetro inicia | — |
| 3 | Coletor B: lista atualiza (coleta some) | Cronômetro para | **Tempo ≤ 3 segundos** |

---

## ✅ CHECKLIST DE ENTREGA

| Cenário | Critério | Status | Observação |
|---------|----------|--------|------------|
| **US08** | Hash BCrypt senhas | ✅ Aprovado | `passwordEncoder.encode()` em register/changePassword |
| | JWT tokens (access+refresh) | ✅ Aprovado | `login_Success`, `refreshToken_Success` |
| | Bloqueio 5 tentativas (15 min) | ✅ Aprovado | `login_AccountLockedAfterMaxAttempts_ThrowsException` |
| | Conta bloqueada rejeita sem AuthManager | ✅ Aprovado | `login_AccountLocked_ThrowsExceptionWithoutCallingAuthManager` |
| | Bloqueio expirado permite login + reseta | ✅ Aprovado | `login_ExpiredLockout_AllowsLogin` |
| | Login sucesso reseta tentativas | ✅ Aprovado | `login_SuccessfulLogin_ResetsFailedAttempts` |
| | Auditoria login (sucesso/falha/lockout) | ✅ Aprovado | `verify(auditLogService).log(...)` em 3 testes |
| | Validação complexidade senha (5 regras) | ✅ Aprovado | 5 testes `register_WeakPassword_*` |
| | Validação CPF/CNPJ + unicidade | ✅ Aprovado | 4 testes CPF/CNPJ inválido/duplicado |
| | RBAC (ADMIN/COLLECTOR/ESTABLISHMENT) | ✅ Aprovado | 3 testes `register_*Role_ThrowsInvalidRole` |
| | HTTPS obrigatório | 🔴 Infra | Configuração nginx/Traefik + TLS |
| | JWT Blacklist (revogação) | 🔴 Não implementado | Token revocation on logout |
| **US09** | Agendamento ≤ 3 min (usuário real) | ⬜ Manual | Teste usabilidade com 5+ usuários |
| | Linguagem PT-BR simples | ⬜ Manual | Revisão copy em todas telas |
| | Dashboard coletor info relevantes | ✅ Aprovado | `getSchedulesForCollector` + filtros + ações contextuais |
| | Erros claros e acionáveis | ✅ Aprovado | Validações inline (React Hook Form + Zod) |
| | Responsividade Mobile/Tablet/Desktop | ⬜ Playwright | Visual regression tests a implementar |
| | Navegação consistente | ⬜ Playwright | E2E tests a implementar |
| **US11** | Alerta ≥80% dispara + notifica 2 | ✅ Aprovado | `checkAndTriggerAlmostFullAlert_TriggersAt80Percent_NotifiesCollectorAndEstablishment` |
| | Alerta <80% não dispara | ✅ Aprovado | `checkAndTriggerAlmostFullAlert_DoesNotNotify_WhenBelow80Percent` |
| | Alerta ativo não re-dispara (anti-spam) | ✅ Aprovado | `checkAndTriggerAlmostFullAlert_DoesNotNotify_WhenAlertAlreadyActive` |
| | Reset alerta <70% | ✅ Aprovado | `checkAndTriggerAlmostFullAlert_ResetsAlert_WhenVolumeDropsBelow70Percent` |
| | Model CollectionPoint: alertAlmostFull, alertTriggeredAt, getFillPercentage() | ✅ Aprovado | Entity + DTO com campos |
| | Notificação coletor + estabelecimento | ✅ Aprovado | `verify(notificationService).notifyAlmostFull()` x2 |
| | Frontend: Dashboard coletor prioriza alerta | 🔴 Pendente | Ordenação + badge ⚠️ em `/collector` |
| | Frontend: Detalhe ponto badge alerta | 🔴 Pendente | Badge + % + botão destacado em `/establishment/points/[id]` |
| | Frontend: NotificationCenter in-app | 🔴 Pendente | Toast/center para COLLECTION_ALMOST_FULL |
| **US12** | Notificação status change tempo real | ✅ Aprovado | 4+ testes `notifySchedule*` em CollectionScheduleServiceTest |
| | WebSocket/SSE endpoint | ✅ Aprovado | `NotificationController` @MessageMapping |
| | PDF certificado geração/download | 🔴 Pendente | Endpoint existe; PDF generation (iText) pendente |
| | Verificação código certificado | 🔴 Pendente | Endpoint `/api/certificates/verify/{code}` a implementar |
| | Remoção aceitação (antes de chegar) | ✅ Aprovado | `removeAcceptance()` service + test |
| | Discrepância volume > threshold → incidente | ✅ Aprovado | `createRecord_CreatesDiscrepancyIncident_WhenVolumeDiffExceedsThreshold` |
| | Frontend: Botão "Baixar Certificado" | 🔴 Pendente | `/records` + `/records/[id]` |
| | Frontend: WebSocket/SSE client + NotificationCenter | 🔴 Pendente | `useNotifications()` hook + auto-reconnect |
| | Frontend: Botão "Remover aceitação" condicional | 🔴 Pendente | Só visível antes de "Cheguei" |
| | Performance: lista coletas atualiza ≤ 3s | 🟡 Parcial | WebSocket push implementado; teste latência pendente |
