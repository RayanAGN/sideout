from PIL import Image
import sys
def row(fs,out,h=1500):
    im=[]
    for f,y in fs:
        i=Image.open('shots/'+f).convert('RGB'); im.append(i.crop((0,y,i.width,min(i.height,y+h))))
    o=Image.new('RGB',(sum(i.width+10 for i in im),h),'red');x=0
    for i in im:o.paste(i,(x,0));x+=i.width+10
    o.save('shots/'+out)
for f in sys.argv[1:]: print(f,Image.open('shots/'+f).size)
