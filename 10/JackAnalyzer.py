import sys
import os

KEYWORDS = {
    'class','constructor','function','method','field','static','var',
    'int','char','boolean','void','true','false','null','this',
    'let','do','if','else','while','return'
}
SYMBOLS = set('{}()[].,;+-*/&|<>=~')
XML_ESC = {'<':'&lt;', '>':'&gt;', '&':'&amp;', '"':'&quot;'}


def strip_comments(text):
    out = []
    i = 0
    n = len(text)
    while i < n:
        if i + 1 < n and text[i] == '/' and text[i+1] == '/':
            i += 2
            while i < n and text[i] not in '\n\r':
                i += 1
        elif i + 1 < n and text[i] == '/' and text[i+1] == '*':
            i += 2
            while i + 1 < n and not (text[i] == '*' and text[i+1] == '/'):
                i += 1
            i += 2
        else:
            out.append(text[i])
            i += 1
    return ''.join(out)


def tokenize(text):
    tokens = []
    i = 0
    n = len(text)
    while i < n:
        c = text[i]
        if c.isspace():
            i += 1
        elif c in SYMBOLS:
            tokens.append(('symbol', c))
            i += 1
        elif c == '"':
            i += 1
            s = []
            while i < n and text[i] != '"':
                s.append(text[i])
                i += 1
            i += 1  # closing quote
            tokens.append(('stringConstant', ''.join(s)))
        elif c.isdigit():
            j = i
            while j < n and text[j].isdigit():
                j += 1
            tokens.append(('integerConstant', text[i:j]))
            i = j
        elif c.isalpha() or c == '_':
            j = i
            while j < n and (text[j].isalnum() or text[j] == '_'):
                j += 1
            word = text[i:j]
            if word in KEYWORDS:
                tokens.append(('keyword', word))
            else:
                tokens.append(('identifier', word))
            i = j
        else:
            i += 1
    return tokens


def xml_escape(val):
    return XML_ESC.get(val, val)


class CompilationEngine:
    def __init__(self, tokens):
        self.tokens = tokens
        self.pos = 0
        self.out = []
        self.indent = 0

    def peek(self):
        return self.tokens[self.pos]

    def peek_type(self):
        return self.tokens[self.pos][0]

    def peek_val(self):
        return self.tokens[self.pos][1]

    def has_more(self):
        return self.pos < len(self.tokens)

    def write(self, line):
        self.out.append('  ' * self.indent + line)

    def write_token(self, tok=None):
        if tok is None:
            tok = self.tokens[self.pos]
            self.pos += 1
        ttype, val = tok
        self.write(f"<{ttype}> {xml_escape(val)} </{ttype}>")

    def open(self, tag):
        self.write(f"<{tag}>")
        self.indent += 1

    def close(self, tag):
        self.indent -= 1
        self.write(f"</{tag}>")

    def expect(self, ttype=None, vals=None):
        tok = self.peek()
        if ttype and tok[0] != ttype:
            raise ValueError(f"Expected type {ttype}, got {tok}")
        if vals and tok[1] not in vals:
            raise ValueError(f"Expected {vals}, got {tok}")
        self.write_token()
        return tok

    def compile_class(self):
        self.open('class')
        self.expect('keyword', {'class'})
        self.expect('identifier')
        self.expect('symbol', {'{'})
        while self.peek_val() in ('static', 'field'):
            self.compile_class_var_dec()
        while self.peek_val() in ('constructor', 'function', 'method'):
            self.compile_subroutine()
        self.expect('symbol', {'}'})
        self.close('class')

    def compile_class_var_dec(self):
        self.open('classVarDec')
        self.expect('keyword', {'static', 'field'})
        self.compile_type()
        self.expect('identifier')
        while self.peek_val() == ',':
            self.expect('symbol', {','})
            self.expect('identifier')
        self.expect('symbol', {';'})
        self.close('classVarDec')

    def compile_type(self):
        tok = self.peek()
        if tok[0] == 'keyword' and tok[1] in ('int', 'char', 'boolean'):
            self.write_token()
        else:
            self.expect('identifier')

    def compile_subroutine(self):
        self.open('subroutineDec')
        self.expect('keyword', {'constructor', 'function', 'method'})
        tok = self.peek()
        if tok[0] == 'keyword' and tok[1] == 'void':
            self.write_token()
        else:
            self.compile_type()
        self.expect('identifier')
        self.expect('symbol', {'('})
        self.compile_parameter_list()
        self.expect('symbol', {')'})
        self.compile_subroutine_body()
        self.close('subroutineDec')

    def compile_parameter_list(self):
        self.open('parameterList')
        if not (self.peek_type() == 'symbol' and self.peek_val() == ')'):
            self.compile_type()
            self.expect('identifier')
            while self.peek_val() == ',':
                self.expect('symbol', {','})
                self.compile_type()
                self.expect('identifier')
        self.close('parameterList')

    def compile_subroutine_body(self):
        self.open('subroutineBody')
        self.expect('symbol', {'{'})
        while self.peek_val() == 'var':
            self.compile_var_dec()
        self.compile_statements()
        self.expect('symbol', {'}'})
        self.close('subroutineBody')

    def compile_var_dec(self):
        self.open('varDec')
        self.expect('keyword', {'var'})
        self.compile_type()
        self.expect('identifier')
        while self.peek_val() == ',':
            self.expect('symbol', {','})
            self.expect('identifier')
        self.expect('symbol', {';'})
        self.close('varDec')

    def compile_statements(self):
        self.open('statements')
        while self.peek_val() in ('let', 'if', 'while', 'do', 'return'):
            v = self.peek_val()
            if v == 'let':
                self.compile_let()
            elif v == 'if':
                self.compile_if()
            elif v == 'while':
                self.compile_while()
            elif v == 'do':
                self.compile_do()
            elif v == 'return':
                self.compile_return()
        self.close('statements')

    def compile_let(self):
        self.open('letStatement')
        self.expect('keyword', {'let'})
        self.expect('identifier')
        if self.peek_val() == '[':
            self.expect('symbol', {'['})
            self.compile_expression()
            self.expect('symbol', {']'})
        self.expect('symbol', {'='})
        self.compile_expression()
        self.expect('symbol', {';'})
        self.close('letStatement')

    def compile_if(self):
        self.open('ifStatement')
        self.expect('keyword', {'if'})
        self.expect('symbol', {'('})
        self.compile_expression()
        self.expect('symbol', {')'})
        self.expect('symbol', {'{'})
        self.compile_statements()
        self.expect('symbol', {'}'})
        if self.peek_val() == 'else':
            self.expect('keyword', {'else'})
            self.expect('symbol', {'{'})
            self.compile_statements()
            self.expect('symbol', {'}'})
        self.close('ifStatement')

    def compile_while(self):
        self.open('whileStatement')
        self.expect('keyword', {'while'})
        self.expect('symbol', {'('})
        self.compile_expression()
        self.expect('symbol', {')'})
        self.expect('symbol', {'{'})
        self.compile_statements()
        self.expect('symbol', {'}'})
        self.close('whileStatement')

    def compile_do(self):
        self.open('doStatement')
        self.expect('keyword', {'do'})
        self.expect('identifier')
        if self.peek_val() == '.':
            self.expect('symbol', {'.'})
            self.expect('identifier')
        self.expect('symbol', {'('})
        self.compile_expression_list()
        self.expect('symbol', {')'})
        self.expect('symbol', {';'})
        self.close('doStatement')

    def compile_return(self):
        self.open('returnStatement')
        self.expect('keyword', {'return'})
        if not (self.peek_type() == 'symbol' and self.peek_val() == ';'):
            self.compile_expression()
        self.expect('symbol', {';'})
        self.close('returnStatement')

    def compile_expression(self):
        self.open('expression')
        self.compile_term()
        while self.peek_type() == 'symbol' and self.peek_val() in {'+','-','*','/','&','|','<','>','='}:
            self.write_token()
            self.compile_term()
        self.close('expression')

    def compile_term(self):
        self.open('term')
        tok = self.peek()
        if tok[0] == 'integerConstant':
            self.write_token()
        elif tok[0] == 'stringConstant':
            self.write_token()
        elif tok[0] == 'keyword' and tok[1] in ('true','false','null','this'):
            self.write_token()
        elif tok[0] == 'symbol' and tok[1] == '(':
            self.expect('symbol', {'('})
            self.compile_expression()
            self.expect('symbol', {')'})
        elif tok[0] == 'symbol' and tok[1] in ('-', '~'):
            self.write_token()
            self.compile_term()
        elif tok[0] == 'identifier':
            # lookahead
            next_tok = self.tokens[self.pos + 1] if self.pos + 1 < len(self.tokens) else (None, None)
            if next_tok[1] == '[':
                self.expect('identifier')
                self.expect('symbol', {'['})
                self.compile_expression()
                self.expect('symbol', {']'})
            elif next_tok[1] == '(':
                self.expect('identifier')
                self.expect('symbol', {'('})
                self.compile_expression_list()
                self.expect('symbol', {')'})
            elif next_tok[1] == '.':
                self.expect('identifier')
                self.expect('symbol', {'.'})
                self.expect('identifier')
                self.expect('symbol', {'('})
                self.compile_expression_list()
                self.expect('symbol', {')'})
            else:
                self.expect('identifier')
        else:
            raise ValueError(f"Unexpected token in term: {tok}")
        self.close('term')

    def compile_expression_list(self):
        self.open('expressionList')
        if not (self.peek_type() == 'symbol' and self.peek_val() == ')'):
            self.compile_expression()
            while self.peek_val() == ',':
                self.expect('symbol', {','})
                self.compile_expression()
        self.close('expressionList')


def write_tokens_xml(tokens, path):
    lines = ['<tokens>']
    for ttype, val in tokens:
        lines.append(f"<{ttype}> {xml_escape(val)} </{ttype}>")
    lines.append('</tokens>')
    with open(path, 'w', encoding='utf-8', newline='\n') as f:
        f.write('\n'.join(lines) + '\n')


def analyze_file(jack_path):
    with open(jack_path, 'r', encoding='utf-8') as f:
        text = f.read()
    tokens = tokenize(strip_comments(text))
    base = os.path.splitext(jack_path)[0]
    write_tokens_xml(tokens, base + 'T.xml')
    engine = CompilationEngine(tokens)
    engine.compile_class()
    with open(base + '.xml', 'w', encoding='utf-8', newline='\n') as f:
        f.write('\n'.join(engine.out) + '\n')


def main():
    if len(sys.argv) != 2:
        print("Usage: python JackAnalyzer.py <file.jack|directory>")
        sys.exit(1)
    target = sys.argv[1]
    if os.path.isdir(target):
        for name in sorted(os.listdir(target)):
            if name.endswith('.jack'):
                analyze_file(os.path.join(target, name))
                print(f"Analyzed {name}")
    else:
        analyze_file(target)
        print(f"Analyzed {os.path.basename(target)}")


if __name__ == '__main__':
    main()
