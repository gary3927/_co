const fs=require("fs"); const path=require("path");
const KEYWORDS=new Set(["class","constructor","function","method","field","static","var","int","char","boolean","void","true","false","null","this","let","do","if","else","while","return"]);
const SYMBOLS=new Set("{}()[].,;+-*/&|<>=~".split(""));
function stripComments(t){let o="",i=0,n=t.length;while(i<n){if(i+1<n&&t[i]==="/"&&t[i+1]==="/"){i+=2;while(i<n&&t[i]!=="\n"&&t[i]!=="\r")i++;}else if(i+1<n&&t[i]==="/"&&t[i+1]==="*"){i+=2;while(i+1<n&&!(t[i]==="*"&&t[i+1]==="/"))i++;i+=2;}else o+=t[i++];}return o;}
function tokenize(text){const tokens=[];let i=0,n=text.length;while(i<n){const c=text[i];if(/\s/.test(c)){i++;continue;}if(SYMBOLS.has(c)){tokens.push([ "symbol",c]);i++;continue;}if(c==='"'){i++;let s="";while(i<n&&text[i]!=='"'){s+=text[i++];}i++;tokens.push(["stringConstant",s]);continue;}if(/\d/.test(c)){let j=i;while(j<n&&/\d/.test(text[j]))j++;tokens.push(["integerConstant",text.slice(i,j)]);i=j;continue;}if(/[A-Za-z_]/.test(c)){let j=i;while(j<n&&/[A-Za-z0-9_]/.test(text[j]))j++;const w=text.slice(i,j);tokens.push([KEYWORDS.has(w)?"keyword":"identifier",w]);i=j;continue;}i++;}return tokens;}

class SymbolTable{
  constructor(){this.classScope={};this.subScope={};this.counts={static:0,field:0,arg:0,var:0};}
  startSubroutine(){this.subScope={};this.counts.arg=0;this.counts.var=0;}
  define(name,type,kind){const idx=this.counts[kind]++; const entry={type,kind,index:idx}; if(kind==="static"||kind==="field") this.classScope[name]=entry; else this.subScope[name]=entry;}
  varCount(kind){return this.counts[kind]||0;}
  kindOf(name){if(this.subScope[name]) return this.subScope[name].kind; if(this.classScope[name]) return this.classScope[name].kind; return "none";}
  typeOf(name){if(this.subScope[name]) return this.subScope[name].type; if(this.classScope[name]) return this.classScope[name].type; return null;}
  indexOf(name){if(this.subScope[name]) return this.subScope[name].index; if(this.classScope[name]) return this.classScope[name].index; return null;}
}
const KIND_SEG={static:"static",field:"this",arg:"argument",var:"local"};

class VMWriter{
  constructor(){this.lines=[];}
  writePush(seg,idx){this.lines.push(`push ${seg} ${idx}`);}
  writePop(seg,idx){this.lines.push(`pop ${seg} ${idx}`);}
  writeArithmetic(cmd){this.lines.push(cmd);}
  writeLabel(l){this.lines.push(`label ${l}`);}
  writeGoto(l){this.lines.push(`goto ${l}`);}
  writeIf(l){this.lines.push(`if-goto ${l}`);}
  writeCall(name,n){this.lines.push(`call ${name} ${n}`);}
  writeFunction(name,n){this.lines.push(`function ${name} ${n}`);}
  writeReturn(){this.lines.push("return");}
  toString(){return this.lines.join("\n")+"\n";}
}

class Compiler{
  constructor(tokens){this.t=tokens;this.p=0;this.st=new SymbolTable();this.vm=new VMWriter();this.className="";this.labelId=0;}
  peek(){return this.t[this.p];}
  ptype(){return this.peek()[0];}
  pval(){return this.peek()[1];}
  eat(type=null,vals=null){const tok=this.peek(); if(type&&tok[0]!==type) throw new Error(`type ${type}!=${tok}`); if(vals&&!vals.has(tok[1])) throw new Error(`val ${tok} not in ${[...vals]}`); this.p++; return tok;}
  newLabel(base){return `${base}_${this.labelId++}`;}

  compileClass(){
    this.eat("keyword",new Set(["class"]));
    this.className=this.eat("identifier")[1];
    this.eat("symbol",new Set(["{"]));
    while(["static","field"].includes(this.pval())) this.compileClassVarDec();
    while(["constructor","function","method"].includes(this.pval())) this.compileSubroutine();
    this.eat("symbol",new Set(["}"]));
  }
  compileType(){const tok=this.peek(); if(tok[0]==="keyword"&&["int","char","boolean"].includes(tok[1])){this.p++;return tok[1];} return this.eat("identifier")[1];}
  compileClassVarDec(){
    const kind=this.eat("keyword",new Set(["static","field"]))[1];
    const type=this.compileType();
    const name=this.eat("identifier")[1];
    this.st.define(name,type,kind);
    while(this.pval()===","){this.eat("symbol",new Set([","])); const n=this.eat("identifier")[1]; this.st.define(n,type,kind);}
    this.eat("symbol",new Set([";"]));
  }
  compileSubroutine(){
    this.st.startSubroutine();
    const subKind=this.eat("keyword",new Set(["constructor","function","method"]))[1];
    if(this.pval()==="void") this.eat("keyword"); else this.compileType();
    const subName=this.eat("identifier")[1];
    this.eat("symbol",new Set(["("]));
    if(subKind==="method") this.st.define("this",this.className,"arg");
    this.compileParameterList();
    this.eat("symbol",new Set([")"]));
    // body
    this.eat("symbol",new Set(["{"]));
    while(this.pval()==="var") this.compileVarDec();
    this.vm.writeFunction(`${this.className}.${subName}`, this.st.varCount("var"));
    if(subKind==="constructor"){
      const nFields=this.st.varCount("field");
      this.vm.writePush("constant", nFields);
      this.vm.writeCall("Memory.alloc",1);
      this.vm.writePop("pointer",0);
    } else if(subKind==="method"){
      this.vm.writePush("argument",0);
      this.vm.writePop("pointer",0);
    }
    this.compileStatements();
    this.eat("symbol",new Set(["}"]));
  }
  compileParameterList(){
    if(this.ptype()==="symbol" && this.pval()===")") return;
    const type=this.compileType(); const name=this.eat("identifier")[1]; this.st.define(name,type,"arg");
    while(this.pval()===","){this.eat("symbol",new Set([","])); const t=this.compileType(); const n=this.eat("identifier")[1]; this.st.define(n,t,"arg");}
  }
  compileVarDec(){
    this.eat("keyword",new Set(["var"]));
    const type=this.compileType();
    const name=this.eat("identifier")[1]; this.st.define(name,type,"var");
    while(this.pval()===","){this.eat("symbol",new Set([","])); const n=this.eat("identifier")[1]; this.st.define(n,type,"var");}
    this.eat("symbol",new Set([";"]));
  }
  compileStatements(){
    while(["let","if","while","do","return"].includes(this.pval())){
      const v=this.pval();
      if(v==="let") this.compileLet();
      else if(v==="if") this.compileIf();
      else if(v==="while") this.compileWhile();
      else if(v==="do") this.compileDo();
      else this.compileReturn();
    }
  }
  pushVar(name){const kind=this.st.kindOf(name); const idx=this.st.indexOf(name); this.vm.writePush(KIND_SEG[kind], idx);}
  popVar(name){const kind=this.st.kindOf(name); const idx=this.st.indexOf(name); this.vm.writePop(KIND_SEG[kind], idx);}
  compileLet(){
    this.eat("keyword",new Set(["let"]));
    const name=this.eat("identifier")[1];
    let isArray=false;
    if(this.pval()==="["){
      isArray=true;
      this.eat("symbol",new Set(["["]));
      this.pushVar(name);
      this.compileExpression();
      this.eat("symbol",new Set(["]"]));
      this.vm.writeArithmetic("add");
    }
    this.eat("symbol",new Set(["="]));
    this.compileExpression();
    this.eat("symbol",new Set([";"]));
    if(isArray){
      this.vm.writePop("temp",0);
      this.vm.writePop("pointer",1);
      this.vm.writePush("temp",0);
      this.vm.writePop("that",0);
    } else {
      this.popVar(name);
    }
  }
  compileIf(){
    this.eat("keyword",new Set(["if"]));
    const elseL=this.newLabel("IF_ELSE"); const endL=this.newLabel("IF_END");
    this.eat("symbol",new Set(["("])); this.compileExpression(); this.eat("symbol",new Set([")"]));
    this.vm.writeArithmetic("not"); this.vm.writeIf(elseL);
    this.eat("symbol",new Set(["{"])); this.compileStatements(); this.eat("symbol",new Set(["}"]));
    this.vm.writeGoto(endL);
    this.vm.writeLabel(elseL);
    if(this.pval()==="else"){
      this.eat("keyword",new Set(["else"]));
      this.eat("symbol",new Set(["{"])); this.compileStatements(); this.eat("symbol",new Set(["}"]));
    }
    this.vm.writeLabel(endL);
  }
  compileWhile(){
    this.eat("keyword",new Set(["while"]));
    const startL=this.newLabel("WHILE_EXP"); const endL=this.newLabel("WHILE_END");
    this.vm.writeLabel(startL);
    this.eat("symbol",new Set(["("])); this.compileExpression(); this.eat("symbol",new Set([")"]));
    this.vm.writeArithmetic("not"); this.vm.writeIf(endL);
    this.eat("symbol",new Set(["{"])); this.compileStatements(); this.eat("symbol",new Set(["}"]));
    this.vm.writeGoto(startL);
    this.vm.writeLabel(endL);
  }
  compileDo(){
    this.eat("keyword",new Set(["do"]));
    this.compileSubroutineCall();
    this.vm.writePop("temp",0);
    this.eat("symbol",new Set([";"]));
  }
  compileSubroutineCall(){
    let name=this.eat("identifier")[1];
    let nArgs=0; let fullName="";
    if(this.pval()==="."){
      this.eat("symbol",new Set(["."]));
      const subName=this.eat("identifier")[1];
      const kind=this.st.kindOf(name);
      if(kind!=="none"){
        // method call on object
        this.pushVar(name);
        nArgs=1;
        fullName=`${this.st.typeOf(name)}.${subName}`;
      } else {
        fullName=`${name}.${subName}`;
      }
    } else {
      // method call on this
      this.vm.writePush("pointer",0);
      nArgs=1;
      fullName=`${this.className}.${name}`;
    }
    this.eat("symbol",new Set(["("]));
    nArgs += this.compileExpressionList();
    this.eat("symbol",new Set([")"]));
    this.vm.writeCall(fullName,nArgs);
  }
  compileReturn(){
    this.eat("keyword",new Set(["return"]));
    if(!(this.ptype()==="symbol" && this.pval()===";")) this.compileExpression();
    else this.vm.writePush("constant",0);
    this.vm.writeReturn();
    this.eat("symbol",new Set([";"]));
  }
  compileExpression(){
    this.compileTerm();
    while(this.ptype()==="symbol" && ["+","-","*","/","&","|","<",">","="].includes(this.pval())){
      const op=this.eat("symbol")[1];
      this.compileTerm();
      switch(op){
        case "+": this.vm.writeArithmetic("add"); break;
        case "-": this.vm.writeArithmetic("sub"); break;
        case "*": this.vm.writeCall("Math.multiply",2); break;
        case "/": this.vm.writeCall("Math.divide",2); break;
        case "&": this.vm.writeArithmetic("and"); break;
        case "|": this.vm.writeArithmetic("or"); break;
        case "<": this.vm.writeArithmetic("lt"); break;
        case ">": this.vm.writeArithmetic("gt"); break;
        case "=": this.vm.writeArithmetic("eq"); break;
      }
    }
  }
  compileTerm(){
    const tok=this.peek();
    if(tok[0]==="integerConstant"){ this.vm.writePush("constant", parseInt(tok[1],10)); this.p++; }
    else if(tok[0]==="stringConstant"){
      const s=tok[1]; this.vm.writePush("constant", s.length); this.vm.writeCall("String.new",1);
      for(let i=0;i<s.length;i++){ this.vm.writePush("constant", s.charCodeAt(i)); this.vm.writeCall("String.appendChar",2); }
      this.p++;
    }
    else if(tok[0]==="keyword" && ["true","false","null","this"].includes(tok[1])){
      if(tok[1]==="true"){ this.vm.writePush("constant",1); this.vm.writeArithmetic("neg"); }
      else if(tok[1]==="this"){ this.vm.writePush("pointer",0); }
      else { this.vm.writePush("constant",0); }
      this.p++;
    }
    else if(tok[0]==="symbol" && tok[1]==="("){ this.eat("symbol",new Set(["("])); this.compileExpression(); this.eat("symbol",new Set([")"])); }
    else if(tok[0]==="symbol" && ["-","~"].includes(tok[1])){ const op=this.eat("symbol")[1]; this.compileTerm(); this.vm.writeArithmetic(op==="-"?"neg":"not"); }
    else if(tok[0]==="identifier"){
      const next=this.t[this.p+1] || [null,null];
      if(next[1]==="["){
        const name=this.eat("identifier")[1]; this.eat("symbol",new Set(["["])); this.pushVar(name); this.compileExpression(); this.eat("symbol",new Set(["]"]));
        this.vm.writeArithmetic("add"); this.vm.writePop("pointer",1); this.vm.writePush("that",0);
      } else if(next[1]==="(" || next[1]==="."){
        this.compileSubroutineCall();
      } else {
        const name=this.eat("identifier")[1]; this.pushVar(name);
      }
    } else throw new Error("Unexpected term: "+JSON.stringify(tok));
  }
  compileExpressionList(){
    let n=0;
    if(this.ptype()==="symbol" && this.pval()===")") return 0;
    this.compileExpression(); n++;
    while(this.pval()===","){ this.eat("symbol",new Set([","])); this.compileExpression(); n++; }
    return n;
  }
}

function compileFile(jackPath){
  const text=fs.readFileSync(jackPath,"utf8");
  const tokens=tokenize(stripComments(text));
  const c=new Compiler(tokens);
  c.compileClass();
  const outPath=jackPath.slice(0,-5)+".vm";
  fs.writeFileSync(outPath, c.vm.toString());
  return outPath;
}

function main(){
  const target=process.argv[2];
  if(!target){ console.error("Usage: node JackCompiler.js <file|dir>"); process.exit(1); }
  const stat=fs.statSync(target);
  if(stat.isDirectory()){
    for(const name of fs.readdirSync(target).sort()){
      if(name.endsWith(".jack")){ compileFile(path.join(target,name)); console.log("Compiled "+name); }
    }
  } else { compileFile(target); console.log("Compiled "+path.basename(target)); }
}
main();
