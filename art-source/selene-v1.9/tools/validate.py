from pathlib import Path
from PIL import Image
import json, hashlib
r=Path(__file__).resolve().parents[1]; h=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
m=json.loads((r/'integracao/selene.manifest.json').read_text()); p=r/'public'/m['file']; assert h(p)==m['sha256']; im=Image.open(p); assert im.mode=='RGBA' and im.size==(3072,2464)
occupied={(v['row'],i) for v in m['animations'].values() for i in range(v['frames'])}
for y in range(11):
 for x in range(8):
  c=im.crop((x*384,y*224,(x+1)*384,(y+1)*224)); assert bool(c.getbbox())==((y,x) in occupied); assert c.getpixel((0,0))[3]==0
records=json.loads((r/'integracao/skills-vfx.json').read_text()); assert len(records)==15 and len({x['key'] for x in records})==15
for x in records:
 p=r/'public'/x['asset']; assert h(p)==x['sha256']; im=Image.open(p); assert im.mode=='RGBA' and im.size==(3072,192); icon=Image.open(r/'public'/x['icon']); assert icon.mode=='RGBA' and icon.size==(64,64) and icon.getbbox(); frames=[]
 for i in range(12):
  c=im.crop((256*i,0,256*(i+1),192)); assert c.getbbox(); f=Image.open(p.parent/'frames'/f'{i:02}.png'); assert f.tobytes()==c.tobytes();frames.append(c.tobytes())
 assert len(set(frames))>1
for hero in ('darion','nyra'):
 p=r/'opcional_atlas_anteriores'; m=json.loads((p/'integracao'/f'{hero}.manifest.json').read_text()); assert h(p/'public'/m['file'])==m['sha256']
print('OK: Selene, 51 células ocupadas, 37 vazias, RGBA, dimensões e hash; 15 VFX / 180 quadros, 15 ícones, frames iguais aos atlas; hashes de Dárion e Nyra anteriores preservados.')
