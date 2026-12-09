"""Offline rehearsal backup bundle. No database connections, network or deletion of source data."""
import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import tarfile
import tempfile
from pathlib import Path

LIMIT = 2 * 1024**3
MAX_MANIFEST = 2 * 1024**2


def digest(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()


def valid_name(name):
    return name == 'database.dump' or re.fullmatch(r'media/[0-9a-f]{64}', name) is not None


def gpg(home, *args):
    return ['gpg', '--no-options', '--homedir', str(home), '--batch', '--no-tty', *args]


def pack(source, output, home, recipient):
    if not re.fullmatch(r'[A-Fa-f0-9]{40}', recipient):
        raise ValueError('Use independently verified full recipient fingerprint')
    source, output = source.resolve(), output.absolute()
    if output.is_relative_to(source):
        raise ValueError('Keep encrypted output outside snapshot directory')
    media = source / 'media'
    if media.is_symlink() or not media.is_dir():
        raise ValueError('Missing private media directory')
    paths = [source / 'database.dump', *sorted(media.iterdir())]
    entries, total = {}, 0
    for path in paths:
        name = path.relative_to(source).as_posix()
        if not valid_name(name) or path.is_symlink() or not path.is_file():
            raise ValueError('Unexpected snapshot entry')
        size = path.stat().st_size
        total += size
        if not size or total > LIMIT or len(entries) >= 10000:
            raise ValueError('Snapshot exceeds rehearsal bounds')
        entries[name] = {'size': size, 'sha256': digest(path)}
    with paths[0].open('rb') as f:
        if f.read(5) != b'PGDMP':
            raise ValueError('Expected PostgreSQL custom dump')
    manifest = json.dumps({'version': 1, 'files': entries}, sort_keys=True).encode()
    if len(manifest) > MAX_MANIFEST:
        raise ValueError('Manifest too large')
    import io
    with tempfile.TemporaryDirectory(dir=output.parent) as tmp:
        encrypted = Path(tmp) / 'bundle.gpg'
        with encrypted.open('xb') as out:
            proc = subprocess.Popen(gpg(home, '--trust-model', 'always', '--recipient', recipient, '--encrypt'), stdin=subprocess.PIPE, stdout=out, stderr=subprocess.DEVNULL)
            try:
                with tarfile.open(fileobj=proc.stdin, mode='w|') as tar:
                    info = tarfile.TarInfo('manifest.json'); info.size = len(manifest); info.mode = 0o600
                    tar.addfile(info, io.BytesIO(manifest))
                    for path in paths:
                        name = path.relative_to(source).as_posix()
                        info = tarfile.TarInfo(name); info.size = entries[name]['size']; info.mode = 0o600
                        with path.open('rb') as f:
                            tar.addfile(info, f)
                        if path.stat().st_size != info.size or digest(path) != entries[name]['sha256']:
                            raise ValueError('Snapshot changed during packaging')
                proc.stdin.close()
                if proc.wait() != 0:
                    raise ValueError('Encryption failed')
                out.flush(); os.fsync(out.fileno())
            finally:
                if proc.poll() is None:
                    proc.kill(); proc.wait()
                proc.stdin.close()
        os.chmod(encrypted, 0o600)
        os.link(encrypted, output)  # no overwrite, same filesystem
    return digest(output)


def unpack(bundle, dest, home, expected):
    if not re.fullmatch(r'[a-f0-9]{64}', expected) or digest(bundle) != expected:
        raise ValueError('Encrypted bundle does not match trusted checksum')
    dest.mkdir(mode=0o700)  # exclusive new directory; never restore over existing data
    try:
        (dest / 'media').mkdir(mode=0o700)
        proc = subprocess.Popen(gpg(home, '--decrypt', str(bundle.absolute())), stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
        try:
            with tarfile.open(fileobj=proc.stdout, mode='r|') as tar:
                first = tar.next()
                if not first or first.name != 'manifest.json' or not first.isfile() or first.size > MAX_MANIFEST:
                    raise ValueError('Invalid manifest')
                manifest = json.load(tar.extractfile(first))
                entries = manifest['files']
                if manifest['version'] != 1 or not isinstance(entries, dict) or 'database.dump' not in entries or len(entries) > 10000:
                    raise ValueError('Invalid manifest structure')
                for name, meta in entries.items():
                    if not valid_name(name) or type(meta['size']) is not int or meta['size'] < 1 or not re.fullmatch(r'[a-f0-9]{64}', meta['sha256']):
                        raise ValueError('Invalid manifest entry')
                if sum(m['size'] for m in entries.values()) > LIMIT:
                    raise ValueError('Restore exceeds rehearsal bounds')
                seen = set()
                while (member := tar.next()) is not None:
                    name = member.name
                    if name not in entries or name in seen or not member.isfile() or member.size != entries[name]['size']:
                        raise ValueError('Unexpected archive entry')
                    path = dest / name
                    with path.open('xb') as out:
                        os.chmod(path, 0o600)
                        shutil.copyfileobj(tar.extractfile(member), out, 1024*1024)
                    if path.stat().st_size != member.size or digest(path) != entries[name]['sha256']:
                        raise ValueError('Restored bytes do not match manifest')
                    seen.add(name)
                if seen != set(entries):
                    raise ValueError('Missing archive entry')
            # Drain to EOF so GPG verifies integrity, even after tar end markers.
            while proc.stdout.read(1024*1024):
                pass
            if proc.wait() != 0:
                raise ValueError('Decryption/integrity check failed')
            with (dest / 'database.dump').open('rb') as f:
                if f.read(5) != b'PGDMP':
                    raise ValueError('Invalid dump signature')
        finally:
            if proc.poll() is None:
                proc.kill(); proc.wait()
            proc.stdout.close()
    except BaseException:
        shutil.rmtree(dest)
        raise


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('mode', choices=['pack', 'unpack'])
    p.add_argument('source', type=Path); p.add_argument('destination', type=Path)
    p.add_argument('--keyring', required=True, type=Path)
    p.add_argument('--proof', required=True, help='Recipient fingerprint for pack; trusted encrypted SHA-256 for unpack')
    a = p.parse_args()
    if os.environ.get('VERCEL') or os.environ.get('CI'):
        p.error('Operator-only offline tool')
    os.umask(0o077)
    try:
        if a.mode == 'pack':
            print('Encrypted SHA-256:', pack(a.source, a.destination, a.keyring, a.proof))
        else:
            unpack(a.source, a.destination, a.keyring, a.proof)
            print('Offline bundle verified; no database restore performed.')
    except Exception:
        p.exit(1, 'Backup operation stopped. Inspect private inputs locally.\n')


if __name__ == '__main__':
    main()
