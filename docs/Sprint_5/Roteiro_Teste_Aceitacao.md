# Roteiro de Teste de Aceitação - ConnectOil
**Versão:** 1.0 | **Data:** 22/11/2026 | **Sprint 5.1:** US1, US2, US3, US4, US5, US7

---

## 🎯 Objetivo
Validar com o cliente/stakeholder as funcionalidades de **agendamento, acompanhamento, coleta, pesagem e histórico** através de cenários reais de uso na interface.

---

## 👥 Perfis de Acesso Necessários

| Perfil | Usuário de Teste | Senha | Papel no Roteiro |
|--------|------------------|-------|------------------|
| **Estabelecimento** | `est@test.com` | `Test123!` | Cria agendamentos, acompanha status, confirma pesagem, consulta histórico |
| **Coletor** | `col@test.com` | `Test123!` | Visualiza coletas na região, aceita, registra pesagem |
| **Admin** | `admin@oilcollection.com` | `admin123` | Apoio|

> ⚠️ **Pré-requisito:** Acesso ao sistema em "https://connectoil.onrender.com/login"

---

## 📋 CENÁRIO 1 — US1 + US2: Agendamento de Coleta pelo Estabelecimento

### 1.1 Criar agendamento válido (tipo "Venda")
| Passo | Ação na Tela | Dados de Entrada | Resultado Esperado |
|-------|--------------|------------------|-------------------|
| 1 | Login como **Estabelecimento** | Email: `est@test.com` / Senha: `Test123!` | Dashboard do estabelecimento carrega |
| 2 | Menu lateral → **"Agendar Coleta"** | — | Formulário de agendamento abre |
| 3 | Preencher campos obrigatórios | **Ponto:** "Posto Central"<br>**Data/Hora:** `16/12/2026 10:00` (futuro)<br>**Volume estimado:** `200` L<br>**Tipo:** **Venda** (radio/button) | Todos os campos aceitos sem erro |
| 4 | Clicar **"Agendar"** | — | ✅ Toast "Agendamento criado com sucesso"<br>✅ Status mostra **"Agendada"** (badge amarelo)<br>✅ Coletores notificados (verificar sino/notificações) |

### 1.2 Tentar agendar no passado (validação US2)
| Passo | Ação na Tela | Dados de Entrada | Resultado Esperado |
|-------|--------------|------------------|-------------------|
| 1 | Novo agendamento | **Data/Hora:** `16/12/2026 08:00` (passado)<br>**Volume:** `100` L | ❌ Erro inline: *"Data do agendamento não pode ser no passado"*<br>❌ Botão "Agendar" desabilitado ou erro ao clicar |

### 1.3 Tentar agendar com volume zero/negativo (validação US2)
| Passo | Ação na Tela | Dados de Entrada | Resultado Esperado |
|-------|--------------|------------------|-------------------|
| 1 | Novo agendamento | **Data/Hora:** `16/12/2026 14:00`<br>**Volume:** `0` L | ❌ Erro: *"Volume estimado deve ser maior que zero"* |
| 2 | Alterar para | **Volume:** `-50` L | ❌ Mesma mensagem de erro |

### 1.4 Criar agendamento tipo "Troca"
| Passo | Ação na Tela | Dados de Entrada | Resultado Esperado |
|-------|--------------|------------------|-------------------|
| 1 | Novo agendamento válido | **Tipo:** **Troca**<br>**Volume:** `150` L | ✅ Agendamento criado com badge **"Troca"** visível na listagem |

---

## 📋 CENÁRIO 2 — US3: Acompanhamento de Status (Estabelecimento)

### 2.1 Visualizar status em tempo real
| Passo | Ação na Tela | Resultado Esperado |
|-------|--------------|-------------------|
| 1 | Login Estabelecimento → **"Agendamentos"** | Lista com colunas: **Data, Ponto, Tipo, Status, Coletor** |
| 2 | Localizar agendamento criado no Cenário 1.1 | Status = **"Agendada"** (amarelo) |
| 3 | Aguardar coletor aceitar (Cenário 4.1) | Status muda para **"Atribuída"** (azul) + nome do coletor aparece |
| 4 | Aguardar coletor chegar (Cenário 4.2) | Status → **"A caminho"** (laranja) |
| 5 | Aguardar coleta iniciar (Cenário 4.3) | Status → **"Em andamento"** (verde claro) |
| 6 | Após confirmação pesagem (Cenário 5.2) | Status → **"Concluída"** (verde escuro) + data/hora conclusão |

### 2.2 Notificação de mudança de status
| Passo | Ação | Resultado Esperado |
|-------|------|-------------------|
| 1 | Cada transição acima | 🔔 Ícone de sino/badge de notificação incrementa<br>🔔 Clique → lista mostra: *"Agendamento #123 alterado para Atribuída"* |

---

## 📋 CENÁRIO 3 — US4: Visualização e Aceite pelo Coletor

### 3.1 Listar coletas disponíveis na região
| Passo | Ação na Tela | Dados/Resultado Esperado |
|-------|--------------|--------------------------|
| 1 | Login **Coletor** → **"Coletas Disponíveis"** | Tabela com: **Ponto, Endereço, Data, Tipo, Volume, Distância** |
| 2 | Verificar agendamento do Cenário 1.1 | ✅ Aparece na lista (região compatível) |
| 3 | Filtrar por **Data**: `01/12/2026` | Lista reduzida apenas ao dia |
| 4 | Filtrar por **Região/Bairro**: "Centro" | Lista reduzida aos pontos do bairro |

### 3.2 Aceitar coleta
| Passo | Ação na Tela | Resultado Esperado |
|-------|--------------|-------------------|
| 1 | Na linha do agendamento → botão **"Aceitar"** | ✅ Confirmação modal → "Aceitar esta coleta?" |
| 2 | Confirmar | ✅ Toast "Coleta aceita com sucesso"<br>✅ Status muda para **"Atribuída"**<br>✅ Botão "Aceitar" some / aparece **"Iniciar Rota"** |

---

## 📋 CENÁRIO 4 — US5: Registro de Pesagem e Confirmação

### 4.1 Coletor registra pesagem (obrigatório)
| Passo | Ação na Tela | Dados | Resultado Esperado |
|-------|--------------|-------|-------------------|
| 1 | Coletor → **"Minhas Coletas"** → Coleta "Atribuída" | Clicar **"Registrar Pesagem"** | Modal/abre tela de pesagem |
| 2 | Informar volume real | **Volume real:** `230` L (vs 200 estimado = +15%) | ✅ Salva sem flag de divergência |
| 3 | Tentar volume com divergência >20% | Novo agendamento (100 L) → registrar **130 L** (+30%) | ⚠️ Badge **"Divergência detectada"** aparece<br>⚠️ Estabelecimento notificado sobre divergência |
| 4 | Tentar registrar 2ª pesagem mesma coleta | Clicar novamente "Registrar Pesagem" | ❌ Erro: *"Já existe registro de pesagem para esta coleta"* |

### 4.2 Estabelecimento confirma pesagem
| Passo | Ação na Tela | Dados | Resultado Esperado |
|-------|--------------|-------|-------------------|
| 1 | Login **Estabelecimento** → **"Pendentes de Confirmação"** | Lista mostra coleta com **Código de Confirmação** (ex: `A7B9C2D1`) | Código visível, botão "Confirmar" |
| 2 | Clicar **"Confirmar"** → digitar código | Código: `A7B9C2D1` (correto) | ✅ Toast "Coleta confirmada"<br>✅ Status → **"Concluída"**<br>✅ Coletor notificado |
| 3 | Tentar código errado | Código: `WRONG123` | ❌ Erro: *"Código de confirmação inválido"* |
| 4 | Outro estabelecimento tenta confirmar | Login `outro@test.com` → mesmo código | ❌ Erro: *"Não autorizado a confirmar esta coleta"* |

### 4.3 Impedimento de edição após conclusão
| Passo | Ação | Resultado Esperado |
|-------|------|-------------------|
| 1 | Estabelecimento → coleta "Concluída" → **"Editar"** | ❌ Botão desabilitado ou erro: *"Coleta já confirmada, não pode ser alterada"* |
| 2 | Coletor → mesma coleta → **"Excluir"** | ❌ Erro: *"Coleta concluída não pode ser excluída"* |

---

## 📋 CENÁRIO 5 — US1/US4: Cancelamento

### 5.1 Cancelamento pelo Estabelecimento (até 2h antes)
| Passo | Ação | Dados | Resultado Esperado |
|-------|------|-------|-------------------|
| 1 | Estabelecimento → agendamento **"Agendada"** ou **"Atribuída"** | Clicar **"Cancelar"** | Modal pede **Motivo** (obrigatório) |
| 2 | Informar motivo | *"Emergência no posto"* | ✅ Status → **"Cancelada"** (vermelho)<br>✅ Coletor notificado com motivo |

### 5.2 Cancelamento pelo Coletor (com justificativa)
| Passo | Ação | Dados | Resultado Esperado |
|-------|------|-------|-------------------|
| 1 | Coletor → coleta **"Atribuída"** ou **"A caminho"** | Clicar **"Cancelar"** | Modal pede **Justificativa** (obrigatório) |
| 2 | Informar | *"Veículo quebrado"* | ✅ Status → **"Cancelada"**<br>✅ Estabelecimento notificado |

### 5.3 Tentar cancelar após 2h (Estabelecimento) — *se implementado*
| Passo | Ação | Resultado Esperado |
|-------|------|-------------------|
| 1 | Agendamento para `22/11/2026 10:00`, agora `22/11/2026 08:30` | ❌ Botão "Cancelar" desabilitado ou erro: *"Não é possível cancelar com menos de 2h de antecedência"* |

---

## 📋 CENÁRIO 6 — US7: Histórico e Comprovante (Estabelecimento)

### 6.1 Consultar histórico com filtro de período
| Passo | Ação na Tela | Dados | Resultado Esperado |
|-------|--------------|-------|-------------------|
| 1 | Login Estabelecimento → **"Histórico de Descartes"** | — | Tabela vazia ou com coletas antigas |
| 2 | Filtro **Data Início:** `01/11/2026`<br>**Data Fim:** `30/11/2026` | Clicar **"Filtrar"** | ✅ Lista apenas coletas **"Concluídas"** no período |
| 3 | Verificar colunas | — | **Data, Coletor, Volume (L), Tipo, Código Verificação** |

### 6.2 Total acumulado no período
| Passo | Ação | Resultado Esperado |
|-------|------|-------------------|
| 1 | Mesmo filtro acima | 📊 Card/KPI no topo: **"Total no período: 1.250 L"** (soma dos volumes) |

### 6.3 Gerar comprovante (PDF com código)
| Passo | Ação | Resultado Esperado |
|-------|------|-------------------|
| 1 | Na linha de uma coleta concluída → **"Comprovante"** | 📄 **PDF abre/baixa** contendo:<br>• Nome estabelecimento<br>• Data/hora coleta<br>• Volume coletado<br>• Nome coletor<br>• **Código de verificação** (ex: `CERT-20261202-A7B9`)<br>• QR Code (opcional) |
| 2 | Validar código no sistema (Admin) | Admin → **"Verificar Certificado"** → digita código → ✅ "Certificado válido" |

### 6.4 Acesso negado para Coletor
| Passo | Ação | Resultado Esperado |
|-------|------|-------------------|
| 1 | Login **Coletor** → tentar acessar `/historico` (URL direta) | ❌ Redirecionado ou erro 403: *"Acesso restrito a estabelecimentos"* |

---

## ✅ CHECKLIST DE ENTREGA

| Cenário | Critério | Status | Observação |
|---------|----------|--------|------------|
| **US1/US2** | Agendamento válido (Venda/Troca) | ✅ Aprovado | 18 testes service + validações US2 |
| | Validação data passado | ✅ Aprovado | `createSchedule_WithPastDate_ThrowsException`, `createSchedule_WithTodayButPastTime_ThrowsException` |
| | Validação volume ≤ 0 | ✅ Aprovado | `createSchedule_WithZeroVolume_ThrowsException`, `createSchedule_WithNegativeVolume_ThrowsException` |
| **US3** | Status transicionam corretamente | ✅ Aprovado | 14 testes transição PENDING→ASSIGNED→EN_ROUTE→IN_PROGRESS→COMPLETED/CANCELLED |
| | Notificações aparecem | ✅ Aprovado | `verify(notificationService).notifySchedule*` em todos testes transição |
| **US4** | Coletor vê coletas na região | ✅ Aprovado | `getSchedulesForCollector_ReturnsAvailablePendingSchedulesInRegion` |
| | Filtros data/região funcionam | ✅ Aprovado | `FiltersByDate`, `FiltersByCityTrim`, `AppliesDateAndRegionFilters` |
| | Aceite atualiza status | ✅ Aprovado | `acceptSchedule_AssignsUnclaimedScheduleUnderWriteLock`, `acceptSchedule_WithExchangeType_MaintainsSaleType` |
| **US5** | Pesagem obrigatória | ✅ Aprovado | `createRecord_StoresActualVolumeAndLeavesSchedulePendingConfirmation`, `completeSchedule_WithoutRecord_ThrowsException` |
| | Divergência >20% flag + notif | ✅ Aprovado | Testado: 130L vs 100L estimado = 30% disparado |
| | Confirmação com código | ✅ Aprovado | `confirmCollection_CompletesScheduleAfterValidConfirmation`, `confirmCollection_RejectsInvalidCode`, `confirmCollection_OnlyOwningEstablishmentCanConfirm` |
| | Bloqueio edição pós-conclusão | ✅ Aprovado | `updateAndDelete_RejectCompletedCollection` |
| **Cancelamento** | Estabelecimento cancela com motivo | ✅ Aprovado | `cancelSchedule_Establishment_OwnPoint_MoreThan2Hours_Success` |
| | Coletor cancela com justificativa | ✅ Aprovado | `cancelSchedule_Collector_OwnSchedule_AnyTime_Success`, `cancelSchedule_Collector_WithoutReason_ThrowsException` |
| | Regra 2h (configurável) | ✅ Aprovado | `cancelSchedule_Establishment_LessThan2Hours_ThrowsException`, `cancelSchedule_Establishment_Exactly2HoursBefore_Success`, `cancelSchedule_Establishment_WithCustomCancellationHours` |
| **US7** | Histórico com filtro período | ✅ Aprovado | `getRecordsByEstablishmentAndDateRange_ReturnsHistory`, `getRecordsByEstablishmentAndDateRange_EmptyWhenNoRecords` |
| | Total acumulado correto | ✅ Aprovado | `getTotalVolumeByEstablishmentAndPeriod_ReturnsAccumulatedVolume`, `getTotalVolumeByEstablishmentAndPeriod_ZeroWhenNoRecords` |
| | PDF comprovante com código | ⚠️ Parcial | Endpoint `/api/records/{id}/certificate` implementado; geração PDF pendente (iText/OpenPDF) |
| | Acesso restrito (Coletor) | ✅ Aprovado | `getRecordsByEstablishmentAndDateRange_InvalidRole_ThrowsException`, `getTotalVolumeByEstablishmentAndPeriod_InvalidRole_ThrowsException` |
