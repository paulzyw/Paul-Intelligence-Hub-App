import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const readWorkspaceFile = (relPath: string): string =>
  fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');

test('RevOSApp container dynamically expands to max-w-none when in console and full width is active', () => {
  const revosAppSrc = readWorkspaceFile('src/apps/revos/RevOSApp.tsx');

  // Verify location is inspected in RevOSApp
  assert.match(revosAppSrc, /const isConsole = location\.pathname\.includes\('\/product\/revos\/console'\);/);

  // Verify isConsoleFullWidth state is maintained and initialized from localStorage
  assert.match(revosAppSrc, /localStorage\.getItem\('revos_console_full_width'\)/);

  // Verify window event listener for 'revos-console-full-width'
  assert.match(revosAppSrc, /window\.addEventListener\('revos-console-full-width', handleWidthChange\)/);

  // Verify container conditionally applies max-w-none on showFullWidth
  assert.match(revosAppSrc, /showFullWidth\s*\?\s*"max-w-none px-2 sm:px-4 lg:px-6 my-2 sm:my-4"\s*:\s*"max-w-7xl mx-auto px-1\.5 sm:px-6 lg:px-8 my-3 sm:my-8 md:my-10"/);

  // Verify inner card adapts rounded borders smoothly
  assert.match(revosAppSrc, /showFullWidth\s*\?\s*"rounded-xl sm:rounded-2xl"\s*:\s*"rounded-2xl sm:rounded-3xl"/);
});

test('RevOSConsole provides responsive Full Width toggle and event dispatching', () => {
  const consoleSrc = readWorkspaceFile('src/pages/RevOSConsole.tsx');

  // Verify isFullWidth state and localStorage persistence
  assert.match(consoleSrc, /const \[isFullWidth, setIsFullWidth\] = useState<boolean>/);
  assert.match(consoleSrc, /localStorage\.setItem\('revos_console_full_width', String\(next\)\)/);

  // Verify custom event dispatching
  assert.match(consoleSrc, /window\.dispatchEvent\(new CustomEvent\('revos-console-full-width', \{ detail: next \}\)\)/);

  // Verify sync listener
  assert.match(consoleSrc, /window\.addEventListener\('revos-console-full-width', handleSync\)/);

  // Verify full-width container class application
  assert.match(consoleSrc, /isFullWidth \? 'w-full max-w-none px-2 sm:px-4 lg:px-6 py-4 sm:py-6' : 'max-w-7xl mx-auto px-2\.5 sm:px-6 lg:px-8 py-6 sm:py-8'/);

  // Verify button labels and active visual cues
  assert.match(consoleSrc, /Standard View/);
  assert.match(consoleSrc, /Full Width/);
  assert.match(consoleSrc, /border-accent bg-accent\/15 text-accent font-semibold/);
});
