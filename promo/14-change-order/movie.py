"""Convert the PNG stream from the local HTML renderer to RGB24."""
import io
import sys
from PIL import Image
source=sys.stdin.buffer
for i in range(int(sys.argv[1]) if len(sys.argv)>1 else 636):
    start=source.read(8)
    if start!=b'\x89PNG\r\n\x1a\n':
        raise ValueError(f'Missing PNG {i}')
    data=bytearray(start)
    while True:
        head=source.read(8)
        if len(head)!=8:raise EOFError
        data.extend(head)
        data.extend(source.read(4+int.from_bytes(head[:4],'big')))
        if head[4:]==b'IEND':break
    im=Image.open(io.BytesIO(data)).convert('RGB')
    assert im.size==(1080,1920)
    sys.stdout.buffer.write(im.tobytes())
