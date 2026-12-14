"""Build the portfolio from the real work albums supplied by the team."""
import json
from io import BytesIO
from reportlab import rl_config
rl_config.useA85 = False
from pathlib import Path
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor
from reportlab.lib.utils import ImageReader
from reportlab.platypus import Paragraph
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from PIL import Image
import shutil

ROOT = Path(__file__).resolve().parents[1]
COPY = json.loads((ROOT / 'src/i18n/pt-PT.json').read_text())
OUT = ROOT / 'output/pdf/concretdesign-portfolio.pdf'
OUT.parent.mkdir(parents=True, exist_ok=True)
pdfmetrics.registerFont(TTFont('BrandBody', '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'))
W, H = 842, 595
c = canvas.Canvas(str(OUT), pagesize=(W,H), pageCompression=1)
c.setTitle('ConcretDesign - Portefólio de trabalhos')
c.setAuthor('ConcretDesign')
BG, TEXT, GOLD = '#211f1c', '#f7f3f0', '#c18659'
def text(value,x,y,size=12,color=TEXT):
 c.setFillColor(HexColor(color));c.setFont('BrandBody',size);c.drawString(x,y,value)
def paragraph(value,x,y,width,size=12,color=TEXT):
 p=Paragraph(value, ParagraphStyle('copy',fontName='BrandBody',fontSize=size,leading=size*1.55,textColor=HexColor(color)))
 _,height=p.wrap(width,H);p.drawOn(c,x,y-height)
def base(number):
 c.setFillColor(HexColor(BG));c.rect(0,0,W,H,fill=1,stroke=0)
 text('CONCRET',40,553,18);text('DESIGN',128,553,18,GOLD)
 c.setStrokeColor(HexColor('#52483e'));c.line(40,533,802,533)
 text('FOTOGRAFIAS DE TRABALHOS REALIZADOS PELA CONCRETDESIGN',40,24,8,'#cec6bc')
 text(f'{number:02d} / 08',752,24,9,GOLD)
def photo(name,x,y,w,h):
 im=Image.open(ROOT / f'public/images/{name}.webp').convert('RGB')
 # Preserve the full photograph and its original aspect ratio.
 sw,sh=im.size;scale=min(w/sw,h/sh);dw,dh=sw*scale,sh*scale
 encoded=BytesIO();im.save(encoded,format="JPEG",quality=85,optimize=True);encoded.seek(0)
 c.drawImage(ImageReader(encoded),x+(w-dw)/2,y+(h-dh)/2,dw,dh)
items=json.loads((ROOT / 'src/data/work-albums.json').read_text())
base(1);photo(items[2]['image'],360,78,442,430)
text('REVESTIMENTOS DECORATIVOS',40,470,10,GOLD)
paragraph('Matéria, textura<br/>e identidade.',40,435,300,32)
paragraph(COPY['hero.text'],40,305,280,12)
paragraph('Portefólio de trabalhos<br/>Portugal Continental',40,200,280,12,GOLD)
paragraph('Fotografias fornecidas pela equipa. Materiais identificados nas legendas dos álbuns. Localização de cada álbum a confirmar.',40,145,285,9)
c.showPage()
for n,item in enumerate(items,2):
 base(n)
 photo(item['image'],40,112,230,396)
 others=[p for p in item['photos'] if p!=item['image']]
 photo(others[0],280,112,230,396)
 text(COPY[f"service.{item['service']}"].upper(),540,485,10,GOLD)
 paragraph(item['title'] or COPY['work.preparation'],540,455,260,23)
 paragraph(COPY[item['descriptionKey']],540,340,255,12)
 paragraph('Fale connosco sobre o seu projeto.',540,184,250,11)
 text('geral@concretdesign.pt',540,135,10)
 c.linkURL('mailto:geral@concretdesign.pt',(540,130,785,148),relative=0)
 text('WhatsApp: +351 963 445 555',540,111,10)
 c.linkURL('https://wa.me/351963445555',(540,106,790,125),relative=0)
 c.showPage()
c.save()
shutil.copyfile(OUT, ROOT / 'public/documents/concretdesign-portfolio.pdf')
print(OUT)
