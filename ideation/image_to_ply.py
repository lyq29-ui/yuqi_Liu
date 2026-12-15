
from PIL import Image
import random

img = Image.open("bridge.webp").convert("RGB")

width = 512
height = 384

img = img.resize((width, height))

# 控制点云的整体大小
scale = 2

# 控制粒子的随机深度
depth = 0.02

with open("bridge.ply", "w") as f:

    f.write("ply\n")
    f.write("format ascii 1.0\n")
    f.write(f"element vertex {width * height}\n")

    f.write("property float x\n")
    f.write("property float y\n")
    f.write("property float z\n")

    f.write("property uchar red\n")
    f.write("property uchar green\n")
    f.write("property uchar blue\n")

    f.write("end_header\n")

    for y in range(height):
        for x in range(width):

            r, g, b = img.getpixel((x, y))

            px = (x - width / 2) / width * scale

            py = (height / 2 - y) / width * scale

            pz = random.uniform(-depth, depth)

            f.write(
                f"{px} {py} {pz} {r} {g} {b}\n"
            )

print("PLY 文件生成成功！")
