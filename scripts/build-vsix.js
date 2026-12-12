'use strict';

/**
 * Builds a .vsix without any external tooling (no vsce, no network):
 * stages an `extension/` folder plus the OPC manifest files and zips them with
 * the system `zip` binary.
 */

const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const projectRoot = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8'));

const INCLUDE = [
  'extension.js',
  'package.json',
  'package.nls.json',
  'package.nls.zh-cn.json',
  'README.md',
  'LICENSE',
  'lib',
  'l10n',
  'media',
  'docs',
];

const contentTypes = `<?xml version="1.0" encoding="utf-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="vsixmanifest" ContentType="text/xml"/>
  <Default Extension="json" ContentType="application/json"/>
  <Default Extension="js" ContentType="application/javascript"/>
  <Default Extension="md" ContentType="text/markdown"/>
  <Default Extension="svg" ContentType="image/svg+xml"/>
  <Default Extension="png" ContentType="image/png"/>
</Types>
`;

const manifest = `<?xml version="1.0" encoding="utf-8"?>
<PackageManifest Version="2.0.0" xmlns="http://schemas.microsoft.com/developer/vsx-schema/2011" xmlns:d="http://schemas.microsoft.com/developer/vsx-schema-design/2011">
  <Metadata>
    <Identity Language="en-US" Id="${pkg.name}" Version="${pkg.version}" Publisher="${pkg.publisher}" />
    <DisplayName>Rustlings Companion</DisplayName>
    <Description xml:space="preserve">Rustlings exercise tree, run-on-save, hints and reset inside VS Code.</Description>
    <Tags>rust,rustlings,exercise,learning</Tags>
    <Categories>Other,Education</Categories>
    <GalleryFlags>Public</GalleryFlags>
    <Properties>
      <Property Id="Microsoft.VisualStudio.Code.Engine" Value="${pkg.engines.vscode}" />
      <Property Id="Microsoft.VisualStudio.Code.ExtensionDependencies" Value="" />
      <Property Id="Microsoft.VisualStudio.Code.ExtensionPack" Value="" />
      <Property Id="Microsoft.VisualStudio.Code.ExtensionKind" Value="workspace" />
      <Property Id="Microsoft.VisualStudio.Code.LocalizedLanguages" Value="zh-cn" />
    </Properties>
  </Metadata>
  <Installation>
    <InstallationTarget Id="Microsoft.VisualStudio.Code" />
  </Installation>
  <Dependencies />
  <Assets>
    <Asset Type="Microsoft.VisualStudio.Code.Manifest" Path="extension/package.json" Addressable="true" />
    <Asset Type="Microsoft.VisualStudio.Services.Content.Details" Path="extension/README.md" Addressable="true" />
  </Assets>
</PackageManifest>
`;

function copyRecursive(source, target) {
  const stats = fs.statSync(source);
  if (stats.isDirectory()) {
    fs.mkdirSync(target, { recursive: true });
    for (const entry of fs.readdirSync(source)) copyRecursive(path.join(source, entry), path.join(target, entry));
    return;
  }
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(source, target);
}

function main() {
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'rustlings-companion-vsix.'));
  const extensionDir = path.join(stage, 'extension');
  fs.mkdirSync(extensionDir, { recursive: true });

  for (const item of INCLUDE) {
    const source = path.join(projectRoot, item);
    if (!fs.existsSync(source)) continue;
    copyRecursive(source, path.join(extensionDir, item));
  }

  fs.writeFileSync(path.join(stage, '[Content_Types].xml'), contentTypes);
  fs.writeFileSync(path.join(stage, 'extension.vsixmanifest'), manifest);

  const output = path.join(projectRoot, `${pkg.name}-${pkg.version}.vsix`);
  if (fs.existsSync(output)) fs.unlinkSync(output);

  execFileSync('zip', ['-r', '-X', '-q', output, '[Content_Types].xml', 'extension.vsixmanifest', 'extension'], {
    cwd: stage,
    stdio: 'inherit',
  });

  const size = (fs.statSync(output).size / 1024).toFixed(1);
  console.log(`built ${path.relative(process.cwd(), output)} (${size} KiB)`);
}

main();
