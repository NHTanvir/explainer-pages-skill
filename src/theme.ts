export type Theme = "auto" | "light" | "dark";
export interface Tokens { [name: string]: string }

// Every text and background pair listed in PAIRS has a contrast of at least 4.5:1. A test computes it.
export const LIGHT: Tokens = {
  bg: "#ffffff", panel: "#f5f6f8", line: "#ccd2da", text: "#1c2430", soft: "#515c6b", link: "#0a58b8", edge: "#5a6675",
  "info-bg": "#e6f0fc", info: "#0a4f9e", "good-bg": "#e2f5e8", good: "#146035", "warn-bg": "#fdf1d6", warn: "#7a4a00", "bad-bg": "#fdeaea", bad: "#a51d24",
};
export const DARK: Tokens = {
  bg: "#12161c", panel: "#1c222b", line: "#3a4452", text: "#e6eaf0", soft: "#a6b1c0", link: "#82b6ff", edge: "#93a0b2",
  "info-bg": "#16304f", info: "#a3cbff", "good-bg": "#13351f", good: "#8bdca6", "warn-bg": "#3d2c08", warn: "#f2c76a", "bad-bg": "#46191d", bad: "#ffaeb0",
};
export const PAIRS: [string, string][] = [
  ["text", "bg"], ["text", "panel"], ["soft", "bg"], ["soft", "panel"], ["link", "bg"], ["link", "panel"],
  ...["info", "good", "warn", "bad"].flatMap((t): [string, string][] => [[t, `${t}-bg`], ["text", `${t}-bg`], ["soft", `${t}-bg`], ["link", `${t}-bg`], [t, "bg"], [t, "panel"]]),
];

const vars = (tokens: Tokens) => Object.entries(tokens).map(([name, value]) => `--${name}:${value}`).join(";");

const RULES = `
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--text);font:16px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:72rem;margin:0 auto;padding:2.5rem 1.25rem 4rem}
main>p,main>ul,main>ol:not(.steps),main>blockquote{max-width:46rem}
h1,h2,h3,h4{line-height:1.25;margin:2rem 0 .75rem;overflow-wrap:anywhere}
h1{font-size:2rem;margin-top:0}h2{font-size:1.4rem;padding-top:1.25rem;border-top:1px solid var(--line)}h3{font-size:1.1rem}
p,li,dd,dt,summary{overflow-wrap:anywhere}
a{color:var(--link)}
code,pre,.diff{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,"DejaVu Sans Mono",monospace;font-size:.875em}
:not(pre)>code{background:var(--panel);border:1px solid var(--line);border-radius:4px;padding:.05em .3em}
pre{background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:.9rem 1rem;overflow:auto}
pre code{font-size:1em}
blockquote{margin:1rem 0;padding:.1rem 1rem;border-left:3px solid var(--line);color:var(--soft)}
hr{border:0;border-top:1px solid var(--line);margin:2rem 0}
nav{margin:1rem 0 2rem;padding:.75rem 1rem;background:var(--panel);border-radius:8px}
nav ul{margin:0;padding:0;list-style:none;display:flex;flex-wrap:wrap;gap:.25rem 1.25rem}
figure{margin:1.5rem 0}
figcaption{margin-bottom:.5rem;font-weight:600}
.scroll{overflow:auto;max-width:100%;border:1px solid var(--line);border-radius:8px;background:var(--bg)}
.scroll:focus-visible,a:focus-visible,summary:focus-visible{outline:3px solid var(--link);outline-offset:2px}
svg{display:block;margin:0 auto;max-width:none;flex:none}
svg text{text-anchor:middle;fill:var(--text);font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
.name{font-size:14px;font-weight:500}.message{font-size:13px;paint-order:stroke;stroke:var(--bg);stroke-width:5px;stroke-linejoin:round}.note .message{stroke:none}svg .label{font-size:12px;fill:var(--soft)}
.node :is(rect,path){fill:var(--panel);stroke:var(--edge);stroke-width:1.3}
.node.info :is(rect,path){fill:var(--info-bg);stroke:var(--info)}.node.good :is(rect,path){fill:var(--good-bg);stroke:var(--good)}
.node.warn :is(rect,path){fill:var(--warn-bg);stroke:var(--warn)}.node.bad :is(rect,path){fill:var(--bad-bg);stroke:var(--bad)}
.edge{fill:none;stroke:var(--edge);stroke-width:1.5}.dashed{stroke-dasharray:5 4}.head{fill:var(--edge)}.label-bg{fill:var(--bg)}
.life{stroke:var(--line);stroke-width:1.3}.busy{fill:var(--info-bg);stroke:var(--info)}.note rect{fill:var(--warn-bg);stroke:var(--warn)}
table{border-collapse:collapse;width:100%}
th,td{padding:.5rem .8rem;text-align:left;vertical-align:top;border-bottom:1px solid var(--line)}
td{min-width:5rem;max-width:30rem}
tr:last-child td{border-bottom:0}
th{background:var(--panel);white-space:nowrap}.num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.total,.counts{color:var(--soft);font-variant-numeric:tabular-nums}.plus{color:var(--good)}.minus{color:var(--bad)}
.file{margin:.75rem 0;border:1px solid var(--line);border-radius:8px;overflow:hidden}
.file summary{padding:.55rem .8rem;background:var(--panel);cursor:pointer}.file summary code{background:none;border:0;padding:0;font-weight:600}
.file .scroll{border:0;border-top:1px solid var(--line);border-radius:0}.file summary:focus-visible,.file .scroll:focus-visible{outline-offset:-3px}
.filenote{margin:0;padding:.6rem .8rem;color:var(--soft)}
.diff td{padding:.05rem .6rem;border:0;white-space:pre;tab-size:4;max-width:none;min-width:0}
.diff td:nth-child(-n+2){text-align:right;color:var(--soft);user-select:none;width:1%}
.diff td:nth-child(3){padding:.05rem 0 .05rem .6rem;width:1%;user-select:none}
.diff .add{background:var(--good-bg)}.diff .del{background:var(--bad-bg)}.diff .hunk td{background:var(--info-bg);color:var(--info);padding-block:.25rem}.diff .note td{color:var(--soft);font-style:italic}
.badge{display:inline-block;padding:0 .5em;border:1px solid currentColor;border-radius:99px;font-size:.75rem;color:var(--soft)}
.badge.new{color:var(--good)}.badge.deleted{color:var(--bad)}.badge.renamed,.badge.copied{color:var(--info)}
.compare{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,16rem),1fr));gap:1rem}
.card{padding:1rem 1.1rem;border:1px solid var(--line);border-radius:8px;background:var(--panel)}.card h3{margin-top:0}
.card ul{list-style:none;padding:0;margin:.5rem 0}.card li{padding-left:1.4em;text-indent:-1.4em}
.card ul li::before{display:inline-block;width:1.4em;text-indent:0;font-weight:700}
ul.plus li::before{content:"+";color:var(--good)}ul.minus li::before{content:"\\2212";color:var(--bad)}ul.plus,ul.minus{color:var(--text)}
.callout{margin:1.5rem 0;padding:.9rem 1.1rem;border-left:4px solid;border-radius:4px 8px 8px 4px}.callout>*{color:var(--text)}
.callout .callout-title{margin:0;font-weight:700;color:inherit}.callout>:last-child{margin-bottom:0}.callout>p{margin:.35rem 0}
.callout.info{background:var(--info-bg);color:var(--info)}.callout.good{background:var(--good-bg);color:var(--good)}
.callout.warn{background:var(--warn-bg);color:var(--warn)}.callout.bad{background:var(--bad-bg);color:var(--bad)}
.steps{list-style:none;padding:0;counter-reset:step}
.steps li{counter-increment:step;display:flex;gap:.9rem;position:relative;padding-bottom:1.1rem}
.steps li::before{content:counter(step);flex:none;width:2rem;height:2rem;border-radius:50%;display:grid;place-items:center;font-weight:700;background:var(--info-bg);color:var(--info);border:1px solid;z-index:1}
.steps li.done::before{background:var(--good-bg);color:var(--good)}
.steps li:not(:last-child)::after{content:"";position:absolute;left:1rem;top:2rem;bottom:0;border-left:1px solid var(--line)}
.steps div{min-width:0}.steps p{margin:.2rem 0}.steps .more{color:var(--soft)}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,10rem),1fr));gap:1rem;margin:0}
.stats div{padding:.9rem 1.1rem;border:1px solid var(--line);border-radius:8px;background:var(--panel)}
.stats dt{color:var(--soft);font-size:.9rem}.stats dd{margin:0;font-size:1.7rem;font-weight:700;line-height:1.3}.stats dd.note{font-size:.85rem;font-weight:400;color:var(--soft)}
@media print{.scroll,pre{overflow:visible}pre{white-space:pre-wrap}nav{display:none}.card,.stats div,.callout,svg{break-inside:avoid}}
`;

export function css(theme: Theme): string {
  const light = `:root{color-scheme:light;${vars(LIGHT)}}`;
  const dark = `:root{color-scheme:dark;${vars(DARK)}}`;
  return (theme === "light" ? light : theme === "dark" ? dark : `${light}@media screen and (prefers-color-scheme:dark){${dark}}`) + RULES.replaceAll("\n", "");
}
