// Rebuilds google-apps-script/index.html = the app as ONE file for the public link
// (Apps Script HtmlService serves it). Run after any change to index.html / css / js:
//   node google-apps-script/bundle.js
// then paste the result into the Apps Script file "index.html" and redeploy (New version).
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const rd  = f => fs.readFileSync(path.join(root, f), 'utf8');
const b64 = f => 'data:image/png;base64,' + fs.readFileSync(path.join(root, f)).toString('base64');
let html = rd('index.html');
const css = rd('css/style.css'), js = rd('js/app.js');
if (/<\/script>/i.test(js.replace(/<\/script>/i, ''))) throw new Error('app.js contains </script>');
html = html.replace('<link rel="stylesheet" href="css/style.css">', '<style>\n' + css + '\n</style>');
html = html.replace('<script src="js/app.js"></script>', '<script>\n' + js + '\n</script>');
// small logo (224px high) keeps the file ~100 KB; the full one is 500+ KB
html = html.replace('src="assets/cate-logo.png"', 'src="' + b64('google-apps-script/cate-logo-sm.png') + '"');
html = html.replace('src="assets/atlas-copco-logo.png"', 'src="' + b64('assets/atlas-copco-logo.png') + '"');
html = html.replace('href="assets/favicon.png"', 'href="' + b64('assets/favicon.png') + '"');
for (const s of ['css/style.css', 'js/app.js', 'assets/']) if (html.includes('"' + s)) throw new Error('unreplaced ' + s);
fs.writeFileSync(path.join(root, 'google-apps-script/index.html'), html);
console.log('bundled', html.length, 'chars ->', path.join(root, 'google-apps-script/index.html'));
