# Extract the trusted GitHub Pages artifact without following any links.
import pathlib, shutil, sys, tarfile
archive, dest = sys.argv[1:]
root = pathlib.Path(dest)
root.mkdir(parents=True, exist_ok=False)
seen = set(); total = 0; count = 0
with tarfile.open(archive, 'r:*') as tar:
    for member in tar:
        count += 1
        if count > 50000: raise ValueError('too many members')
        raw = member.name
        if raw.startswith('/') or '\\' in raw or '\n' in raw or '\r' in raw: raise ValueError('unsafe archive member')
        p = pathlib.PurePosixPath(raw)
        if '..' in p.parts: raise ValueError('path traversal')
        if not p.parts:
            if member.isdir(): continue
            raise ValueError('invalid root member')
        if member.isdir(): (root / p).mkdir(parents=True, exist_ok=True); continue
        if not member.isfile() or member.issparse(): raise ValueError('non-regular archive member')
        if p in seen: raise ValueError('duplicate archive member')
        seen.add(p); total += member.size
        if total > 1024**3: raise ValueError('artifact exceeds 1 GiB safety budget')
        target = root / p; target.parent.mkdir(parents=True, exist_ok=True)
        with tar.extractfile(member) as source, target.open('xb') as output: shutil.copyfileobj(source, output)
        if target.stat().st_size != member.size: raise ValueError('incomplete artifact member')
print(f'Extracted {len(seen)} regular public files, {total} bytes')
