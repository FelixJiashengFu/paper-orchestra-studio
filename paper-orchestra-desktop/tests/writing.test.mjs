import test from "node:test";
import assert from "node:assert/strict";
import { defaultProjectName, exportName, materialStatus, outline, sections, toIntake } from "../src/writing/materials.ts";
import { writingChecks } from "../src/writing/review.ts";
import { reviewProse } from "../src/writing/prose.ts";
import { runAdvice } from "../src/writing/runHelp.ts";

const project = {
  title: "α: stability", ideaMarkdown: "方法与依据",
  experimentalLogMarkdown: "结果数据", templateName: "cvpr2025",
  figures: [], usePlotting: true, plottingMaxCriticRounds: 3,
};
const env = { pythonExists:true, cliScriptExists:true, templates:["cvpr2025"],
  pdflatexAvailable:true, bibtexAvailable:true, configuredProviders:[], hostAgent:"codex" };
const review = { templateComplete:true, model:{status:"configured", agent:"codex", strict:true} };
const find = (rows, name) => rows.find(row => row.target === name);

test("blank projects have distinct names and structure alone cannot pass the guide", () => {
  assert.equal(defaultProjectName([{title:"未命名论文 1"},{title:"未命名论文 3"}]),"未命名论文 2");
  assert.equal(materialStatus("  \n "),"empty");
  assert.equal(materialStatus( "## 标题\n\n<!-- comment -->"),"outline");
  for (const key of ["ideaMarkdown","experimentalLogMarkdown"]) {
    assert.equal(materialStatus(outline(key)),"prompt");
    const checks = writingChecks({...project,[key]:outline(key)},env,review);
    assert.equal(find(checks,key).status,"required");
  }
});

test("sections use textarea offsets and ignore fenced Markdown", () => {
  const content = "🧪\n## 观察\n```py\n# 注释\n```\n~~~\n## 标题\n~~~\n## 解释\n";
  assert.deepEqual(sections(content), ["观察","解释"].map(title=>({ title, start:content.indexOf("## "+title) })));
});

test("preflight distinguishes the installed agent, unknown fallbacks and missing tools", () => {
  const ok = writingChecks(project,env,review);
  assert.ok(ok.every(item=>item.status==="ok"));
  assert.match(find(ok,"models").detail,/请确认已登录/);
  for (const status of ["noProvider","unknownAgent","missingCli","credentials","dependencies","configuration"]) {
    const checks = writingChecks(project,env,{...review,model:{status}});
    assert.ok(checks.some(c=>c.status==="required"),status);
  }
  assert.equal(find(writingChecks(project,env,{...review,model:{status:"configured",autoFallback:true}}),"models").status,"note");
  assert.equal(find(writingChecks(project,env,{...review,model:{status:"legacy"}}),"models").status,"note");
  assert.equal(find(writingChecks(project,{...env,providersJsonError:"invalid"}),"models-custom").status,"required");
  const compiling=writingChecks(project,{...env,bibtexAvailable:false},review).find(c=>c.label==="PDF 编译");
  assert.equal(compiling.status,"note");
  assert.match(compiling.detail,/BibTeX/);
});

test("preflight catches missing source files, colliding names and incomplete templates", () => {
  const files = {...project,figures:[{fileName:"Data.png"},{fileName:"DATA.png"}]};
  assert.equal(find(writingChecks(files,env,review),"figures").status,"required");
  const missing=writingChecks(project,env,{...review,templateComplete:false, missingFigures:["sample.pdf"]});
  assert.equal(find(missing,"template").status,"required");
  assert.match(find(missing,"figures").detail,/sample\.pdf/);
  assert.equal(find(writingChecks({...project,usePlotting:false},env,review),"figures").status,"note");
});

test("intake backup omits credential, absolute paths and model metadata", () => {
  const text=toIntake({...project, writerModel:"PRIVATE", figures:[{fileName:"a.png",caption:"光谱",sourcePath:"/home/PRIVATE/a.png"}]});
  assert.match(text,/<!-- PO:idea -->\n方法与依据/);
  assert.match(text,/<!-- PO:log -->\n结果数据/);
  assert.match(text,/a\.png.*光谱/);
  assert.ok(!text.includes("PRIVATE"));
  assert.equal(exportName(project.title,new Date("2026-12-22T15:32:01Z")),"α_ stability-写作材料-2026-12-22T15-32-01.md");
});

test("review cues preserve exact Unicode positions and skip code, math and comments", () => {
  const ideaMarkdown="🔬 值得注意的是，结果显著提高。\n`TODO` $TODO$ <!-- TODO -->\n~~~\n完全证明\n~~~\n$$\nTODO\n$$\nThe the model directly causes a shift.";
  const log = "测量偏差仍待核实";
  const text={ideaMarkdown,experimentalLogMarkdown:log};
  const result=reviewProse(text);
  assert.deepEqual(result.cues.map(c=>c.phrase),["值得注意的是","显著提高","The the","directly causes","待核实"]);
  for (const c of result.cues) assert.equal(text[c.field].slice(c.start,c.end),c.phrase);
  assert.equal(reviewProse(text,2).more,true);
  assert.equal(result.more,false);
});

test("failure guidance points to the newest specific line without copying sensitive logs",()=>{
  const run={id:"r0",status:"failed",errorMessage:"Process exited with code 1"};
  const rows=[
    {runId:"r0",line:"TimeoutError"},
    {runId:"r0",line:"Error: No LLM API credentials found PRIVATE"},
    {runId:"r1",line:"No module named foo"},
    {runId:"r0",line:"Process exited with code 1"},
  ];
  const result=runAdvice(run,rows);
  assert.equal(result.line,2);
  assert.equal(result.destination,"models");
  assert.ok(!JSON.stringify(result).includes("PRIVATE"));
  assert.equal(runAdvice({...run,status:"running"},rows),undefined);
  assert.equal(runAdvice({...run,status:"cancelled"},rows).destination,"workspace");
});
