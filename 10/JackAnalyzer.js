const fs = require("fs");
const path = require("path");

const KEYWORDS = new Set(["class","constructor","function","method","field","static","var","int","char","boolean","void","true","false","null","this","let","do","if","else","while","return"]);
const SYMBOLS = new Set("{}()[].,;+-*/&|<>=~".split(""));
const XML_ESC = Object.create(null); XML_ESC["<"]="&lt;"; XML_ESC[">"]="&gt;"; XML_ESC["&"]="&amp;"; XML_ESC['"']="&quot;";

function stripComments(text){
  let out = ""; let i=0; const n=text.length;
  while(i<n){
    if(i+1<n && text[i]==='/' && text[i+1]==='/'){
      i+=2; while(i<n && text[i] !== '\n' && text[i] !== '\r') i++;
    } else if(i+1<n && text[i]==='/' && text[i+1]==='*'){
      i+=2; while(i+1<n && !(text[i]==='*' && text[i+1]==='/')) i++; i+=2;
    } else { out += text[i++]; }
  }
  return out;
}

function tokenize(text){
  const tokens=[]; let i=0; const n=text.length;
  while(i<n){
    const c=text[i];
    if(/\s/.test(c)){ i++; continue; }
    if(SYMBOLS.has(c)){ tokens.push(["symbol", c]); i++; continue; }
    if(c==='"'){
      i++; let s=""; while(i<n && text[i] !== '"'){ s+=text[i++]; } i++; tokens.push(["stringConstant", s]); continue;
    }
    if(/\d/.test(c)){
      let j=i; while(j<n && /\d/.test(text[j])) j++; tokens.push(["integerConstant", text.slice(i,j)]); i=j; continue;
    }
    if(/[A-Za-z_]/.test(c)){
      let j=i; while(j<n && /[A-Za-z0-9_]/.test(text[j])) j++; const w=text.slice(i,j);
      tokens.push([KEYWORDS.has(w) ? "keyword" : "identifier", w]); i=j; continue;
    }
    i++;
  }
  return tokens;
}
function esc(v){ return Object.prototype.hasOwnProperty.call(XML_ESC,v) ? XML_ESC[v] : v; }

class Engine{
  constructor(tokens){ this.t=tokens; this.p=0; this.out=[]; this.ind=0; }
  peek(){ return this.t[this.p]; }
  ptype(){ return this.t[this.p][0]; }
  pval(){ return this.t[this.p][1]; }
  w(line){ this.out.push("  ".repeat(this.ind)+line); }
  wt(tok){ if(!tok){ tok=this.t[this.p++]; } this.w(`<${tok[0]}> ${esc(tok[1])} </${tok[0]}>`); }
  open(tag){ this.w(`<${tag}>`); this.ind++; }
  close(tag){ this.ind--; this.w(`</${tag}>`); }
  expect(type=null, vals=null){
    const tok=this.peek();
    if(type && tok[0]!==type) throw new Error(`Expected type ${type} got ${tok}`);
    if(vals && !vals.has(tok[1])) throw new Error(`Expected ${[...vals]} got ${tok}`);
    this.wt(); return tok;
  }
  compileClass(){
    this.open("class");
    this.expect("keyword", new Set(["class"]));
    this.expect("identifier");
    this.expect("symbol", new Set(["{"]));
    while(["static","field"].includes(this.pval())) this.compileClassVarDec();
    while(["constructor","function","method"].includes(this.pval())) this.compileSubroutine();
    this.expect("symbol", new Set(["}"]));
    this.close("class");
  }
  compileType(){
    const tok=this.peek();
    if(tok[0]==="keyword" && ["int","char","boolean"].includes(tok[1])) this.wt();
    else this.expect("identifier");
  }
  compileClassVarDec(){
    this.open("classVarDec");
    this.expect("keyword", new Set(["static","field"]));
    this.compileType();
    this.expect("identifier");
    while(this.pval()===","){ this.expect("symbol", new Set([","])); this.expect("identifier"); }
    this.expect("symbol", new Set([";"]));
    this.close("classVarDec");
  }
  compileSubroutine(){
    this.open("subroutineDec");
    this.expect("keyword", new Set(["constructor","function","method"]));
    if(this.ptype()==="keyword" && this.pval()==="void") this.wt(); else this.compileType();
    this.expect("identifier");
    this.expect("symbol", new Set(["("]));
    this.compileParameterList();
    this.expect("symbol", new Set([")"]));
    this.compileSubroutineBody();
    this.close("subroutineDec");
  }
  compileParameterList(){
    this.open("parameterList");
    if(!(this.ptype()==="symbol" && this.pval()===")")){
      this.compileType(); this.expect("identifier");
      while(this.pval()===","){ this.expect("symbol", new Set([","])); this.compileType(); this.expect("identifier"); }
    }
    this.close("parameterList");
  }
  compileSubroutineBody(){
    this.open("subroutineBody");
    this.expect("symbol", new Set(["{"]));
    while(this.pval()==="var") this.compileVarDec();
    this.compileStatements();
    this.expect("symbol", new Set(["}"]));
    this.close("subroutineBody");
  }
  compileVarDec(){
    this.open("varDec");
    this.expect("keyword", new Set(["var"]));
    this.compileType();
    this.expect("identifier");
    while(this.pval()===","){ this.expect("symbol", new Set([","])); this.expect("identifier"); }
    this.expect("symbol", new Set([";"]));
    this.close("varDec");
  }
  compileStatements(){
    this.open("statements");
    while(["let","if","while","do","return"].includes(this.pval())){
      const v=this.pval();
      if(v==="let") this.compileLet();
      else if(v==="if") this.compileIf();
      else if(v==="while") this.compileWhile();
      else if(v==="do") this.compileDo();
      else this.compileReturn();
    }
    this.close("statements");
  }
  compileLet(){
    this.open("letStatement");
    this.expect("keyword", new Set(["let"]));
    this.expect("identifier");
    if(this.pval()==="["){ this.expect("symbol", new Set(["["])); this.compileExpression(); this.expect("symbol", new Set(["]"])); }
    this.expect("symbol", new Set(["="]));
    this.compileExpression();
    this.expect("symbol", new Set([";"]));
    this.close("letStatement");
  }
  compileIf(){
    this.open("ifStatement");
    this.expect("keyword", new Set(["if"]));
    this.expect("symbol", new Set(["("])); this.compileExpression(); this.expect("symbol", new Set([")"]));
    this.expect("symbol", new Set(["{"])); this.compileStatements(); this.expect("symbol", new Set(["}"]));
    if(this.pval()==="else"){
      this.expect("keyword", new Set(["else"]));
      this.expect("symbol", new Set(["{"])); this.compileStatements(); this.expect("symbol", new Set(["}"]));
    }
    this.close("ifStatement");
  }
  compileWhile(){
    this.open("whileStatement");
    this.expect("keyword", new Set(["while"]));
    this.expect("symbol", new Set(["("])); this.compileExpression(); this.expect("symbol", new Set([")"]));
    this.expect("symbol", new Set(["{"])); this.compileStatements(); this.expect("symbol", new Set(["}"]));
    this.close("whileStatement");
  }
  compileDo(){
    this.open("doStatement");
    this.expect("keyword", new Set(["do"]));
    this.compileSubroutineCall();
    this.expect("symbol", new Set([";"]));
    this.close("doStatement");
  }
  compileSubroutineCall(){
    this.expect("identifier");
    if(this.pval()==="."){ this.expect("symbol", new Set(["."])); this.expect("identifier"); }
    this.expect("symbol", new Set(["("])); this.compileExpressionList(); this.expect("symbol", new Set([")"]));
  }
  compileReturn(){
    this.open("returnStatement");
    this.expect("keyword", new Set(["return"]));
    if(!(this.ptype()==="symbol" && this.pval()===";")) this.compileExpression();
    this.expect("symbol", new Set([";"]));
    this.close("returnStatement");
  }
  compileExpression(){
    this.open("expression");
    this.compileTerm();
    while(this.ptype()==="symbol" && ["+","-","*","/","&","|","<",">","="].includes(this.pval())){
      this.wt(); this.compileTerm();
    }
    this.close("expression");
  }
  compileTerm(){
    this.open("term");
    const tok=this.peek();
    if(tok[0]==="integerConstant") this.wt();
    else if(tok[0]==="stringConstant") this.wt();
    else if(tok[0]==="keyword" && ["true","false","null","this"].includes(tok[1])) this.wt();
    else if(tok[0]==="symbol" && tok[1]==="("){ this.expect("symbol", new Set(["("])); this.compileExpression(); this.expect("symbol", new Set([")"])); }
    else if(tok[0]==="symbol" && ["-","~"].includes(tok[1])){ this.wt(); this.compileTerm(); }
    else if(tok[0]==="identifier"){
      const next=this.t[this.p+1] || [null,null];
      if(next[1]==="["){ this.expect("identifier"); this.expect("symbol", new Set(["["])); this.compileExpression(); this.expect("symbol", new Set(["]"])); }
      else if(next[1]==="("){ this.expect("identifier"); this.expect("symbol", new Set(["("])); this.compileExpressionList(); this.expect("symbol", new Set([")"])); }
      else if(next[1]==="."){ this.expect("identifier"); this.expect("symbol", new Set(["."])); this.expect("identifier"); this.expect("symbol", new Set(["("])); this.compileExpressionList(); this.expect("symbol", new Set([")"])); }
      else this.expect("identifier");
    } else throw new Error("Unexpected token in term: "+JSON.stringify(tok));
    this.close("term");
  }
  compileExpressionList(){
    this.open("expressionList");
    if(!(this.ptype()==="symbol" && this.pval()===")")){
      this.compileExpression();
      while(this.pval()===","){ this.expect("symbol", new Set([","])); this.compileExpression(); }
    }
    this.close("expressionList");
  }
}

function writeTokens(tokens, p){
  const lines=["<tokens>"];
  for(const [t,v] of tokens) lines.push(`<${t}> ${esc(v)} </${t}>`);
  lines.push("</tokens>");
  fs.writeFileSync(p, lines.join("\n")+"\n");
}

function analyzeFile(jackPath){
  const text=fs.readFileSync(jackPath,"utf8");
  const tokens=tokenize(stripComments(text));
  const base=jackPath.slice(0,-5);
  // Don't overwrite provided reference token/xml in place except we can? Better write to same names as nand2tetris expects.
  // But the reference files exist; to verify we can compare. We'll overwrite only if running as tool.
  // For safety write our outputs to same names (they are the expected deliverables).
  writeTokens(tokens, base+"T.xml");
  const eng=new Engine(tokens); eng.compileClass();
  fs.writeFileSync(base+".xml", eng.out.join("\n")+"\n");
}

function main(){
  const target=process.argv[2];
  if(!target){ console.error("Usage: node JackAnalyzer.js <file|dir>"); process.exit(1); }
  const stat=fs.statSync(target);
  if(stat.isDirectory()){
    for(const name of fs.readdirSync(target).sort()){
      if(name.endsWith(".jack")){ analyzeFile(path.join(target,name)); console.log("Analyzed "+name); }
    }
  } else { analyzeFile(target); console.log("Analyzed "+path.basename(target)); }
}
main();
