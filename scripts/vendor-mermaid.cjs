// Refresh the local browser copy after updating Mermaid.
const { copyFileSync, mkdirSync } = require('node:fs');
const { join } = require('node:path');
const root = join(__dirname, '..');
const dest = join(root, 'media', 'vendor');
mkdirSync(dest, { recursive: true });
copyFileSync(join(root, 'node_modules', 'mermaid', 'dist', 'mermaid.min.js'), join(dest, 'mermaid.min.js'));
copyFileSync(join(root, 'node_modules', 'mermaid', 'LICENSE'), join(dest, 'mermaid-LICENSE.txt'));
