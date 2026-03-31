#!/usr/bin/env node
/**
 * build.mjs — Build Claude Code from source
 *
 * Usage: node scripts/build.mjs
 *
 * To edit:
 *   1. Modify files in src/
 *   2. Run: node scripts/build.mjs
 *   3. Test: node dist/cli.js -p "hello"
 */
import { readdir, readFile, writeFile, mkdir, cp, rm, stat } from 'node:fs/promises'
import { join, dirname } from 'node:path'
import { execSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = join(__dirname, '..')
const VERSION = '2.1.88'
const BUILD = join(ROOT, 'build-src')
const ENTRY = join(BUILD, 'entry.ts')
const OUT_FILE = join(ROOT, 'dist', 'cli.js')

async function* walk(dir) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name)
    if (e.isDirectory() && e.name !== 'node_modules') yield* walk(p)
    else yield p
  }
}
async function exists(p) { try { await stat(p); return true } catch { return false } }

// ══════════════════════════════════════════════════════════════════════════════
// PHASE 1: Copy source
// ══════════════════════════════════════════════════════════════════════════════

await rm(BUILD, { recursive: true, force: true })
await mkdir(BUILD, { recursive: true })
await cp(join(ROOT, 'src'), join(BUILD, 'src'), { recursive: true })
console.log('✅ Phase 1: Copied src/ → build-src/')

// ══════════════════════════════════════════════════════════════════════════════
// PHASE 2: Transform source (feature() → false, MACRO → literals)
// ══════════════════════════════════════════════════════════════════════════════

let transformCount = 0

// Sort by key length descending to avoid partial replacements (e.g. MACRO.VERSION inside MACRO.VERSION_CHANGELOG)
const MACROS = Object.entries({
  'MACRO.FEEDBACK_CHANNEL_URL': `'https://github.com/anthropics/claude-code/issues'`,
  'MACRO.ISSUES_EXPLAINER_URL': `'https://github.com/anthropics/claude-code/issues/new/choose'`,
  'MACRO.VERSION_CHANGELOG': `''`,
  'MACRO.NATIVE_PACKAGE_URL': `'@anthropic-ai/claude-code'`,
  'MACRO.BUILD_TIME': `''`,
  'MACRO.FEEDBACK_CHANNEL': `'https://github.com/anthropics/claude-code/issues'`,
  'MACRO.ISSUES_EXPLAINER': `'https://github.com/anthropics/claude-code/issues/new/choose'`,
  'MACRO.VERSION': `'${VERSION}'`,
  'MACRO.PACKAGE_URL': `'@anthropic-ai/claude-code'`,
}).sort((a, b) => b[0].length - a[0].length)

for await (const file of walk(join(BUILD, 'src'))) {
  if (!file.match(/\.[tj]sx?$/)) continue

  let src = await readFile(file, 'utf8')
  let changed = false

  // 2a. feature('X') → false (single-line)
  if (/\bfeature\s*\(\s*['"][A-Z_]+['"]\s*\)/.test(src)) {
    src = src.replace(/\bfeature\s*\(\s*['"][A-Z_]+['"]\s*\)/g, 'false')
    changed = true
  }

  // 2a2. feature(\n  'X',\n) → false (multiline)
  if (/feature\s*\(\s*\n\s*['"][A-Z_]+['"]/.test(src)) {
    src = src.replace(/feature\s*\(\s*\n\s*['"][A-Z_]+['"],?\s*\n\s*\)/g, 'false')
    changed = true
  }

  // 2b. MACRO.X → literals
  for (const [k, v] of MACROS) {
    if (src.includes(k)) { src = src.replaceAll(k, v); changed = true }
  }

  // 2c. Remove bun:bundle import
  if (src.includes("from 'bun:bundle'") || src.includes('from "bun:bundle"')) {
    src = src.replace(/import\s*\{\s*feature\s*\}\s*from\s*['"]bun:bundle['"];?\n?/g, '// feature() replaced\n')
    changed = true
  }

  // 2d. Remove type-only import of global.d.ts
  if (src.includes("import '../global.d.ts'") || src.includes("import './global.d.ts'")) {
    src = src.replace(/import\s*['"][.\/]*global\.d\.ts['"];?\n?/g, '')
    changed = true
  }

  if (changed) { await writeFile(file, src, 'utf8'); transformCount++ }
}
console.log(`✅ Phase 2: Transformed ${transformCount} files`)

// ══════════════════════════════════════════════════════════════════════════════
// PHASE 2.5: Fix known issues in source
// ══════════════════════════════════════════════════════════════════════════════

// Fix invalid commander short flag -d2e
const mainFile = join(BUILD, 'src', 'main.tsx')
if (await exists(mainFile)) {
  let main = await readFile(mainFile, 'utf8')
  if (main.includes("'-d2e, --debug-to-stderr'")) {
    main = main.replaceAll("'-d2e, --debug-to-stderr'", "'--debug-to-stderr'")
    await writeFile(mainFile, main, 'utf8')
    console.log('✅ Phase 2.5: Fixed -d2e option')
  }
}

// Remove stub .js files that shadow existing .ts files
for await (const file of walk(join(BUILD, 'src'))) {
  if (!file.endsWith('.js')) continue
  const tsFile = file.replace(/\.js$/, '.ts')
  if (await exists(tsFile)) {
    await rm(file)
  }
}

// ══════════════════════════════════════════════════════════════════════════════
// PHASE 3: Entry wrapper + tsconfig override
// ══════════════════════════════════════════════════════════════════════════════

await writeFile(ENTRY, `// Claude Code v${VERSION} entry\nimport './src/entrypoints/cli.tsx'\n`, 'utf8')
await writeFile(join(BUILD, 'tsconfig.json'), JSON.stringify({
  compilerOptions: {
    target: 'ES2022', module: 'ESNext', moduleResolution: 'bundler',
    esModuleInterop: true, allowSyntheticDefaultImports: true,
    strict: false, skipLibCheck: true, jsx: 'react-jsx',
    outDir: 'dist', rootDir: 'src', baseUrl: '.',
    paths: { 'src/*': ['src/*'] },
    types: ['node'], lib: ['ES2022', 'DOM'],
    allowImportingTsExtensions: false, noEmit: false
  },
  include: ['src/**/*'],
  exclude: ['node_modules', 'dist']
}, null, 2), 'utf8')
console.log('✅ Phase 3: Entry + tsconfig')

// ══════════════════════════════════════════════════════════════════════════════
// PHASE 3.5: Create stubs for missing modules
// ══════════════════════════════════════════════════════════════════════════════

console.log('🔍 Phase 3.5: Creating stubs for missing modules...')

const seen = new Set()
const allMissingImports = []

for (let round = 0; round < 20; round++) {
  const extArgs = [...seen].map(e => `--external:${e}`).join(' ')
  let output = ''
  try {
    execSync([
      'npx esbuild', `"${ENTRY}"`, '--bundle', '--platform=node', '--target=node18',
      '--format=esm', `--outfile="${OUT_FILE}"`,
      '--external:bun:*', extArgs,
      '--allow-overwrite', '--log-level=error',
      '--tsconfig=' + join(BUILD, 'tsconfig.json'),
      '--loader:.md=text', '--loader:.txt=text',
    ].join(' '), { cwd: BUILD, stdio: ['pipe', 'pipe', 'pipe'], shell: true })
    break
  } catch (e) {
    output = (e.stderr?.toString() || '') + (e.stdout?.toString() || '')
  }

  const missingRe = /Could not resolve "([^"]+)"/g
  const missing = []
  let m
  while ((m = missingRe.exec(output)) !== null) {
    const mod = m[1]
    if (!mod.startsWith('node:') && !mod.startsWith('bun:') && !mod.startsWith('/')) missing.push(mod)
  }

  const newMissing = missing.filter(mod => !seen.has(mod))
  if (newMissing.length === 0) break

  for (const mod of newMissing) {
    seen.add(mod)
    const cleanMod = mod.replace(/^\.\//, '')
    for await (const file of walk(join(BUILD, 'src'))) {
      if (!file.match(/\.[tj]sx?$/)) continue
      try {
        const content = await readFile(file, 'utf8')
        if (content.includes(mod)) {
          const resolved = join(dirname(file), cleanMod).replace(/\\/g, '/')
          allMissingImports.push({ mod, resolvedPath: resolved })
        }
      } catch {}
    }
  }
  console.log(`   Round ${round + 1}: +${newMissing.length} (${seen.size} total)`)
}

let stubCount = 0
const stubbedMods = new Set()
const trulyExternal = new Set()

for (const { mod, resolvedPath } of allMissingImports) {
  if (await exists(resolvedPath) || await exists(resolvedPath.replace(/\.js$/, '.ts'))) {
    stubbedMods.add(mod) // stub already exists or .ts exists — don't externalize
    continue
  }
  // Create stub
  await mkdir(dirname(resolvedPath), { recursive: true }).catch(() => {})
  await writeFile(resolvedPath, '// auto-generated stub\n', 'utf8')
  stubbedMods.add(mod)
  stubCount++
}
// Modules we couldn't create stubs for → truly external
for (const mod of seen) {
  if (!stubbedMods.has(mod)) trulyExternal.add(mod)
}
console.log(`✅ Phase 3.5: Created ${stubCount} stubs, ${trulyExternal.size} truly external`)

// ══════════════════════════════════════════════════════════════════════════════
// PHASE 4: Bundle with esbuild
// ══════════════════════════════════════════════════════════════════════════════

console.log('\n🔨 Phase 4: Bundling...')
await mkdir(join(ROOT, 'dist'), { recursive: true })

const extArgs = [...trulyExternal].map(e => `--external:${e}`).join(' ')

try {
  execSync([
    'npx esbuild', `"${ENTRY}"`, '--bundle', '--platform=node', '--target=node18',
    '--format=esm', `--outfile="${OUT_FILE}"`,
    '--external:bun:*',
    '--external:@ant/*', '--external:modifiers-napi',
    extArgs,
    '--allow-overwrite', '--log-level=warning',
    '--tsconfig=' + join(BUILD, 'tsconfig.json'),
    '--loader:.md=text', '--loader:.txt=text',
  ].join(' '), { cwd: BUILD, stdio: ['pipe', 'pipe', 'pipe'], shell: true })
} catch (e) {
  const output = (e.stderr?.toString() || '') + (e.stdout?.toString() || '')
  console.error('❌ Build failed:')
  output.split('\n').filter(l => l.includes('ERROR')).slice(0, 10).forEach(l => console.error('  ' + l))
  process.exit(1)
}

// ══════════════════════════════════════════════════════════════════════════════
// PHASE 5: Post-process — patch __require to use createRequire
// ══════════════════════════════════════════════════════════════════════════════

console.log('🔧 Phase 5: Patching require shim...')
let code = await readFile(OUT_FILE, 'utf8')

code = code.replace(
  /var __require = \/\* @__PURE__ \*\/ \(\(x9\) => [\s\S]*?throw Error\('Dynamic require of "' \+ x9 \+ '" is not supported'\);\n\}\);/,
  `import { createRequire as __createRequire } from "node:module";\nvar __require = __createRequire(import.meta.url);`
)

// Add shebang
code = '#!/usr/bin/env node\n' + code

await writeFile(OUT_FILE, code)
console.log(`\n✅ Build succeeded! (${(code.length / 1024 / 1024).toFixed(1)}MB)`)
console.log(`   Output: ${OUT_FILE}`)
console.log(`\n   To test:`)
console.log(`   node ${OUT_FILE} -p "hello"`)
