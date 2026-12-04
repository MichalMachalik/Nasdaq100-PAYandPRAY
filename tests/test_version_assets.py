"""Prevent stale browser caches from mixing different frontend releases."""
import tempfile
import unittest
from pathlib import Path

from scripts.version_assets import sync_assets


class AssetVersionTests(unittest.TestCase):
    def test_hashes_propagate_through_imports_and_html(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            frontend = root / 'frontend'
            frontend.mkdir()
            (root / 'index.html').write_text('<link href="./frontend/theme.css"><script src="./frontend/app.js"></script>')
            (frontend / 'theme.css').write_text('body { color: red; }')
            (frontend / 'app.js').write_text("import { amount } from './market.js';\nconsole.log(amount);\n")
            (frontend / 'market.js').write_text('export const amount = 1;\n')
            self.assertCountEqual(sync_assets(root), [Path('index.html'), Path('frontend/app.js')])
            self.assertEqual(sync_assets(root, check=True), [])
            original = (root / 'index.html').read_text()
            original_app = (frontend / 'app.js').read_text()
            (frontend / 'market.js').write_text('export const amount = 2;\n')
            with self.assertRaisesRegex(ValueError, 'Outdated static asset versions'):
                sync_assets(root, check=True)
            self.assertEqual((root / 'index.html').read_text(), original)
            self.assertCountEqual(sync_assets(root), [Path('index.html'), Path('frontend/app.js')])
            self.assertNotEqual((frontend / 'app.js').read_text(), original_app)
            self.assertNotEqual((root / 'index.html').read_text(), original)
            self.assertEqual(sync_assets(root, check=True), [])
            (frontend / 'theme.css').write_text('body { color: blue; }')
            self.assertEqual(sync_assets(root), [Path('index.html')])
            self.assertEqual(sync_assets(root, check=True), [])
