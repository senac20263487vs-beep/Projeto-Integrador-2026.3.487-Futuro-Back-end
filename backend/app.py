import os, io, csv, datetime as dt, functools
from pathlib import Path
from flask import Flask, request, jsonify, send_from_directory, Response
from flask_sqlalchemy import SQLAlchemy
from sqlalchemy import text
from flask_cors import CORS
from werkzeug.security import generate_password_hash, check_password_hash
from dotenv import load_dotenv
import jwt, pandas as pd

BASE = Path(__file__).resolve().parent
FRONT = BASE.parent / 'frontend'
load_dotenv(BASE / '.env')
db = SQLAlchemy()

class User(db.Model):
    id=db.Column(db.Integer,primary_key=True)
    name=db.Column(db.String(120),nullable=False)
    email=db.Column(db.String(160),unique=True,nullable=False)
    password_hash=db.Column(db.String(300),nullable=False)
    role=db.Column(db.String(30),default='funcionario')
    active=db.Column(db.Boolean,default=True)

class EmployeeDetail(db.Model):
    user_id=db.Column(db.Integer,db.ForeignKey('user.id'),primary_key=True)
    phone=db.Column(db.String(30),default='')
    job=db.Column(db.String(100),default='')
    sector=db.Column(db.String(100),default='')
    admission=db.Column(db.String(10),default='')
    status=db.Column(db.String(20),default='Ativo')

class Product(db.Model):
    id=db.Column(db.Integer,primary_key=True)
    code=db.Column(db.String(80),unique=True,nullable=False)
    name=db.Column(db.String(180),nullable=False)
    brand=db.Column(db.String(100),default='')
    supplier=db.Column(db.String(150),default='')
    price=db.Column(db.Float,default=0)
    stock=db.Column(db.Integer,default=0)
    minimum=db.Column(db.Integer,default=15)
    expiry=db.Column(db.String(10),default='')
    active=db.Column(db.Boolean,default=True)

class Sale(db.Model):
    id=db.Column(db.Integer,primary_key=True)
    product_id=db.Column(db.Integer,db.ForeignKey('product.id'),nullable=False)
    quantity=db.Column(db.Integer,nullable=False)
    unit_price=db.Column(db.Float,nullable=False)
    created_at=db.Column(db.DateTime,default=dt.datetime.utcnow)

class Supply(db.Model):
    id=db.Column(db.Integer,primary_key=True)
    name=db.Column(db.String(160),nullable=False)
    quantity=db.Column(db.Integer,default=0)
    unit=db.Column(db.String(30),default='un')

class Promotion(db.Model):
    id=db.Column(db.Integer,primary_key=True)
    product_id=db.Column(db.Integer,db.ForeignKey('product.id'),nullable=False)
    discount=db.Column(db.Float,nullable=False)
    start=db.Column(db.String(10),nullable=False)
    end=db.Column(db.String(10),nullable=False)

def product_json(p):
    return {k:getattr(p,k) for k in ('id','code','name','brand','supplier','price','stock','minimum','expiry','active')}

def user_json(u):
    detail=db.session.get(EmployeeDetail,u.id)
    result={'id':u.id,'name':u.name,'email':u.email,'role':u.role,'active':u.active}
    if detail:
        result.update(phone=detail.phone,job=detail.job,sector=detail.sector,admission=detail.admission,status=detail.status)
    else:
        result.update(phone='',job='',sector='',admission='',status='Ativo' if u.active else 'Inativo')
    return result

def json_error(message,status=400):return jsonify({'error':message}),status

def create_app(test_config=None):
    app=Flask(__name__,static_folder=None)
    database_url = os.getenv('DATABASE_URL', '').strip()
    if not database_url:
        if os.getenv('RENDER') == 'true' and not (test_config or {}).get('TESTING'):
            raise RuntimeError('Configure DATABASE_URL no Render')
        database_url = f'sqlite:///{BASE / "sao_joao.db"}'
    if database_url.startswith('postgres://'):
        database_url = database_url.replace('postgres://', 'postgresql+psycopg://', 1)
    elif database_url.startswith('postgresql://'):
        database_url = database_url.replace('postgresql://', 'postgresql+psycopg://', 1)
    app.config['SQLALCHEMY_DATABASE_URI'] = database_url
    app.config['SQLALCHEMY_ENGINE_OPTIONS'] = {'pool_pre_ping': True}
    app.config['SQLALCHEMY_TRACK_MODIFICATIONS']=False
    if test_config: app.config.update(test_config)
    key=os.getenv('JWT_SECRET','')
    if len(key)<32 and not app.config.get('TESTING'): raise RuntimeError('Configure JWT_SECRET com no mínimo 32 caracteres no ambiente ou backend/.env')
    db.init_app(app)
    CORS(app,resources={r'/api/*':{'origins':os.getenv('CORS_ORIGIN','http://localhost:5000').split(',')}})

    def token(u):
        return jwt.encode({'sub':str(u.id),'stage':'access','exp':dt.datetime.now(dt.timezone.utc)+dt.timedelta(hours=2)},key or 'test-secret'*4,algorithm='HS256')
    def guard(admin=False):
        def outer(fn):
            @functools.wraps(fn)
            def inner(*args,**kwargs):
                auth=request.headers.get('Authorization','')
                if not auth.startswith('Bearer '):return json_error('Token ausente',401)
                try:
                    payload=jwt.decode(auth[7:],key or 'test-secret'*4,algorithms=['HS256'])
                    if payload.get('stage')!='access':raise ValueError()
                    u=db.session.get(User,int(payload['sub']))
                    if not u or not u.active:raise ValueError()
                except Exception:return json_error('Token inválido ou expirado',401)
                if admin and u.role!='admin':return json_error('Acesso restrito ao administrador',403)
                return fn(u,*args,**kwargs)
            return inner
        return outer
    def payload():return request.get_json(silent=True) or {}
    def positive_int(value):
        try:
            x=int(value)
            return x if x>0 else None
        except (TypeError,ValueError):return None

    with app.app_context():
        db.create_all()
        if not User.query.first():
            email=os.getenv('ADMIN_EMAIL','').strip().lower()
            password=os.getenv('ADMIN_PASSWORD','')
            if email and len(password)>=12:
                db.session.add(User(name='Administrador',email=email,password_hash=generate_password_hash(password),role='admin'))
                db.session.commit()

    @app.get('/')
    def index():return send_from_directory(FRONT,'dashboard.html')
    @app.get('/dashboard.html')
    def dashboard_page():return send_from_directory(FRONT,'dashboard.html')
    @app.get('/<path:name>')
    def assets(name):
        if name not in ('app.js','style.css','cadastro.html','cadastro.css','cadastro.js','controle.html','controle.css','controle.js','estoque.html','estoque.css','estoque.js','shared-api.js'):return json_error('Arquivo não encontrado',404)
        return send_from_directory(FRONT,name)
    @app.get('/api/health')
    def health():
        try:
            db.session.execute(text('SELECT 1'))
            return jsonify(status='ok',database=db.engine.dialect.name,app='Supermercado São João')
        except Exception:
            db.session.rollback()
            app.logger.exception('Falha na verificação do banco')
            return jsonify(status='error',database='unavailable'),503

    @app.post('/api/auth/login')
    def login():
        data=payload(); u=User.query.filter_by(email=str(data.get('email','')).strip().lower()).first()
        if not u or not u.active or not check_password_hash(u.password_hash,str(data.get('password',''))):return json_error('Credenciais inválidas',401)
        return jsonify(token=token(u),user=user_json(u))

    @app.get('/api/me')
    @guard()
    def me(u):return jsonify(user_json(u))
    @app.patch('/api/me')
    @guard()
    def edit_me(u):
        d=payload()
        if not isinstance(d, dict):return json_error('Dados inválidos',400)
        name=str(d.get('name',u.name)).strip()
        email=str(d.get('email',u.email)).strip().lower()
        if not name or len(name)>120:return json_error('Informe um nome válido (até 120 caracteres)',400)
        if not email or len(email)>160 or '@' not in email:return json_error('Informe um e-mail válido',400)
        existing=User.query.filter_by(email=email).first()
        if existing and existing.id!=u.id:return json_error('E-mail já cadastrado',409)
        phone=str(d.get('phone',user_json(u).get('phone',''))).strip()
        if len(phone)>30:return json_error('Telefone deve ter até 30 caracteres',400)
        password=d.get('password')
        if password:
            if not isinstance(password,str) or len(password)<12:return json_error('Senha deve ter pelo menos 12 caracteres',400)
            if not check_password_hash(u.password_hash,str(d.get('current_password',''))):return json_error('Senha atual incorreta',403)
            u.password_hash=generate_password_hash(password)
        u.name=name
        u.email=email
        detail=db.session.get(EmployeeDetail,u.id)
        if detail is None:
            detail=EmployeeDetail(user_id=u.id)
            db.session.add(detail)
        detail.phone=phone
        db.session.commit()
        return jsonify(user=user_json(u))

    @app.get('/api/products')
    @guard()
    def products(u):
        q=request.args.get('q','').strip()
        query=Product.query.filter_by(active=True)
        if q:query=query.filter(db.or_(Product.name.ilike(f'%{q}%'),Product.code.ilike(f'%{q}%'),Product.brand.ilike(f'%{q}%')))
        return jsonify([product_json(p) for p in query.order_by(Product.id).limit(1000)])
    def normalize_expiry(value):
        if not value:return ''
        value=str(value).strip()
        for fmt in ('%Y-%m-%d','%d/%m/%Y'):
            try:return dt.datetime.strptime(value,fmt).date().isoformat()
            except ValueError:pass
        raise ValueError('Validade inválida; use AAAA-MM-DD ou DD/MM/AAAA')

    @app.post('/api/products')
    @guard(admin=True)
    def create_product(u):
        d=payload()
        if not d.get('name') or not d.get('code'):return json_error('Nome e código são obrigatórios')
        if Product.query.filter_by(code=str(d['code'])).first():return json_error('Código já cadastrado',409)
        try:
            price=float(d.get('price',0));stock=int(d.get('stock',0));minimum=int(d.get('minimum',15))
            if min(price,stock,minimum)<0:raise ValueError()
        except (ValueError,TypeError):return json_error('Preço ou estoque inválido')
        try: expiry_date=normalize_expiry(d.get('expiry',''))
        except ValueError as exc:return json_error(str(exc))
        p=Product(code=str(d['code']).strip(),name=str(d['name']).strip(),brand=str(d.get('brand','')),supplier=str(d.get('supplier','')),price=price,stock=stock,minimum=minimum,expiry=expiry_date)
        db.session.add(p);db.session.commit();return jsonify(product_json(p)),201
    @app.patch('/api/products/<int:pid>')
    @guard(admin=True)
    def update_product(u,pid):
        p=db.session.get(Product,pid)
        if not p:return json_error('Produto não encontrado',404)
        d=payload()
        if 'code' in d:
            new_code=str(d['code']).strip()
            if not new_code:return json_error('Código inválido')
            duplicate=Product.query.filter_by(code=new_code).first()
            if duplicate and duplicate.id!=pid:return json_error('Código já cadastrado',409)
            p.code=new_code
        for k in ('name','brand','supplier'):
            if k in d:setattr(p,k,str(d[k]))
        if 'expiry' in d:
            try:p.expiry=normalize_expiry(d['expiry'])
            except ValueError as exc:return json_error(str(exc))
        try:
            for k in ('price','stock','minimum'):
                if k in d:
                    value=float(d[k]) if k=='price' else int(d[k])
                    if value<0:raise ValueError()
                    setattr(p,k,value)
        except (TypeError,ValueError):return json_error('Valores inválidos')
        if 'active' in d:p.active=bool(d['active'])
        db.session.commit();return jsonify(product_json(p))
    @app.get('/api/products/barcode/<code>')
    @guard()
    def barcode(u,code):
        p=Product.query.filter_by(code=code,active=True).first()
        return jsonify(product_json(p)) if p else json_error('Código não encontrado',404)

    @app.post('/api/sales')
    @guard()
    def sell(u):
        d=payload();pid=positive_int(d.get('product_id'));quantity=positive_int(d.get('quantity'))
        if not pid or not quantity:return json_error('Produto e quantidade válidos são obrigatórios')
        try:
            # UPDATE condicional impede saldo negativo mesmo com requisições concorrentes.
            changed=Product.query.filter(Product.id==pid,Product.active.is_(True),Product.stock>=quantity).update({Product.stock:Product.stock-quantity},synchronize_session=False)
            if not changed:db.session.rollback();return json_error('Produto inexistente ou estoque insuficiente',409)
            p=db.session.get(Product,pid)
            s=Sale(product_id=pid,quantity=quantity,unit_price=p.price)
            db.session.add(s);db.session.commit()
            return jsonify(id=s.id,total=round(quantity*s.unit_price,2),remaining_stock=p.stock),201
        except Exception:
            db.session.rollback();raise

    @app.get('/api/dashboard')
    @guard()
    def dashboard(u):
        ps=Product.query.filter_by(active=True).all()
        sales=db.session.query(Sale.product_id,db.func.sum(Sale.quantity).label('qty'),db.func.sum(Sale.quantity*Sale.unit_price).label('revenue')).group_by(Sale.product_id).all()
        quantities={pid:int(qty) for pid,qty,_ in sales}
        top=sorted(ps,key=lambda p:quantities.get(p.id,0),reverse=True)[:5]
        return jsonify(products=len(ps),stock=sum(p.stock for p in ps),stock_value=round(sum(p.price*p.stock for p in ps),2),sales_total=round(sum(float(r or 0) for _,_,r in sales),2),low_stock=[product_json(p) for p in ps if p.stock<=p.minimum],top_sold=[{'name':p.name,'sold':quantities.get(p.id,0)} for p in top])
    @app.get('/api/demands')
    @guard()
    def demands(u):
        rows=db.session.query(Product.name,db.func.sum(Sale.quantity).label('sold')).join(Sale,Sale.product_id==Product.id).group_by(Product.id, Product.name).order_by(db.desc('sold')).all()
        return jsonify([{'name':name,'sold':int(sold)} for name,sold in rows])
    @app.get('/api/alerts')
    @guard()
    def alerts(u):return jsonify([product_json(p) for p in Product.query.filter(Product.active.is_(True),Product.stock<=Product.minimum).all()])
    @app.get('/api/expiry')
    @guard()
    def expiry(u):
        """Produtos ativos com data de validade, incluindo os não vencidos."""
        result=[]
        for p in Product.query.filter_by(active=True):
            try:
                value=(p.expiry or '').strip()
                try: date=dt.datetime.strptime(value,'%Y-%m-%d').date()
                except ValueError: date=dt.datetime.strptime(value,'%d/%m/%Y').date()
                result.append({**product_json(p),'days_left':(date-dt.date.today()).days,'expiry_iso':date.isoformat()})
            except (ValueError,TypeError):
                pass
        return jsonify(sorted(result,key=lambda p:p['days_left']))

    @app.route('/api/employees',methods=['GET','POST'])
    @guard(admin=True)
    def employees(u):
        if request.method=='GET':return jsonify([user_json(x) for x in User.query.order_by(User.id)])
        d=payload();email=str(d.get('email','')).strip().lower();password=str(d.get('password',''))
        if not email or len(password)<12 or not d.get('name'):return json_error('Nome, e-mail e senha de 12 caracteres são obrigatórios')
        if User.query.filter_by(email=email).first():return json_error('E-mail já cadastrado',409)
        emp=User(name=str(d['name']),email=email,password_hash=generate_password_hash(password),role='funcionario')
        db.session.add(emp);db.session.flush()
        detail=EmployeeDetail(user_id=emp.id,phone=str(d.get('phone','')),job=str(d.get('job','')),sector=str(d.get('sector','')),admission=str(d.get('admission','')),status=str(d.get('status','Ativo')))
        db.session.add(detail);db.session.commit();return jsonify(user_json(emp)),201
    @app.patch('/api/employees/<int:eid>')
    @guard(admin=True)
    def employee_update(u,eid):
        emp=db.session.get(User,eid)
        if not emp:return json_error('Funcionário não encontrado',404)
        d=payload()
        if 'name' in d:emp.name=str(d['name']).strip()
        if 'active' in d:
            if emp.id==u.id and not d['active']:return json_error('Não é possível desativar a própria conta')
            emp.active=bool(d['active'])
        detail=db.session.get(EmployeeDetail,eid)
        if detail is None:
            detail=EmployeeDetail(user_id=eid);db.session.add(detail)
        for field in ('phone','job','sector','admission','status'):
            if field in d:setattr(detail,field,str(d[field]))
        if 'status' in d:
            if emp.id==u.id and d['status']=='Inativo':return json_error('Não é possível desativar a própria conta')
            emp.active=d['status']!='Inativo'
        if 'email' in d:
            email=str(d['email']).strip().lower()
            if not email:return json_error('E-mail inválido')
            other=User.query.filter_by(email=email).first()
            if other and other.id!=eid:return json_error('E-mail já cadastrado',409)
            emp.email=email
        db.session.commit();return jsonify(user_json(emp))

    @app.route('/api/supplies',methods=['GET','POST'])
    @guard()
    def supplies(u):
        if request.method=='GET':return jsonify([{'id':x.id,'name':x.name,'quantity':x.quantity,'unit':x.unit} for x in Supply.query.all()])
        if u.role!='admin':return json_error('Acesso restrito',403)
        d=payload()
        try:qty=int(d.get('quantity',0));assert qty>=0 and d.get('name')
        except (ValueError,TypeError,AssertionError):return json_error('Insumo inválido')
        x=Supply(name=str(d['name']),quantity=qty,unit=str(d.get('unit','un')))
        db.session.add(x);db.session.commit();return jsonify(id=x.id),201
    @app.route('/api/promotions',methods=['GET','POST'])
    @guard()
    def promotions(u):
        if request.method=='GET':return jsonify([{'id':x.id,'product_id':x.product_id,'discount':x.discount,'start':x.start,'end':x.end} for x in Promotion.query.all()])
        if u.role!='admin':return json_error('Acesso restrito',403)
        d=payload()
        try:discount=float(d['discount']);pid=int(d['product_id']);assert 0<discount<=100 and db.session.get(Product,pid)
        except (KeyError,ValueError,TypeError,AssertionError):return json_error('Promoção inválida')
        x=Promotion(product_id=pid,discount=discount,start=str(d.get('start','')),end=str(d.get('end','')))
        db.session.add(x);db.session.commit();return jsonify(id=x.id),201

    @app.get('/api/reports')
    @guard(admin=True)
    def reports(u):
        rows=[{'produto':p.name,'codigo':p.code,'estoque':p.stock,'preco':p.price,'valor_estoque':p.stock*p.price} for p in Product.query.filter_by(active=True)]
        frame=pd.DataFrame(rows,columns=['produto','codigo','estoque','preco','valor_estoque'])
        return jsonify(total_produtos=len(frame),total_unidades=int(frame['estoque'].sum()),valor_estoque=round(float(frame['valor_estoque'].sum()),2),produtos=rows)
    @app.get('/api/reports/csv')
    @guard(admin=True)
    def report_csv(u):
        output=io.StringIO();writer=csv.writer(output);writer.writerow(['Código','Produto','Marca','Preço','Estoque','Validade'])
        for p in Product.query.filter_by(active=True):writer.writerow([p.code,p.name,p.brand,p.price,p.stock,p.expiry])
        return Response('\ufeff'+output.getvalue(),mimetype='text/csv; charset=utf-8',headers={'Content-Disposition':'attachment; filename=relatorio_produtos.csv'})
    return app

if __name__=='__main__':
    create_app().run(host='0.0.0.0' if os.getenv('RENDER') == 'true' else '127.0.0.1',port=int(os.getenv('PORT','5000')),debug=False)
