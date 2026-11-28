# Relatório - Issue #8: Admin não cria agendamento

## O que mudou

**Backend** (`backend/src/main/java/com/oilcollection/controller/CollectionScheduleController.java:171`):
- Removido `ADMIN` do `@PreAuthorize` do endpoint `POST /api/schedules`. Agora apenas `COLLECTOR` e `ESTABLISHMENT` podem criar agendamentos.

**Frontend** (`frontend/src/app/schedules/page.tsx:327-333`):
- Botão "Novo Agendamento" agora é ocultado quando o usuário tem role `ADMIN` (condicional `!isAdmin`).

**Testes Backend** (`backend/src/test/java/com/oilcollection/security/EndpointAuthorizationTest.java`):
- Adicionado teste `adminCannotCreateSchedule()` que valida que ADMIN recebe 403 ao tentar criar agendamento.

**Testes Frontend** (`frontend/src/app/schedules/page.test.tsx`):
- Adicionado mock `mockAdminUser`.
- Adicionada seção `describe('for ADMIN role')` com 2 testes:
  1. `does not show "Novo Agendamento" button for ADMIN` - verifica que o botão não aparece
  2. `still shows schedules table for ADMIN` - verifica que a tabela de agendamentos continua visível

## Como validar

1. Login como ADMIN → acessar `/schedules` → botão "Novo Agendamento" não aparece.
2. Login como ADMIN → tentar `POST /api/schedules` via API → retorna 403.
3. Login como COLLECTOR/ESTABLISHMENT → botão aparece e criação funciona (403 apenas para ADMIN).
4. ADMIN continua podendo listar, editar, atribuir, excluir agendamentos.

## Precisa de decisão humana

Não.