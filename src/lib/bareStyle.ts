/** For a page that is shown when the site itself cannot be: without its styles and fonts, in its colours (styles.css). */
export const BARE = `
body{margin:0;min-height:100dvh;display:grid;place-content:center;background:#b5c2c7;color:#16202a;font:400 1.0625rem/1.55 system-ui,Arial,sans-serif}
.wrap{max-width:34rem;padding:2rem 1.375rem}
h1{margin:0 0 .75rem;font:400 2rem/1.1 Georgia,'Times New Roman',serif}
p{margin:0 0 1.25rem}
.lede{color:#3b4850}
.actions{display:flex;flex-wrap:wrap;gap:.625rem}
.btn{display:inline-flex;align-items:center;min-height:50px;box-sizing:border-box;padding:.75rem 1.25rem;border:1px solid rgba(22,32,42,.35);border-radius:999px;background:none;color:inherit;font:500 .97rem/1.2 system-ui,Arial,sans-serif;text-decoration:none;cursor:pointer}
.btn.primary{background:#18222a;border-color:#18222a;color:#eef2f3}
.btn:focus-visible{outline:2px solid #18222a;outline-offset:3px}
`
