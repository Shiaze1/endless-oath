from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import numpy as np, math, random, json, hashlib, shutil
from scipy.ndimage import label, binary_dilation
ROOT=Path(__file__).resolve().parents[1]; AS=ROOT/'public/assets/characters/heroes'; AS.mkdir(parents=True,exist_ok=True); PRE=ROOT/'preview'; PRE.mkdir(exist_ok=True)
REF=ROOT/'referencias/selene_original.png'; a=np.array(Image.open(REF).convert('RGB')).astype(np.int16)
r,g,b=a.transpose(2,0,1); green=(g>110)&(g>r*1.45+25)&(g>b*1.45+25); rgba=np.dstack((a.astype('uint8'),np.where(green,0,255).astype('uint8'))); rgba[green,:3]=0
# Remove green fringe only adjacent to chroma background; protect authored colors.
edge=binary_dilation(green,iterations=2)&~green
spill=edge&(g>np.maximum(r,b)+8)
rgba[spill,1]=np.maximum(r,b)[spill].astype('uint8')
im=Image.fromarray(rgba,'RGBA'); ys=[0,205,405,595,795,990,1218]; xs=[[0,228,440,654,864,1075,1292],[0,230,441,650,868,1085,1292],[0,220,431,651,865,1080,1292],[0,210,421,645,863,1084,1292],[0,214,424,634,850,1083,1292],[0,208,425,630,844,1053,1292]]
source=[]
for j in range(6):
 row=[]
 for i in range(6):
  c=im.crop((xs[j][i],ys[j],xs[j][i+1],ys[j+1])); arr=np.array(c); lab,n=label(arr[:,:,3]>0); sizes=np.bincount(lab.ravel()); bad=(sizes<5); bad[0]=False; arr[bad[lab]]=0; c=Image.fromarray(arr); box=c.getbbox(); assert box; row.append(c.crop(box))
 source.append(row)
# One fixed scale for all poses. Foot anchor estimated from lower silhouette; not a per-frame size normalization.
scale=140/source[0][0].height
extra=AS/'selene_extras'; (extra/'frames').mkdir(parents=True,exist_ok=True)
source[0][0].save(extra/'fullbody.png'); head=source[0][0].crop((int(source[0][0].width*.25),0,int(source[0][0].width*.78),int(source[0][0].height*.46))); head.save(extra/'portrait.png')
def fit(c,dead=False):
 c=c.resize((round(c.width*scale),round(c.height*scale)),Image.Resampling.NEAREST); a=np.array(c); yy,xx=np.where(a[:,:,3]>0); low=xx[yy>=max(0,c.height-18)]; fx=int(np.median(low)) if len(low) else c.width//2
 if dead: fx=int(c.width*.30)
 out=Image.new('RGBA',(384,224)); x=144-fx; y=184-c.height; assert x>=0 and y>=0 and x+c.width<=384; out.alpha_composite(c,(x,y));return out
clips={'idle':(0,6,[(0,i) for i in range(6)]),'walk':(1,8,[(1,i) for i in range(6)]),'run':(2,10,[(2,i) for i in range(6)]),'attack':(3,10,[(3,i) for i in range(6)]),'cast':(5,10,[(3,i) for i in range(6)]),'skill':(6,10,[(3,i) for i in [0,1,2,3,4,5]]),'block':(7,8,[(4,i) for i in range(3)]),'dodge':(8,10,[(4,i) for i in [3,4,5]]),'hurt':(9,8,[(5,i) for i in [0,1,2]]),'death':(10,7,[(5,i) for i in range(6)])}
atlas=Image.new('RGBA',(3072,2464)); anim={}
for name,(row,fps,indices) in clips.items():
 frames=[]
 for i,(r,c) in enumerate(indices):
  f=fit(source[r][c],name=='death' and i>=3); atlas.alpha_composite(f,(i*384,row*224)); f.save(extra/'frames'/f'{name}_{i:02}.png'); frames.append(f)
 anim[name]={'row':row,'frames':len(frames),'fps':fps,'loop':name in ('idle','walk','run')}
 def bg(f):
  z=Image.new('RGBA',f.size,'#171321'); z.alpha_composite(f);return z.convert('RGB')
 gs=[bg(f) for f in frames];gs[0].save(PRE/f'selene_{name}.gif',save_all=True,append_images=gs[1:],duration=round(1000/fps),loop=0,disposal=2)
atlas.save(AS/'selene.png')
manifest={'id':'hero.mage','label':'Selene — A Arquivista do Vazio','kind':'hero','target':'mage','status':'candidate','file':'assets/characters/heroes/selene.png','sha256':hashlib.sha256((AS/'selene.png').read_bytes()).hexdigest(),'frameWidth':384,'frameHeight':224,'columns':8,'rows':11,'pivot':{'x':144,'y':184},'facing':'right','bodyHeight':140,'animations':anim,'notes':'Recortes de 36 poses de origem; ataque/cast/skill reutilizam a conjuração, hurt/death compartilham 3 poses. Bloqueio contém VFX na imagem. Validar pivô e movimento no jogo.'}
(ROOT/'integracao/selene.manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2))
# VFX drawn as original indexed-color pixel shapes. No gameplay code. 128x96 logical, doubled nearest to 256x192.
S=[('darion','corte_do_juramento','Corte do Juramento','slash','caster','attack'),('darion','bastiao_de_ferro','Bastião de Ferro','shield','caster','block'),('darion','investida_do_guardiao','Investida do Guardião','dash','caster','run'),('darion','retaliacao','Retaliação','cross','target','attack'),('darion','ultimo_juramento','Último Juramento','oath','caster','block'),('selene','fragmento_arcano','Fragmento Arcano','bolt','projectile','cast'),('selene','prisao_temporal','Prisão Temporal','clock','target','cast'),('selene','colapso_astral','Colapso Astral','vortex','target','cast'),('selene','barreira_do_veu','Barreira do Véu','dome','caster','block'),('selene','rasgo_da_realidade','Rasgo da Realidade','rift','target','cast'),('nyra','flecha_sombria','Flecha Sombria','arrow','projectile','shoot'),('nyra','chuva_de_sombras','Chuva de Sombras','rain','target','shoot'),('nyra','marca_do_cacador','Marca do Caçador','mark','target','shoot'),('nyra','explosao_abissal','Explosão Abissal','burst','target','shoot'),('nyra','passo_sombrio','Passo Sombrio','shadow','caster','dodge')]
P={'darion':['#492021','#a64825','#ed8d2d','#ffd46d','#fff4cc'],'selene':['#2b175d','#6640c8','#ac6dff','#65d9ff','#f1dfff'],'nyra':['#38102d','#841b51','#e14093','#ff83cc','#ffe2f5']}
W,H=128,96; CX,CY=64,52; N=12
def fx(hero,kind,k,phase):
 im=Image.new('RGBA',(W,H)); d=ImageDraw.Draw(im); p=P[hero]; t=k/(N-1); s=math.sin(math.pi*(k+1)/(N+1)); rng=random.Random(101+S.index(next(x for x in S if x[3]==kind))*31)
 def line(points,col,w=1): d.line([(round(x),round(y)) for x,y in points],fill=p[col],width=w)
 def poly(points,col): d.polygon([(round(x),round(y)) for x,y in points],fill=p[col])
 def ring(x,y,rx,ry,col,w=1,start=0,end=360):d.arc((round(x-rx),round(y-ry),round(x+rx),round(y+ry)),start,end,fill=p[col],width=w)
 def star(x,y,r,col=4):
  if r<=0:return
  poly([(x,y-r),(x+1,y-1),(x+r,y),(x+1,y+1),(x,y+r),(x-1,y+1),(x-r,y),(x-1,y-1)],col)
 def motes(count=17,rad=35):
  for i in range(count):
   ang=rng.random()*math.tau; v=rng.uniform(.2,1); rr=rad*v*(.25+t*.85); x=CX+math.cos(ang)*rr; y=CY+math.sin(ang)*rr*.65; star(x,y,max(1,round((1-t)*rng.randint(1,3))),2+i%3)
 def sigil(rx=30,ry=11):
  ring(CX,77,rx,ry,1,3);ring(CX,77,rx-3,ry-2,3,1);ring(CX,77,rx*.68,ry*.66,2,1)
  for i in range(8):
   a=i*math.tau/8+k*.06; x=CX+math.cos(a)*(rx-4); y=77+math.sin(a)*(ry-2);star(x,y,2,3)
 if phase=='sustain': s=.85+.15*math.sin(t*math.tau);t=(k+1)/N
 if kind=='slash':
  # tapered sword arc, sweeping clockwise with a separate inner bright edge
  ang=-1.8+t*2.7; span=1.35*s+.2; R=37; ox=58; oy=53
  for j in range(4):
   pts=[]
   for q in range(33):
    u=q/32; a=ang-span+u*span; rr=R-j*3+math.sin(u*math.pi)*2; pts.append((ox+math.cos(a)*rr,oy+math.sin(a)*rr))
   line(pts,j+1, max(1,3-j//2))
  star(*pts[-1],3,4);motes(12,44)
 elif kind=='shield':
  x=76; y=47; r=19+3*s; pts=[(x-r,y-r),(x,y-r-5),(x+r,y-r),(x+r-2,y+7),(x,y+r+5),(x-r+2,y+7),(x-r,y-r)];poly(pts,0);line(pts,2,4);line(pts,4,1);line([(x,y-r+4),(x,y+r-4)],3,3);line([(x-9,y-4),(x+9,y-4)],4,2);ring(x,y,28,29,1,2);motes(9,30)
 elif kind=='dash':
  for i in range(9):
   y=36+i*4; length=15+int(rng.random()*31*s);x=35+int(t*43)+rng.randint(-8,8);line([(x-length,y),(x,y)],1+i%3,1+i%2)
  poly([(80,34),(110,52),(80,70),(88,52)],2);line([(86,36),(110,52),(86,68)],4,2);ring(35,76,22,5,1,2)
 elif kind=='cross':
  r=12+31*t;line([(CX-r,CY-r*.7),(CX+r,CY+r*.7)],2,5);line([(CX+r,CY-r*.7),(CX-r,CY+r*.7)],2,5);line([(CX-r,CY-r*.7),(CX+r,CY+r*.7)],4,1);line([(CX+r,CY-r*.7),(CX-r,CY+r*.7)],4,1);ring(CX,CY,r,r*.75,3,2);star(CX,CY,9*s);motes(14,43)
 elif kind=='oath':
  sigil(37,12)
  for i in range(7):
   x=30+i*11; h=(22+int(rng.random()*30))*s;poly([(x-3,76),(x,76-h),(x+3,76)],2);line([(x,76),(x,76-h)],4,1);star(x,76-h,3,3)
  ring(CX,49,24,29,3,2,190,350);star(CX,32,9*s);motes(16,40)
 elif kind=='bolt':
  x=74;y=49+math.sin(t*math.tau)*2;poly([(x+22,y),(x+1,y-9),(x-15,y),(x+1,y+9)],1);poly([(x+20,y),(x+1,y-5),(x-9,y),(x+1,y+5)],3);line([(x-12,y),(x+19,y)],4,2)
  for i in range(6):line([(x-20-i*5,y+rng.randint(-8,8)),(x-9-i*5,y)],1+i%3,1)
  ring(x+1,y,12,13,2,1,int(t*360),int(t*360)+230);star(x+21,y,3)
 elif kind=='clock':
  r=23+3*s;ring(CX,CY,r,r,1,5);ring(CX,CY,r-2,r-2,3,1);ring(CX,CY,r+6,r+6,2,1,25,330)
  for i in range(12):
   a=i*math.tau/12;line([(CX+math.cos(a)*(r-6),CY+math.sin(a)*(r-6)),(CX+math.cos(a)*(r-2),CY+math.sin(a)*(r-2))],4,1)
  for a,L in [(t*math.tau,17),(t*.4*math.tau+1,12)]:line([(CX,CY),(CX+math.sin(a)*L,CY-math.cos(a)*L)],4,2)
  sigil(29,8);motes(9,38)
 elif kind=='vortex':
  for arm in range(4):
   for j in range(3):
    pts=[]
    for i in range(55):
     u=i/54; rr=(3+u*34)*s+j*2; a=u*4.5+arm*math.tau/4-t*5;pts.append((CX+rr*math.cos(a),CY+rr*math.sin(a)*.8))
    line(pts,1+j,2)
  star(CX,CY,8*s);motes(24,42)
 elif kind=='dome':
  sigil(34,9); ring(CX,74,34,52,1,5,180,360);ring(CX,74,33,51,3,2,180,360);ring(CX,74,30,48,4,1,180,360)
  for i in range(4):ring(CX,74,10+i*6,51,2,1,180,360)
  for yy in [43,58,69]:
   dx=34*math.sqrt(max(0,1-((yy-74)/52)**2));line([(CX-dx,yy),(CX+dx,yy)],1,1)
  motes(10,33)
 elif kind=='rift':
  rx=12+7*s;ry=30+5*s; d.ellipse((CX-rx,CY-ry,CX+rx,CY+ry),fill=p[0]);ring(CX,CY,rx,ry,2,4);ring(CX,CY,rx+5,ry+2,1,2);ring(CX,CY,rx-2,ry-2,4,1,40+k*20,260+k*20)
  for i in range(8):
   a=i*math.tau/8+t; x=CX+math.cos(a)*(rx+4);y=CY+math.sin(a)*(ry+4);line([(x,y),(x+math.cos(a)*9,y+math.sin(a)*9)],3,1);star(x,y,2)
  sigil(25,8)
 elif kind=='arrow':
  x=92; y=49;line([(x-62,y),(x,y)],1,5);line([(x-40,y),(x,y)],2,3);line([(x-30,y),(x,y)],4,1);poly([(x+10,y),(x-8,y-6),(x-4,y),(x-8,y+6)],3);line([(x+10,y),(x-8,y-6)],4,1);poly([(x-38,y),(x-50,y-5),(x-44,y),(x-50,y+5)],2);star(x+10,y,3)
 elif kind=='rain':
  for i in range(4):
   u=max(0,min(1,t*1.6-i*.12));x=38+i*17+(1-u)*19;y=13+u*60;line([(x+10,y-18),(x,y)],1,5);line([(x+10,y-18),(x,y)],3,2);poly([(x-3,y+6),(x-3,y-5),(x+3,y-2)],4);star(x,y,3 if u>.85 else 1,3)
  if t>.5:ring(CX,78,22*s+8,7,2,2)
 elif kind=='mark':
  r=15+5*s;ring(CX,CY,r,r,2,3);ring(CX,CY,r-4,r-4,4,1)
  for i in range(4):
   a=i*math.pi/2;line([(CX+math.cos(a)*(r-4),CY+math.sin(a)*(r-4)),(CX+math.cos(a)*(r+7),CY+math.sin(a)*(r+7))],3,2)
  poly([(CX,CY-6),(CX+5,CY),(CX,CY+6),(CX-5,CY)],4);motes(8,30)
 elif kind=='burst':
  sigil(15+26*t,8)
  for i in range(13):
   a=math.pi+i*math.pi/12;R=(15+24*rng.random())*s;x=CX+math.cos(a)*R;y=72+math.sin(a)*R*1.2;poly([(CX-3,73),(x,y),(CX+3,73)],1+i%3);line([(CX,73),(x,y)],3,1)
  star(CX,65,9*s);motes(26,45)
 elif kind=='shadow':
  for i in range(3):
   x=25+i*23+int(t*9); pts=[(x,26),(x+9,32),(x+14,47),(x+3,61),(x-9,56),(x-15,76),(x-21,76),(x-12,53),(x-15,44),(x-6,33)];poly(pts,0);line(pts+[pts[0]],1+i,2)
  for i in range(11):
   y=34+i*4;x=55+rng.randint(-14,22);line([(x-30*s,y),(x,y)],1+i%3,1)
  motes(11,40)
 # fade into nothing for one shots; persistent cycle has stable opacity.
 if phase=='oneshot':
  alpha=np.array(im.getchannel('A')); factor=min(1,(k+1)/2,(N-k)/3); im.putalpha(Image.fromarray((alpha*factor).astype('uint8')))
 return im.resize((256,192),Image.Resampling.NEAREST)
FX=ROOT/'public/assets/rpg/skills'; FX.mkdir(parents=True,exist_ok=True); records=[]
# persistent effects loop on gameplay state, never assume actual duration from animation.
persistent={'shield','oath','clock','dome','rift','mark','shadow'}
for hero,slug,name,kind,anchor,clip in S:
 path=FX/hero/slug;path.mkdir(parents=True,exist_ok=True);phase='sustain' if kind in persistent else 'oneshot';fs=[fx(hero,kind,i,phase) for i in range(N)];sheet=Image.new('RGBA',(256*N,192))
 for i,f in enumerate(fs):sheet.alpha_composite(f,(i*256,0)); (path/'frames').mkdir(exist_ok=True);f.save(path/'frames'/f'{i:02}.png')
 sheet.save(path/'vfx.png'); icon=fs[5].crop(fs[5].getbbox());icon.thumbnail((56,56),Image.Resampling.NEAREST); ic=Image.new('RGBA',(64,64));ic.alpha_composite(icon,((64-icon.width)//2,(64-icon.height)//2));ic.save(path/'icon.png')
 gs=[]
 for f in fs:
  back=Image.new('RGBA',f.size,'#15111e');back.alpha_composite(f);gs.append(back.convert('RGB'))
 gs[0].save(PRE/f'{hero}_{slug}.gif',save_all=True,append_images=gs[1:],duration=83,loop=0,disposal=2)
 records.append({'key':hero+'.'+slug,'hero':hero,'name':name,'asset':f'assets/rpg/skills/{hero}/{slug}/vfx.png','icon':f'assets/rpg/skills/{hero}/{slug}/icon.png','frameWidth':256,'frameHeight':192,'frames':N,'fps':12,'loop':phase=='sustain','anchor':anchor,'pivot':{'x':128,'y':104},'groundPivot':{'x':128,'y':154},'bodyClip':clip,'status':'candidate','sha256':hashlib.sha256((path/'vfx.png').read_bytes()).hexdigest()})
(ROOT/'integracao/skills-vfx.json').write_text(json.dumps(records,ensure_ascii=False,indent=2))
# sheets of all effects, actual PNGs (not an AI poster)
font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',17); title=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',24)
for hero in P:
 rec=[x for x in records if x['hero']==hero]; board=Image.new('RGB',(1200,615),'#171321');d=ImageDraw.Draw(board);d.text((20,15),hero.upper()+' — 5 habilidades / amostras de 6 dos 12 quadros',font=title,fill='#f4d69a')
 for j,r in enumerate(rec):
  d.text((20,70+j*105),r['name'],font=font,fill='#e7d9cc'); sheet=Image.open(ROOT/'public'/r['asset']);
  for i,k in enumerate([0,2,4,6,8,11]):
   f=sheet.crop((k*256,0,(k+1)*256,192)).resize((128,96),Image.Resampling.NEAREST);board.paste(f,(370+i*136,50+j*105),f)
 board.save(PRE/f'{hero}_habilidades.png')
# character board overview
board=Image.new('RGB',(1152,11*112+50),'#191520');d=ImageDraw.Draw(board);d.text((10,10),'SELENE — atlas HD | 384×224 por célula | pivô 144,184',font=title,fill='#e8d6f6');
for name,(row,fps,indices) in clips.items():
 d.text((5,55+row*112),name,font=font,fill='#e0c8a0')
 for i in range(len(indices)):
  f=atlas.crop((i*384,row*224,(i+1)*384,(row+1)*224)).resize((160,94),Image.Resampling.NEAREST);board.paste(f,(120+i*168,50+row*112),f)
board.save(PRE/'selene_grade.png')
print('Selene:',sum(a['frames'] for a in anim.values()),'células, 36 poses fonte; VFX:',len(records),N*len(records),'quadros')
