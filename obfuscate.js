const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

console.log('Starting advanced obfuscation...');

// First run TypeScript compilation
console.log('1. Building TypeScript...');
execSync('npm run build', { stdio: 'inherit' });

// Obfuscate all JavaScript files in dist directory
const distDir = './dist';
const files = fs.readdirSync(distDir, { recursive: true });

files.forEach(file => {
    if (file.endsWith('.js') && !file.endsWith('.min.js')) {
        const filePath = path.join(distDir, file);
        const outputPath = path.join(distDir, file.replace('.js', '.min.js'));
        
        console.log(`2. Obfuscating ${file}...`);
        
        // Advanced obfuscation with Terser
        const command = `npx terser "${filePath}" --compress sequences=true,dead_code=true,conditionals=true,booleans=true,unused=true,if_return=true,join_vars=true,drop_console=true --mangle toplevel=true,reserved=['require','module','exports'] --output "${outputPath}"`;
        
        try {
            execSync(command, { stdio: 'pipe' });
            console.log(`   ✓ ${file} -> ${path.basename(outputPath)}`);
        } catch (error) {
            console.error(`   ✗ Failed to obfuscate ${file}`);
        }
    }
});

console.log('Obfuscation completed!');
console.log('Original code is now heavily minified and variable names are mangled.');