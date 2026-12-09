import os
import subprocess
import tempfile
import unittest
from pathlib import Path
from backup_bundle import pack, unpack, digest


class BackupTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory()
        cls.root = Path(cls.temp.name)
        cls.home = cls.root / 'keys'; cls.home.mkdir(mode=0o700)
        subprocess.run(['gpg','--homedir',str(cls.home),'--batch','--passphrase','','--quick-generate-key','VOCK Fixture <fixture@example.invalid>','rsa2048','encr','1d'], check=True, capture_output=True)
        keys = subprocess.check_output(['gpg','--homedir',str(cls.home),'--batch','--with-colons','--list-keys'], stderr=subprocess.DEVNULL).decode()
        cls.fpr = next(line.split(':')[9] for line in keys.splitlines() if line.startswith('fpr:'))
        cls.source = cls.root/'source'; cls.source.mkdir(); (cls.source/'media').mkdir()
        (cls.source/'database.dump').write_bytes(b'PGDMP synthetic test only')
        cls.name = 'a'*64; (cls.source/'media'/cls.name).write_bytes(b'synthetic media')
        cls.bundle = cls.root/'fixture.gpg'; cls.sha = pack(cls.source,cls.bundle,cls.home,cls.fpr)

    @classmethod
    def tearDownClass(cls):
        subprocess.run(['gpgconf','--homedir',str(cls.home),'--kill','all'],capture_output=True)
        cls.temp.cleanup()

    def test_roundtrip(self):
        d=self.root/'restored'; unpack(self.bundle,d,self.home,self.sha)
        for n in ['database.dump','media/'+self.name]:
            self.assertEqual((d/n).read_bytes(),(self.source/n).read_bytes())
        self.assertEqual(d.stat().st_mode & 0o777,0o700)
        self.assertEqual((d/'database.dump').stat().st_mode & 0o777,0o600)

    def test_no_overwrite_bundle(self):
        with self.assertRaises(FileExistsError): pack(self.source,self.bundle,self.home,self.fpr)
        self.assertEqual(digest(self.bundle),self.sha)

    def test_no_overwrite_restore(self):
        d=self.root/'existing'; d.mkdir(); (d/'keep').write_text('keep')
        with self.assertRaises(FileExistsError): unpack(self.bundle,d,self.home,self.sha)
        self.assertEqual((d/'keep').read_text(),'keep')

    def test_wrong_checksum(self):
        d=self.root/'wrong'; self.assertRaises(ValueError,unpack,self.bundle,d,self.home,'0'*64); self.assertFalse(d.exists())

    def test_corrupt_ciphertext(self):
        p=self.root/'corrupt.gpg'; b=bytearray(self.bundle.read_bytes()); b[-20]^=1; p.write_bytes(b)
        d=self.root/'corrupt'; self.assertRaises(Exception,unpack,p,d,self.home,digest(p)); self.assertFalse(d.exists())

    def test_reject_symlink(self):
        p=self.source/'media'/('b'*64); p.symlink_to(self.source/'database.dump')
        try: self.assertRaises(ValueError,pack,self.source,self.root/'symlink.gpg',self.home,self.fpr)
        finally: p.unlink()

    def test_wrong_recipient(self):
        self.assertRaises(ValueError,pack,self.source,self.root/'badkey.gpg',self.home,'bad')

    def test_wrong_dump(self):
        p=self.source/'database.dump'; original=p.read_bytes(); p.write_bytes(b'not a dump')
        try: self.assertRaises(ValueError,pack,self.source,self.root/'bad.gpg',self.home,self.fpr)
        finally: p.write_bytes(original)


if __name__ == '__main__': unittest.main()
