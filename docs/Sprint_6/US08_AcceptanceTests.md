# US08 - Segurança - Testes de Aceitação

## Critérios de Aceitação (GWT)

### 1. Armazenamento Seguro de Senhas (BCrypt)
**Dado**: Usuário cria ou altera sua senha  
**Quando**: Sistema armazena a credencial  
**Então**: Deve armazená-la utilizando hash BCrypt, nunca em texto puro  

**Testes**: `AuthServiceTest.register_Collector_Success()` + `AuthServiceTest.changePassword_Success()`  
- Arquivo: `backend/src/test/java/com/oilcollection/service/AuthServiceTest.java:128, 262`  
- Verificação indireta: `passwordEncoder.encode()` chamado no registro e troca de senha

### 2. Autenticação em Rotas Protegidas (JWT)
**Dado**: Existe uma rota que exija autenticação  
**Quando**: Requisição realizada sem token válido  
**Então**: Sistema nega acesso ao recurso protegido  

**Testes**: `AuthServiceTest.refreshToken_InvalidToken_ThrowsException()`  
- Arquivo: `backend/src/test/java/com/oilcollection/service/AuthServiceTest.java:251`  
- Security Config: `../../backend/src/main/java/com/oilcollection/security/SecurityConfig.java`  
- JWT Filter: `../../backend/src/main/java/com/oilcollection/security/JwtAuthenticationFilter.java`

### 3. Autorização por Perfil (Role-Based Access Control)
**Dado**: Usuário autenticado com determinado perfil  
**Quando**: Tentar acessar tela/ação não permitida para esse perfil  
**Então**: Sistema nega acesso ou operação  

**Testes**: `AuthServiceTest.register_AdminRole_ThrowsInvalidRole()`, `AuthServiceTest.register_ClientRole_ThrowsInvalidRole()`, `AuthServiceTest.register_NullRole_ThrowsInvalidRole()`  
- Arquivo: `backend/src/test/java/com/oilcollection/service/AuthServiceTest.java:289, 303, 317`  
- Controller tests: `CollectionScheduleControllerTest` (endpoints por role)

### 4. Bloqueio Após 5 Tentativas Inválidas (Account Lockout)
**Dado**: Usuário tentando entrar em sua conta  
**Quando**: Realizar 5 tentativas de login inválidas  
**Então**: Sistema bloqueia temporariamente a conta por 15 min e informa sobre o bloqueio  

**Testes**: `AuthServiceTest.login_AccountLockedAfterMaxAttempts_ThrowsException()`  
- Arquivo: `backend/src/test/java/com/oilcollection/service/AuthServiceTest.java:453`  
- Config: `SystemConfigService.getAccountLockoutMaxAttempts()` (5), `getAccountLockoutDurationMinutes()` (15)

### 5. Conta Bloqueada - Login Rejeitado Sem Chamar AuthenticationManager
**Dado**: Conta já bloqueada (lockedUntil no futuro)  
**Quando**: Tentar fazer login  
**Então**: Lança ACCOUNT_LOCKED sem chamar authenticationManager  

**Testes**: `AuthServiceTest.login_AccountLocked_ThrowsExceptionWithoutCallingAuthManager()`  
- Arquivo: `backend/src/test/java/com/oilcollection/service/AuthServiceTest.java:505`  
- Verifica: `verify(authenticationManager, never()).authenticate(any())`

### 6. Bloqueio Expirado - Permite Login e Reseta Tentativas
**Dado**: Conta estava bloqueada mas lockout expirou (lockedUntil no passado)  
**Quando**: Tentar fazer login com credenciais válidas  
**Então**: Permite login e reseta failedLoginAttempts para 0  

**Testes**: `AuthServiceTest.login_ExpiredLockout_AllowsLogin()`  
- Arquivo: `backend/src/test/java/com/oilcollection/service/AuthServiceTest.java:524`

### 7. Login Bem-Sucedido Reseta Tentativas Falhas
**Dado**: Usuário com tentativas falhas anteriores (failedLoginAttempts > 0)  
**Quando**: Login bem-sucedido  
**Então**: failedLoginAttempts = 0, lockedUntil = null  

**Testes**: `AuthServiceTest.login_SuccessfulLogin_ResetsFailedAttempts()`  
- Arquivo: `backend/src/test/java/com/oilcollection/service/AuthServiceTest.java:481`

### 8. Auditoria de Login (Sucesso, Falha, Lockout)
**Dado**: Qualquer tentativa de login  
**Quando**: Login processado  
**Então**: AuditLog registrado com action, user, ip, userAgent, detalhes  

**Testes**: `AuthServiceTest.login_Success()` (LOGIN), `login_AccountLockedAfterMaxAttempts_ThrowsException()` (LOGIN_FAILED com account_locked), `login_AccountLocked_ThrowsExceptionWithoutCallingAuthManager()` (LOGIN_FAILED com account_locked)  
- Arquivo: `backend/src/test/java/com/oilcollection/service/AuthServiceTest.java:109, 453, 505`

### 9. Validação de Complexidade de Senha
**Dado**: Usuário definindo senha no registro  
**Quando**: Senha não atende requisitos (mín 8 chars, 1 maiúscula, 1 minúscula, 1 número, 1 especial)  
**Então**: Sistema rejeita com WEAK_PASSWORD  

**Testes**: `AuthServiceTest.register_WeakPassword_NoUppercase_ThrowsException()`, `NoLowercase`, `NoNumber`, `NoSpecialChar`, `TooShort`  
- Arquivo: `backend/src/test/java/com/oilcollection/service/AuthServiceTest.java:375-448`

### 10. Validação CPF/CNPJ e Unicidade
**Dado**: Registro de coletor/estabelecimento  
**Quando**: CPF/CNPJ inválido ou duplicado  
**Então**: INVALID_CPF / INVALID_CNPJ / CPF_ALREADY_EXISTS / CNPJ_ALREADY_EXISTS  

**Testes**: `AuthServiceTest.register_CollectorWithInvalidCpfFormat_ThrowsException()`, `register_EstablishmentWithInvalidCnpjFormat_ThrowsException()`, `register_CpfAlreadyExists_ThrowsException()`, `register_CnpjAlreadyExists_ThrowsException()`  
- Arquivo: `backend/src/test/java/com/oilcollection/service/AuthServiceTest.java:214, 224, 172, 183`

### 11. HTTPS Obrigatório (Infraestrutura)
**Dado**: Usuário acessa a plataforma  
**Quando**: Conexão estabelecida  
**Então**: Comunicação via HTTPS (configuração de infra/proxy reverso)  

**Testes**: Manual/Infra - Configuração nginx/Traefik com TLS, HSTS headers, Secure cookies

---

## Cobertura
- ✅ Backend Service Tests: 22 testes (AuthServiceTest - security)
- ⬜ Backend Controller Tests: A implementar
- ⬜ Frontend Tests: A implementar
- 🔴 HTTPS: Infraestrutura (nginx/Traefik + certificado TLS)
- 🔴 JWT Blacklist/Token Revocation: Não implementado