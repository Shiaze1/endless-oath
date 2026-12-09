from PIL import Image,ImageDraw
from pathlib import Path
import numpy as np, json, hashlib, shutil
from scipy.ndimage import label, binary_dilation
root=Path(__file__).resolve().parent.parent; source=root/'referencias/darion_prancha_HD.png'; im=Image.open(source).convert('RGB')
# Coordinates calibrated against 1408x1056 reference view, applied to original.
rx=im.width/1408; ry=im.height/1056
# crop x1,y1,x2,y2; anchor x,y (ground) in reference coordinates
sets={
'idle': [(365,35,481,177,437,175),(482,35,595,177,550,175),(596,35,705,177,657,175),(706,35,808,177,763,175),(809,35,921,177,870,175)],
'walk':[(935,35,1057,177,1005,175),(1058,35,1170,177,1125,175),(1172,35,1284,177,1232,175),(1285,35,1408,177,1344,175)],
'run':[(360,237,487,363,433,361),(488,237,617,363,549,361),(618,237,746,363,682,361),(747,237,884,363,808,361)],
'attack':[(897,241,1048,366,980,364),(1049,241,1226,366,1132,364),(1227,241,1408,366,1303,364)],
'dodge':[(350,415,516,537,438,535),(520,415,704,537,625,535),(710,415,890,537,795,535)],
'block':[(925,415,1059,537,990,535),(1060,415,1217,537,1135,535),(1218,415,1390,537,1302,535)],
'hurt':[(1040,606,1160,762,1109,760),(1161,606,1275,762,1221,760),(1276,606,1408,762,1339,760)],
'death':[(14,836,185,990,104,988),(188,836,396,990,282,988),(399,836,620,990,489,988),(621,836,944,990,727,988)],
}
abilities=[(0,595,228,769,105,765),(229,595,409,769,308,765),(410,595,601,769,505,765),(602,587,779,777,678,757),(780,587,1039,777,902,763)]
W,H=384,224; PX,PY=144,184
# Keep scale common across all poses; target the median idle height near 140 art px.
# Remove saturated chroma, discard tiny disconnected noise, reduce magenta spill at edges.
def raw(spec):
 x1,y1,x2,y2,ax,ay=spec; box=tuple(round(v*s) for v,s in zip((x1,y1,x2,y2),(rx,ry,rx,ry))); a=np.array(im.crop(box)).astype(np.int16); r,g,b=a.transpose(2,0,1); key=(r>155)&(b>155)&(g<105)&(r-g>85)&(b-g>85); alpha=~key
 # remove isolated specks, retain effects above 4 pixels
 lab,n=label(alpha,np.ones((3,3),int)); counts=np.bincount(lab.ravel()); keep=counts>=5;keep[0]=False;alpha=keep[lab]
 # eliminate saturated magenta edge spill, not red fabric.
 edge=alpha & binary_dilation(~alpha,iterations=1); spill=edge&(r>120)&(b>120)&(g<90)&(b-g>70)&(r-g>70);alpha[spill]=False
 out=np.dstack((a.astype('uint8'),(alpha*255).astype('uint8')));out[~alpha]=0
 return Image.fromarray(out,'RGBA'),((ax*rx-box[0]),(ay*ry-box[1]))
heights=[raw(s)[0].getbbox()[3]-raw(s)[0].getbbox()[1] for s in sets['idle']]; scale=140/float(np.median(heights)); print('idle source heights',heights,'scale',scale)
def place(spec):
 fr,anchor=raw(spec); fr=fr.resize((round(fr.width*scale),round(fr.height*scale)),Image.Resampling.NEAREST); x=round(PX-anchor[0]*scale);y=round(PY-anchor[1]*scale); bb=fr.getbbox(); assert bb and 0<=x+bb[0] and x+bb[2]<=W and 0<=y+bb[1] and y+bb[3]<=H,(spec,bb,x,y); out=Image.new('RGBA',(W,H));out.alpha_composite(fr,(x,y))
 if spec in abilities[:4]:
  a=np.array(out); lab,n=label(a[:,:,3]>0,np.ones((3,3),int)); counts=np.bincount(lab.ravel()); counts[0]=0; main=counts.argmax(); idx=abilities.index(spec)
  for k in range(1,n+1):
   if k==main:continue
   yy,xx=np.where(lab==k)
   if not len(xx):continue
   if (idx==0 and xx.min()>=260) or (idx==1 and xx.min()>=219 and yy.min()>=130) or (idx==2 and xx.min()>=205 and yy.min()>=115) or (idx==3 and xx.min()>=235):a[lab==k]=0
  out=Image.fromarray(a,'RGBA')
 return out
# The abilities row contains FIVE distinct skills, not an eight-frame sequence.
# Candidate generic skill uses preparation, slash and recovery from actual source poses.
sets['skill']=[sets['attack'][0],sets['attack'][1],abilities[0],sets['attack'][2]]
rows=['idle','walk','run','attack','shoot','cast','skill','block','dodge','hurt','death']; fps={'idle':6,'walk':8,'run':10,'attack':9,'skill':10,'block':8,'dodge':10,'hurt':10,'death':6};atlas=Image.new('RGBA',(W*8,H*11)); animations={}; framesdir=root/'public/assets/characters/heroes/darion_extras/frames';framesdir.mkdir(parents=True,exist_ok=True)
allframes={}
for row,name in enumerate(rows):
 if name not in sets:continue
 frames=[place(s) for s in sets[name]];allframes[name]=frames;animations[name]={'row':row,'frames':len(frames),'fps':fps[name],'loop':name in ('idle','walk','run')}
 for i,fr in enumerate(frames):
  atlas.alpha_composite(fr,(i*W,row*H));fr.save(framesdir/f'{name}_{i:02}.png')
extra=root/'public/assets/characters/heroes/darion_extras';
for i,s in enumerate(abilities):place(s).save(extra/f'skill_pose_{i+1:02}.png')
# Portrait retains original illustrated frame; full body is transparent, not used in combat.
im.crop(tuple(round(v*s) for v,s in zip((1014,805,1211,1014),(rx,ry,rx,ry)))).save(extra/'portrait.png')
full,_=raw((0,0,353,550,178,530));full.save(extra/'fullbody_concept.png')
p=root/'public/assets/characters/heroes/darion.png';atlas.save(p,optimize=True);sha=hashlib.sha256(p.read_bytes()).hexdigest(); m={'id':'hero.warrior','label':'Dárion — Cavaleiro','kind':'hero','target':'warrior','status':'candidate','file':'assets/characters/heroes/darion.png','sha256':sha,'frameWidth':W,'frameHeight':H,'columns':8,'rows':11,'pivot':{'x':PX,'y':PY},'facing':'right','bodyHeight':140,'animations':animations,'notes':'Atlas HD candidato extraído da prancha aprovada; recortes manuais. Skill genérica com poses reaproveitadas; cinco poses especiais separadas. Revisar movimento e sombras residuais.'}; (root/'integracao/darion.manifest.json').write_text(json.dumps(m,ensure_ascii=False,indent=2))
# TypeScript slot body valid with existing CharacterSheetDef. No overwriting the whole config.
(root/'integracao/darion.slot.ts.txt').write_text(json.dumps(m,ensure_ascii=False,indent=2)+',\n')
# preview contact sheet, cropped around the visible frames at display scale.
pv=Image.new('RGB',(8*192+120,11*124),'#211b2a');d=ImageDraw.Draw(pv)
for r,n in enumerate(rows):
 d.text((8,r*124+12),n,fill='white');
 for c,fr in enumerate(allframes.get(n,[])):
  sm=fr.resize((192,112),Image.Resampling.NEAREST); x=120+c*192;y=r*124+4;d.rectangle((x,y,x+191,y+111),outline='#554457');d.line((x,y+92,x+191,y+92),fill='#424d42');pv.paste(sm,(x,y),sm)
pv.save(root/'preview/atlas_grade.png')
# GIF each animation with correct frame durations, background fixed.
for n,frames in allframes.items():
 pics=[]
 for fr in frames:
  bg=Image.new('RGBA',(W,H),'#211b2a');bg.alpha_composite(fr);pics.append(bg.convert('RGB'))
 pics[0].save(root/'preview'/f'{n}.gif',save_all=True,append_images=pics[1:],duration=round(1000/fps[n]),loop=0,disposal=2)
# verify occupancy and scale; no hidden filler frames.
assert atlas.size==(3072,2464)
for r,n in enumerate(rows):
 for c in range(8):
  tile=atlas.crop((c*W,r*H,(c+1)*W,(r+1)*H)); assert bool(tile.getbbox())==(c<len(allframes.get(n,[])))
print('frames',sum(x['frames'] for x in animations.values()),'SHA',sha)
print('idle output heights',[f.getbbox()[3]-f.getbbox()[1] for f in allframes['idle']])
