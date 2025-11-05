const fs = require('fs');
const path = require('path');

function convertPackageJson() {
    const sourceFile = path.join(__dirname, 'package.json');
    const targetFile = path.join(__dirname, 'dist', 'package.json');

    try {
        // Read source package.json
        const packageData = JSON.parse(fs.readFileSync(sourceFile, 'utf8'));

        // Convert TypeScript references to JavaScript
        if (packageData.main === 'index.ts') {
            packageData.main = 'index.js';
        }

        if (packageData.scripts) {
            // Convert start script
            if (packageData.scripts.start === 'ts-node index.ts') {
                packageData.scripts.start = 'node index.js';
            }

            // Convert web script
            if (packageData.scripts.web === 'ts-node web-server.ts') {
                packageData.scripts.web = 'node web-server.js';
            }
        }

        // Ensure dist directory exists
        const distDir = path.dirname(targetFile);
        if (!fs.existsSync(distDir)) {
            fs.mkdirSync(distDir, { recursive: true });
        }

        // Write converted package.json to dist folder
        fs.writeFileSync(targetFile, JSON.stringify(packageData, null, 2));

        console.log('✓ package.json converted successfully');
        console.log(`  Source: ${sourceFile}`);
        console.log(`  Target: ${targetFile}`);

    } catch (error) {
        console.error('✗ Error converting package.json:', error.message);
        process.exit(1);
    }
}

convertPackageJson();