# Supermercado São João — versão integrada

## Executar no VS Code (PowerShell)

Abra a pasta do projeto, abra um terminal e execute:

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
```

Edite `backend/.env`: crie uma chave JWT aleatória com `python -c "import secrets; print(secrets.token_hex(32))"`, configure um e-mail e uma senha de administrador com pelo menos 12 caracteres. **Não publique o .env no GitHub.**

```powershell
python app.py
```

Abra http://127.0.0.1:5000/ no navegador. Não abra o HTML diretamente com Live Server.

## Observações

- O administrador inicial é criado somente quando o banco ainda não contém usuários. Alterar `ADMIN_PASSWORD` depois disso não altera a senha já cadastrada.
- Cadastre produtos na seção **Produtos** para que apareçam no **Caixa e PDV**.
- O banco padrão é SQLite, em `backend/sao_joao.db`. Um `DATABASE_URL` opcional pode apontar para outro banco compatível.
- Não há autenticação em dois fatores.
- Não substitua o banco de dados existente se quiser preservar os dados.
