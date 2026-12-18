import fs from 'node:fs';
import path from 'node:path';
import * as esbuild from 'esbuild';

export async function buildSelfContainedVeEdgeBundle(): Promise<string> {
  const entryPath = path.resolve(process.cwd(), 'supabase/functions/value-engineering/app.ts');

  const compactJsonPlugin: esbuild.Plugin = {
    name: 'compact-json',
    setup(build) {
      build.onLoad({ filter: /\.json$/ }, (args) => {
        const raw = fs.readFileSync(args.path, 'utf8');
        const compacted = JSON.stringify(JSON.parse(raw));
        return {
          contents: `export default ${compacted};`,
          loader: 'js',
        };
      });
    },
  };

  const result = await esbuild.build({
    entryPoints: [entryPath],
    bundle: true,
    write: false,
    platform: 'neutral',
    mainFields: ['module', 'main'],
    format: 'esm',
    target: 'es2022',
    plugins: [compactJsonPlugin],
    external: [
      'https://deno.land/*',
      'https://esm.sh/*',
      'npm:@google/genai',
    ],
    banner: {
      js: '// AUTO-GENERATED SINGLE-FILE DEPLOYABLE EDGE FUNCTION BUNDLE\n// Source: supabase/functions/value-engineering/app.ts + supabase/functions/_shared/ve-config/\n// Regenerate via: npx tsx scripts/bundle-ve-edge.ts\n',
    },
  });

  return result.outputFiles[0].text;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const outPath = path.resolve(process.cwd(), 'supabase/functions/value-engineering/index.ts');
  buildSelfContainedVeEdgeBundle()
    .then((bundled) => {
      fs.writeFileSync(outPath, bundled, 'utf8');
      const sizeKb = (Buffer.byteLength(bundled, 'utf8') / 1024).toFixed(1);
      console.log(`Bundled self-contained VE Edge Function -> ${path.relative(process.cwd(), outPath)} (${sizeKb} KB)`);
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
