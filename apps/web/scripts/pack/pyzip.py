#!/usr/bin/env python3
"""Công cụ zip/unzip cho bước đóng gói (máy build không có `zip`): 
  pyzip.py extract <zip> <đích> <mẫu-fnmatch>...   giải nén các file khớp mẫu, bỏ phần thư mục cha (phẳng)
  pyzip.py pack <thư-mục> <zip> <tiền-tố>          nén cả cây thư mục (theo liên kết tượng trưng), file nằm dưới <tiền-tố>/
"""
import fnmatch, hashlib, os, stat, sys, zipfile

def extract(z, out, pats):
    os.makedirs(out, exist_ok=True)
    n = 0
    with zipfile.ZipFile(z) as f:
        for m in f.infolist():
            if m.is_dir():
                continue
            if any(fnmatch.fnmatch(m.filename, p) or fnmatch.fnmatch(os.path.basename(m.filename), p) for p in pats):
                with f.open(m) as src, open(os.path.join(out, os.path.basename(m.filename)), "wb") as dst:
                    while True:
                        b = src.read(1 << 20)
                        if not b: break
                        dst.write(b)
                n += 1
    print(f"extracted {n}")

def pack(src, z, prefix):
    cnt = 0
    with zipfile.ZipFile(z, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as f:
        for root, dirs, files in os.walk(src, followlinks=True):
            dirs.sort()
            for name in sorted(files):
                p = os.path.join(root, name)
                rel = os.path.relpath(p, src).replace(os.sep, "/")
                info = zipfile.ZipInfo.from_file(p, f"{prefix}/{rel}")
                info.compress_type = zipfile.ZIP_DEFLATED
                info.external_attr = (stat.S_IFREG | 0o644) << 16
                with open(p, "rb") as fh:
                    f.writestr(info, fh.read())
                cnt += 1
    h = hashlib.sha256()
    with open(z, "rb") as fh:
        for b in iter(lambda: fh.read(1 << 20), b""):
            h.update(b)
    print(f"packed {cnt} files sha256={h.hexdigest()} size={os.path.getsize(z)}")

if __name__ == "__main__":
    c = sys.argv[1]
    if c == "extract": extract(sys.argv[2], sys.argv[3], sys.argv[4:])
    elif c == "pack": pack(sys.argv[2], sys.argv[3], sys.argv[4])
    else: sys.exit("lệnh không hợp lệ")
