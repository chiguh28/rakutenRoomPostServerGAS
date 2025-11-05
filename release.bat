@echo off
echo Starting release process...

echo Running npm run obfuscate...
npm run obfuscate

echo Converting package.json for production...
node convert-package-json.js


echo Release process completed.
pause