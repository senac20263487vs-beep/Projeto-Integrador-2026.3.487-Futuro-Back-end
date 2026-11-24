
import os
from getpass import getpass
from dotenv import load_dotenv
from werkzeug.security import generate_password_hash
from app import create_app, db, User

load_dotenv()

app = create_app()

with app.app_context():
    email = input("E-mail do administrador: ").strip().lower()
    usuario = User.query.filter_by(email=email, role="admin").first()

    if usuario is None:
        print("Administrador não encontrado no banco.")
    else:
        senha = getpass("Digite a nova senha: ")

        if len(senha) < 12:
            print("A senha precisa ter pelo menos 12 caracteres.")
        else:
            usuario.password_hash = generate_password_hash(senha)
            usuario.active = True
            db.session.commit()
            print("Senha atualizada com sucesso!")
