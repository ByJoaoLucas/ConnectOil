# Relatório - Issue #9: Admin não cria registro de coleta

## O que mudou

**Backend** (`backend/src/main/java/com/oilcollection/controller/CollectionRecordController.java:110`):
- Alterado `@PreAuthorize` do endpoint `POST /api/records` de `hasAnyRole('ADMIN', 'COLLECTOR')` para `hasRole('COLLECTOR')`. Agora apenas `COLLECTOR` pode criar registros de coleta.

**Frontend** (`frontend/src/app/records/page.tsx`):
- Adicionado import `useAuth` do AuthContext.
- Adicionada lógica para detectar se usuário é ADMIN (`const isAdmin = user?.role === 'ADMIN'`).
- Botão "Novo Registro" agora é ocultado quando o usuário tem role `ADMIN` (condicional `!isAdmin`).

**Testes Backend** (`backend/src/test/java/com/oilcollection/security/EndpointAuthorizationTest.java`):
- Adicionado teste `adminCannotCreateCollectionRecord()` que valida que ADMIN recebe 403 ao tentar criar registro de coleta.

**Testes Frontend** (`frontend/src/app/records/page.test.tsx`):
- Adicionado mock do `AuthContext` com `useAuth`.
- Adicionados mocks `mockCollectorUser` e `mockAdminUser`.
- Adicionada seção `describe('for COLLECTOR role')` com testes existentes.
- Adicionada seção `describe('for ADMIN role')` com 2 testes:
  1. `does not show "Novo Registro" button for ADMIN` - verifica que o botão não aparece
  2. `still shows records table for ADMIN` - verifica que a tabela de registros continua visível

## Como validar

1. Login como ADMIN → acessar `/records` → botão "Novo Registro" não aparece.
2. Login como ADMIN → tentar `POST /api/records` via API → retorna 403.
3. Login como COLLECTOR → botão aparece e criação funciona (403 apenas para ADMIN).
4. ADMIN continua podendo listar, ver, editar, excluir, verificar registros e ver certificado.

## Precisa de decisão humana

Não.